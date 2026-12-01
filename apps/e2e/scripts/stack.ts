import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { REPO_ROOT } from "../support/paths.ts";
import { buildStackEnv, DEMO_PROJECT_ID } from "../support/stackEnv.ts";
import {
    buildEmulatorConfig,
    emulatorHosts,
    GENERATED_CONFIG_NAME,
} from "./stackConfig.ts";
import {
    isPortAnswering,
    isProcessAlive,
    type PortRange,
    readPortRange,
    releasePorts,
    reserveStackPorts,
    STACK_SERVICES,
    type StackPorts,
    setPortOwner,
    systemPortDeps,
} from "./stackPorts.ts";

const STACK_DIR = path.join(REPO_ROOT, ".test-stack");
const LOGS_DIR = path.join(STACK_DIR, "logs");
const STATE_FILE = path.join(STACK_DIR, "state.json");
const ENV_FILE = path.join(STACK_DIR, "env");

const MAX_BOOT_ATTEMPTS = 3;
const SERVICE_TIMEOUT_MS = 180_000;
const POLL_MS = 1000;
const STOP_GRACE_MS = 15_000;
const STOP_POLL_MS = 250;
const PORTS_CLOSED_MS = 10_000;

type BootService = "emulators" | "seed" | "api" | "app";
type Pids = Partial<Record<"emulators" | "api" | "app", number>>;

type StackState = {
    worktree: string;
    startedAt: string;
    attempt: number;
    ports: StackPorts;
    pids: Pids;
    urls: { app: string; api: string };
    firebaseConfig: string;
};

class BootFailure extends Error {
    service: BootService;
    url: string;

    constructor(service: BootService, url: string, reason: string) {
        super(reason);
        this.service = service;
        this.url = url;
    }
}

const say = (message: string) => process.stdout.write(`${message}\n`);
const complain = (message: string) => process.stderr.write(`${message}\n`);

const relative = (file: string) => path.relative(REPO_ROOT, file);

const configPathOf = (name: string) => path.join(REPO_ROOT, name);

async function readState(): Promise<StackState | null> {
    const raw = await readFile(STATE_FILE, "utf8").catch(() => null);
    if (raw === null) {
        return null;
    }
    try {
        return JSON.parse(raw) as StackState;
    } catch {
        return null;
    }
}

const urlsOf = (ports: StackPorts) => ({
    app: `http://localhost:${ports.app}`,
    api: `http://localhost:${ports.api}`,
});

function envLines(ports: StackPorts, configPath: string): string[] {
    const urls = urlsOf(ports);
    const hosts = emulatorHosts(ports);
    return [
        `STACK_APP_URL=${urls.app}`,
        `STACK_API_URL=${urls.api}`,
        `E2E_APP_PORT=${ports.app}`,
        `E2E_API_PORT=${ports.api}`,
        `TEST_STACK_FIREBASE_CONFIG=${configPath}`,
        `FIRESTORE_EMULATOR_HOST=${hosts.firestore}`,
        `FIREBASE_AUTH_EMULATOR_HOST=${hosts.auth}`,
        `FIREBASE_STORAGE_EMULATOR_HOST=${hosts.storage}`,
    ];
}

async function writeEmulatorConfig(
    ports: StackPorts,
    name: string
): Promise<string> {
    const base = JSON.parse(
        await readFile(path.join(REPO_ROOT, "firebase.json"), "utf8")
    );
    const configPath = configPathOf(name);
    await writeFile(
        configPath,
        `${JSON.stringify(buildEmulatorConfig(base, ports), null, 2)}\n`
    );
    return configPath;
}

function killGroup(pid: number, signal: NodeJS.Signals): void {
    try {
        process.kill(-pid, signal);
    } catch {
        // The group is already gone.
    }
}

const groupAlive = (pid: number): boolean => {
    try {
        process.kill(-pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
};

async function stopGroups(pids: Pids): Promise<void> {
    const entries = Object.entries(pids) as [keyof Pids, number][];
    for (const [name, pid] of entries) {
        killGroup(pid, name === "emulators" ? "SIGINT" : "SIGTERM");
    }
    const giveUpAt = Date.now() + STOP_GRACE_MS;
    while (
        Date.now() < giveUpAt &&
        entries.some(([, pid]) => groupAlive(pid))
    ) {
        await sleep(STOP_POLL_MS);
    }
    for (const [, pid] of entries) {
        if (groupAlive(pid)) {
            killGroup(pid, "SIGKILL");
        }
    }
}

async function portsClosed(ports: StackPorts): Promise<number[]> {
    const giveUpAt = Date.now() + PORTS_CLOSED_MS;
    let open: number[] = [];
    do {
        const answers = await Promise.all(
            Object.values(ports).map(async (port) => ({
                port,
                answering: await isPortAnswering(port),
            }))
        );
        open = answers.filter((entry) => entry.answering).map((e) => e.port);
        if (open.length === 0) {
            return open;
        }
        await sleep(STOP_POLL_MS);
    } while (Date.now() < giveUpAt);
    return open;
}

function spawnService(
    name: string,
    command: string,
    args: string[],
    env: Record<string, string>
): ChildProcess {
    const logFd = openSync(path.join(LOGS_DIR, `${name}.log`), "w");
    const child = spawn(command, args, {
        cwd: REPO_ROOT,
        detached: true,
        env: { ...process.env, ...env },
        stdio: ["ignore", logFd, logFd],
    });
    closeSync(logFd);
    return child;
}

async function waitFor(
    service: BootService,
    url: string,
    child: ChildProcess | null
): Promise<void> {
    let exited: string | null = null;
    child?.once("exit", (code, signal) => {
        exited = `o processo saiu antes de responder (${signal ?? `código ${code}`})`;
    });
    child?.once("error", (error) => {
        exited = `o processo não iniciou (${error.message})`;
    });
    const giveUpAt = Date.now() + SERVICE_TIMEOUT_MS;
    while (Date.now() < giveUpAt) {
        if (exited !== null) {
            throw new BootFailure(service, url, exited);
        }
        const answered = await fetch(url, { redirect: "follow" })
            .then((response) => response.ok)
            .catch(() => false);
        if (answered) {
            return;
        }
        await sleep(POLL_MS);
    }
    throw new BootFailure(service, url, "sem resposta em 180 s");
}

type Boot = { pids: Pids; configPath: string };

async function bootOnce(ports: StackPorts, boot: Boot): Promise<void> {
    const urls = urlsOf(ports);
    const hosts = emulatorHosts(ports);
    const stackEnv = (target: "api" | "app") =>
        buildStackEnv(target, { urls, emulators: hosts });

    const emulators = spawnService(
        "emulators",
        "pnpm",
        [
            "exec",
            "firebase",
            "emulators:start",
            "--only",
            "auth,firestore,storage",
            "--project",
            DEMO_PROJECT_ID,
            "--config",
            boot.configPath,
        ],
        {}
    );
    boot.pids.emulators = emulators.pid;
    await waitFor("emulators", `http://${hosts.auth}/`, emulators);

    try {
        execFileSync(process.execPath, ["scripts/seed-emulator.mjs"], {
            cwd: path.join(REPO_ROOT, "apps/api"),
            env: { ...process.env, ...stackEnv("api") },
            stdio: "pipe",
        });
    } catch (error) {
        throw new BootFailure(
            "seed",
            `http://${hosts.firestore}/`,
            `o seed dos emuladores falhou (${(error as Error).message.split("\n")[0]})`
        );
    }

    const api = spawnService(
        "api",
        "pnpm",
        ["--filter", "api", "exec", "next", "dev", "-p", String(ports.api)],
        stackEnv("api")
    );
    boot.pids.api = api.pid;
    await waitFor("api", `${urls.api}/health/ready`, api);

    const app = spawnService(
        "app",
        "pnpm",
        ["--filter", "app", "exec", "next", "dev", "-p", String(ports.app)],
        stackEnv("app")
    );
    boot.pids.app = app.pid;
    await waitFor("app", `${urls.app}/pt-br/sign-in`, app);
    for (const child of [emulators, api, app]) {
        child.unref();
    }
}

async function transferPortOwners(
    ports: StackPorts,
    pids: Pids
): Promise<void> {
    const ownerOf = (service: (typeof STACK_SERVICES)[number]) => {
        if (service === "app") {
            return pids.app;
        }
        return service === "api" ? pids.api : pids.emulators;
    };
    for (const service of STACK_SERVICES) {
        const pid = ownerOf(service);
        if (pid !== undefined) {
            await setPortOwner(systemPortDeps().lockRoot, ports[service], {
                pid,
                worktree: REPO_ROOT,
                service,
                reservedAt: new Date().toISOString(),
            });
        }
    }
}

async function cleanLeftovers(state: StackState): Promise<void> {
    await stopGroups(state.pids);
    await releasePorts(systemPortDeps().lockRoot, state.ports, REPO_ROOT);
    await rm(configPathOf(state.firebaseConfig), { force: true });
    await rm(STATE_FILE, { force: true });
    await rm(ENV_FILE, { force: true });
}

function printStack(state: StackState): void {
    const configPath = configPathOf(state.firebaseConfig);
    for (const line of envLines(state.ports, configPath)) {
        say(line);
    }
}

async function up(): Promise<number> {
    const range: PortRange | null = readPortRange(process.env);
    const existing = await readState();
    if (existing !== null) {
        if (Object.values(existing.pids).some((pid) => isProcessAlive(pid))) {
            say("stack:up: este worktree já tem uma pilha de teste de pé.");
            printStack(existing);
            return 0;
        }
        await cleanLeftovers(existing);
    }

    await mkdir(LOGS_DIR, { recursive: true });
    const deps = systemPortDeps();
    let last: BootFailure | null = null;

    for (let attempt = 1; attempt <= MAX_BOOT_ATTEMPTS; attempt++) {
        const ports = await reserveStackPorts(
            REPO_ROOT,
            process.pid,
            deps,
            range
        );
        const boot: Boot = {
            pids: {},
            configPath: await writeEmulatorConfig(ports, GENERATED_CONFIG_NAME),
        };
        const abort = async () => {
            await stopGroups(boot.pids);
            await releasePorts(deps.lockRoot, ports, REPO_ROOT);
            await rm(boot.configPath, { force: true });
        };
        const onSignal = () => {
            abort().finally(() => process.exit(1));
        };
        process.once("SIGINT", onSignal);
        process.once("SIGTERM", onSignal);
        try {
            await bootOnce(ports, boot);
        } catch (error) {
            process.off("SIGINT", onSignal);
            process.off("SIGTERM", onSignal);
            await abort();
            if (!(error instanceof BootFailure)) {
                throw error;
            }
            last = error;
            complain(
                `stack:up: tentativa ${attempt} de ${MAX_BOOT_ATTEMPTS}: ${error.service} não respondeu em ${error.url} (${error.message}).`
            );
            continue;
        }
        process.off("SIGINT", onSignal);
        process.off("SIGTERM", onSignal);

        await transferPortOwners(ports, boot.pids);
        const state: StackState = {
            worktree: REPO_ROOT,
            startedAt: new Date().toISOString(),
            attempt,
            ports,
            pids: boot.pids,
            urls: urlsOf(ports),
            firebaseConfig: GENERATED_CONFIG_NAME,
        };
        await writeFile(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
        await writeFile(
            ENV_FILE,
            `${envLines(ports, boot.configPath).join("\n")}\n`
        );
        printStack(state);
        return 0;
    }

    const service = last?.service ?? "emulators";
    complain(
        `stack:up: ${service} não respondeu em ${last?.url ?? "?"} depois de ${MAX_BOOT_ATTEMPTS} tentativas (última: ${last?.message ?? "sem detalhe"}). Log: ${relative(path.join(LOGS_DIR, `${service === "seed" ? "emulators" : service}.log`))}`
    );
    return 1;
}

async function down(): Promise<number> {
    const state = await readState();
    if (state === null) {
        say("stack:down: não havia pilha de teste neste worktree.");
        return 0;
    }
    await stopGroups(state.pids);
    const stillOpen = await portsClosed(state.ports);
    if (stillOpen.length > 0) {
        complain(
            `stack:down: as portas ${stillOpen.join(", ")} ainda respondem; as reservas e o estado ficam para uma nova tentativa.`
        );
        return 1;
    }
    await releasePorts(systemPortDeps().lockRoot, state.ports, REPO_ROOT);
    await rm(configPathOf(state.firebaseConfig), { force: true });
    await rm(STATE_FILE, { force: true });
    await rm(ENV_FILE, { force: true });
    say(
        `stack:down: pilha derrubada; portas ${Object.values(state.ports).join(", ")} liberadas.`
    );
    return 0;
}

async function run(command: string[]): Promise<number> {
    const [file, ...args] = command;
    if (file === undefined) {
        complain("stack:run: informe o comando, ex.: pnpm stack:run pnpm e2e");
        return 1;
    }
    const range = readPortRange(process.env);
    const deps = systemPortDeps();
    const ports = await reserveStackPorts(REPO_ROOT, process.pid, deps, range);
    const configPath = await writeEmulatorConfig(
        ports,
        `firebase.test-stack.run-${process.pid}.json`
    );
    const child = spawn(file, args, {
        cwd: process.env.INIT_CWD ?? REPO_ROOT,
        env: {
            ...process.env,
            E2E_APP_PORT: String(ports.app),
            E2E_API_PORT: String(ports.api),
            TEST_STACK_FIREBASE_CONFIG: configPath,
        },
        stdio: "inherit",
    });
    const forward = (signal: NodeJS.Signals) => () => child.kill(signal);
    const onInt = forward("SIGINT");
    const onTerm = forward("SIGTERM");
    process.on("SIGINT", onInt);
    process.on("SIGTERM", onTerm);
    try {
        return await new Promise<number>((resolve) => {
            child.once("error", (error) => {
                complain(`stack:run: ${error.message}`);
                resolve(1);
            });
            child.once("exit", (code, signal) =>
                resolve(signal ? 1 : (code ?? 1))
            );
        });
    } finally {
        process.off("SIGINT", onInt);
        process.off("SIGTERM", onTerm);
        await releasePorts(deps.lockRoot, ports, REPO_ROOT);
        await rm(configPath, { force: true });
    }
}

async function main(argv: string[]): Promise<number> {
    const [subcommand, ...rest] = argv;
    const commandStart = rest.findIndex((word) => word !== "--");
    const command = commandStart === -1 ? [] : rest.slice(commandStart);
    if (subcommand === "up") {
        return await up();
    }
    if (subcommand === "down") {
        return await down();
    }
    if (subcommand === "run") {
        return await run(command);
    }
    complain("uso: stack <up|down|run -- <comando>>");
    return 1;
}

main(process.argv.slice(2))
    .then((code) => {
        process.exitCode = code;
    })
    .catch((error: Error) => {
        complain(`stack: ${error.message}`);
        process.exitCode = 1;
    });
