import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";

export const STACK_SERVICES = [
    "app",
    "api",
    "auth",
    "firestore",
    "firestoreWebsocket",
    "storage",
    "hub",
    "logging",
] as const;
export type StackService = (typeof STACK_SERVICES)[number];
export type StackPorts = Record<StackService, number>;

export const PORT_RANGE_ENV = "TEST_STACK_PORT_RANGE";
export const LOCK_ROOT_NAME = "agent-board-stack-ports";

const PORT_RANGE_PATTERN = /^(\d{1,5})-(\d{1,5})$/;
const MIN_PORT = 1024;
const MAX_PORT = 65_535;
const EPHEMERAL_ATTEMPTS = 50;
const ORPHAN_LOCK_AGE_MS = 30_000;
const PROBE_TIMEOUT_MS = 500;

export type PortRange = { start: number; end: number };

export type PortOwner = {
    pid: number;
    worktree: string;
    service: string;
    reservedAt: string;
};

export type PortDeps = {
    /** True when nothing is bound to the port, on IPv4 and IPv6. */
    probe: (port: number) => Promise<boolean>;
    /** A port the system hands out and gives back right away. */
    ephemeralPort: () => Promise<number>;
    isAlive: (pid: number) => boolean;
    lockRoot: string;
    random: () => number;
    worktreeExists: (worktree: string) => boolean;
    now: () => Date;
};

export const defaultLockRoot = (): string =>
    path.join(os.tmpdir(), LOCK_ROOT_NAME);

const rangeError = (value: string): Error =>
    new Error(
        `${PORT_RANGE_ENV} inválida ("${value}"): use <início>-<fim> com pelo menos ${STACK_SERVICES.length} portas entre ${MIN_PORT} e ${MAX_PORT}.`
    );

export function parsePortRange(value: string): PortRange {
    const match = PORT_RANGE_PATTERN.exec(value.trim());
    if (match === null) {
        throw rangeError(value);
    }
    const start = Number(match[1]);
    const end = Number(match[2]);
    if (
        start < MIN_PORT ||
        end > MAX_PORT ||
        end - start + 1 < STACK_SERVICES.length
    ) {
        throw rangeError(value);
    }
    return { start, end };
}

/** The range the environment asks for; an empty value counts as absent. */
export function readPortRange(
    env: Record<string, string | undefined>
): PortRange | null {
    const value = env[PORT_RANGE_ENV];
    return value ? parsePortRange(value) : null;
}

const canBind = (port: number, host: string): Promise<boolean> =>
    new Promise((resolve) => {
        const server = net.createServer();
        server.once("error", (error: NodeJS.ErrnoException) =>
            resolve(
                error.code === "EAFNOSUPPORT" || error.code === "EADDRNOTAVAIL"
            )
        );
        server.listen({ port, host, exclusive: true }, () =>
            server.close(() => resolve(true))
        );
    });

export const isPortFree = async (port: number): Promise<boolean> =>
    (await canBind(port, "::")) && (await canBind(port, "127.0.0.1"));

export const isPortAnswering = (port: number): Promise<boolean> =>
    new Promise((resolve) => {
        const socket = net.connect({ host: "127.0.0.1", port });
        const done = (answering: boolean) => {
            socket.destroy();
            resolve(answering);
        };
        socket.setTimeout(PROBE_TIMEOUT_MS, () => done(false));
        socket.once("connect", () => done(true));
        socket.once("error", () => done(false));
    });

const askSystemForPort = (): Promise<number> =>
    new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once("error", reject);
        server.listen({ port: 0, host: "127.0.0.1" }, () => {
            const address = server.address();
            const port =
                address !== null && typeof address === "object"
                    ? address.port
                    : 0;
            server.close(() => resolve(port));
        });
    });

export const isProcessAlive = (pid: number): boolean => {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
};

export const systemPortDeps = (
    lockRoot: string = defaultLockRoot()
): PortDeps => ({
    probe: isPortFree,
    ephemeralPort: askSystemForPort,
    isAlive: isProcessAlive,
    lockRoot,
    random: Math.random,
    worktreeExists: existsSync,
    now: () => new Date(),
});

const lockDirOf = (lockRoot: string, port: number): string =>
    path.join(lockRoot, `${port}.lock`);

const OWNER_FILE = "owner.json";

async function readOwner(lockDir: string): Promise<PortOwner | null> {
    const raw = await readFile(path.join(lockDir, OWNER_FILE), "utf8").catch(
        () => null
    );
    if (raw === null) {
        return null;
    }
    try {
        const parsed = JSON.parse(raw) as Partial<PortOwner>;
        return typeof parsed.pid === "number" &&
            typeof parsed.worktree === "string"
            ? {
                  pid: parsed.pid,
                  worktree: parsed.worktree,
                  service: String(parsed.service ?? ""),
                  reservedAt: String(parsed.reservedAt ?? ""),
              }
            : null;
    } catch {
        return null;
    }
}

async function writeOwner(lockDir: string, owner: PortOwner): Promise<void> {
    // Written beside the lock and renamed in, so a reader never sees a half-written owner.
    const draft = `${lockDir}.${process.pid}.owner`;
    await writeFile(draft, JSON.stringify(owner));
    await rename(draft, path.join(lockDir, OWNER_FILE));
}

async function lockIsStale(
    lockDir: string,
    port: number,
    deps: PortDeps
): Promise<boolean> {
    const owner = await readOwner(lockDir);
    if (owner === null) {
        const info = await stat(lockDir).catch(() => null);
        return (
            info === null ||
            deps.now().getTime() - info.mtimeMs > ORPHAN_LOCK_AGE_MS
        );
    }
    if (!deps.isAlive(owner.pid)) {
        return true;
    }
    return !deps.worktreeExists(owner.worktree) && (await deps.probe(port));
}

async function takeLock(
    lockDir: string,
    port: number,
    deps: PortDeps
): Promise<boolean> {
    try {
        await mkdir(lockDir);
        return true;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
            throw error;
        }
    }
    if (!(await lockIsStale(lockDir, port, deps))) {
        return false;
    }
    await rm(lockDir, { recursive: true, force: true });
    try {
        await mkdir(lockDir);
        return true;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") {
            return false;
        }
        throw error;
    }
}

export async function releasePort(
    lockRoot: string,
    port: number,
    worktree: string
): Promise<void> {
    const lockDir = lockDirOf(lockRoot, port);
    const owner = await readOwner(lockDir);
    if (owner === null || owner.worktree === worktree) {
        await rm(lockDir, { recursive: true, force: true });
    }
}

/**
 * Reserves one port for `owner`: the lock directory is created atomically, then the port
 * has to be free for real, because the `pnpm dev` of a person holds ports without a lock.
 */
export async function reservePort(
    port: number,
    owner: Omit<PortOwner, "reservedAt">,
    deps: PortDeps
): Promise<boolean> {
    await mkdir(deps.lockRoot, { recursive: true });
    const lockDir = lockDirOf(deps.lockRoot, port);
    if (!(await takeLock(lockDir, port, deps))) {
        return false;
    }
    await writeOwner(lockDir, {
        ...owner,
        reservedAt: deps.now().toISOString(),
    });
    if (await deps.probe(port)) {
        return true;
    }
    await rm(lockDir, { recursive: true, force: true });
    return false;
}

export async function setPortOwner(
    lockRoot: string,
    port: number,
    owner: PortOwner
): Promise<void> {
    await writeOwner(lockDirOf(lockRoot, port), owner);
}

export async function releasePorts(
    lockRoot: string,
    ports: Partial<StackPorts>,
    worktree: string
): Promise<void> {
    for (const port of Object.values(ports)) {
        await releasePort(lockRoot, port, worktree);
    }
}

async function reserveInRange(
    range: PortRange,
    taken: Set<number>,
    owner: Omit<PortOwner, "reservedAt">,
    deps: PortDeps
): Promise<number | null> {
    const size = range.end - range.start + 1;
    const offset = Math.floor(deps.random() * size);
    for (let step = 0; step < size; step++) {
        const port = range.start + ((offset + step) % size);
        if (!taken.has(port) && (await reservePort(port, owner, deps))) {
            return port;
        }
    }
    return null;
}

async function reserveEphemeral(
    taken: Set<number>,
    owner: Omit<PortOwner, "reservedAt">,
    deps: PortDeps
): Promise<number | null> {
    for (let attempt = 0; attempt < EPHEMERAL_ATTEMPTS; attempt++) {
        const port = await deps.ephemeralPort();
        if (!taken.has(port) && (await reservePort(port, owner, deps))) {
            return port;
        }
    }
    return null;
}

/**
 * Reserves one port per service. Two runs that start together never end with the same
 * port: each one holds the lock of every port it picked until it releases them.
 */
export async function reserveStackPorts(
    worktree: string,
    pid: number,
    deps: PortDeps,
    range: PortRange | null
): Promise<StackPorts> {
    const ports: Partial<StackPorts> = {};
    const taken = new Set<number>();
    for (const service of STACK_SERVICES) {
        const owner = { pid, worktree, service };
        const port =
            range === null
                ? await reserveEphemeral(taken, owner, deps)
                : await reserveInRange(range, taken, owner, deps);
        if (port === null) {
            await releasePorts(deps.lockRoot, ports, worktree);
            throw new Error(
                range === null
                    ? `não achei ${STACK_SERVICES.length} portas livres.`
                    : `não achei ${STACK_SERVICES.length} portas livres entre ${range.start} e ${range.end} (${PORT_RANGE_ENV}).`
            );
        }
        ports[service] = port;
        taken.add(port);
    }
    return ports as StackPorts;
}
