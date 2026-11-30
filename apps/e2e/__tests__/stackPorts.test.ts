import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
    type PortDeps,
    parsePortRange,
    readPortRange,
    releasePorts,
    reservePort,
    reserveStackPorts,
    STACK_SERVICES,
} from "../scripts/stackPorts";

let lockRoot: string;

const MIDDLE = 0.5;
const PORT_FIRST = 41_000;
const PORT_SECOND = 41_001;
const PORT_BUSY = 41_003;
const RANGE_8_END = 41_007;
const RANGE_10_END = 41_009;
const RANGE_12_END = 41_011;
const RANGE_16_END = 41_015;
const EPHEMERAL_BASE = 50_000;
const OTHER_PID = 9;
const SCRIPT_PORT_RANGE = /TEST_STACK_PORT_RANGE/;

const WORKTREE = "/work/a";
const OTHER_WORKTREE = "/work/b";
const SAME_PROCESS = 4242;

const depsOf = (overrides: Partial<PortDeps> = {}): PortDeps => {
    let next = EPHEMERAL_BASE;
    return {
        probe: () => Promise.resolve(true),
        ephemeralPort: () => {
            next += 1;
            return Promise.resolve(next);
        },
        isAlive: () => true,
        lockRoot,
        random: () => 0,
        worktreeExists: () => true,
        now: () => new Date("2026-11-30T10:00:00.000Z"),
        ...overrides,
    };
};

const plantLock = (port: number, owner: Record<string, unknown>) => {
    const dir = path.join(lockRoot, `${port}.lock`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "owner.json"), JSON.stringify(owner));
};

beforeEach(() => {
    lockRoot = mkdtempSync(path.join(tmpdir(), "stack-ports-"));
});

afterEach(() => {
    rmSync(lockRoot, { recursive: true, force: true });
});

describe("parsePortRange", () => {
    it("reads start and end", () => {
        expect(parsePortRange("41000-41007")).toEqual({
            start: PORT_FIRST,
            end: RANGE_8_END,
        });
    });

    it.each([
        "abc",
        "41000",
        "41000-",
        "41007-41000",
        "41000-41006",
        "80-9000",
        "41000-70000",
    ])("refuses %s and names the variable", (value) => {
        expect(() => parsePortRange(value)).toThrow(SCRIPT_PORT_RANGE);
    });

    it("treats an empty variable as absent", () => {
        expect(readPortRange({})).toBeNull();
        expect(readPortRange({ TEST_STACK_PORT_RANGE: "" })).toBeNull();
        expect(readPortRange({ TEST_STACK_PORT_RANGE: "41000-41009" })).toEqual(
            { start: PORT_FIRST, end: RANGE_10_END }
        );
    });
});

describe("reserveStackPorts", () => {
    it("gives every service its own port inside the range", async () => {
        const ports = await reserveStackPorts(
            WORKTREE,
            SAME_PROCESS,
            depsOf({ random: () => MIDDLE }),
            { start: PORT_FIRST, end: RANGE_12_END }
        );

        const values = Object.values(ports);
        expect(Object.keys(ports).sort()).toEqual([...STACK_SERVICES].sort());
        expect(new Set(values).size).toBe(STACK_SERVICES.length);
        for (const port of values) {
            expect(port).toBeGreaterThanOrEqual(PORT_FIRST);
            expect(port).toBeLessThanOrEqual(RANGE_12_END);
        }
    });

    it("never hands the same port to two runs that start together", async () => {
        const range = { start: PORT_FIRST, end: RANGE_16_END };
        const [first, second] = await Promise.all([
            reserveStackPorts(WORKTREE, 1, depsOf(), range),
            reserveStackPorts(OTHER_WORKTREE, 2, depsOf(), range),
        ]);

        const shared = Object.values(first).filter((port) =>
            Object.values(second).includes(port)
        );
        expect(shared).toEqual([]);
    });

    it("asks the system for ports when there is no range", async () => {
        const ports = await reserveStackPorts(
            WORKTREE,
            SAME_PROCESS,
            depsOf(),
            null
        );
        expect(Object.values(ports)).toHaveLength(STACK_SERVICES.length);
    });

    it("fails, and keeps no lock, when the range has no free port left", async () => {
        const range = { start: PORT_FIRST, end: RANGE_8_END };
        const busy = new Set([PORT_BUSY]);

        await expect(
            reserveStackPorts(
                WORKTREE,
                SAME_PROCESS,
                depsOf({ probe: (port) => Promise.resolve(!busy.has(port)) }),
                range
            )
        ).rejects.toThrow(SCRIPT_PORT_RANGE);

        const retaken = await reservePort(
            PORT_FIRST,
            { pid: OTHER_PID, worktree: OTHER_WORKTREE, service: "app" },
            depsOf()
        );
        expect(retaken).toBe(true);
    });
});

describe("reservePort", () => {
    const owner = { pid: OTHER_PID, worktree: WORKTREE, service: "api" };

    it("takes over a lock whose process died", async () => {
        plantLock(PORT_FIRST, {
            pid: 1,
            worktree: OTHER_WORKTREE,
            service: "app",
            reservedAt: "x",
        });

        const taken = await reservePort(
            PORT_FIRST,
            owner,
            depsOf({ isAlive: (pid) => pid !== 1 })
        );

        expect(taken).toBe(true);
    });

    it("skips a lock whose owner is alive", async () => {
        plantLock(PORT_FIRST, {
            pid: 1,
            worktree: OTHER_WORKTREE,
            service: "app",
            reservedAt: "x",
        });

        expect(await reservePort(PORT_FIRST, owner, depsOf())).toBe(false);
    });

    it("takes over the lock of a worktree that is gone when the port is quiet", async () => {
        plantLock(PORT_FIRST, {
            pid: 1,
            worktree: OTHER_WORKTREE,
            service: "app",
            reservedAt: "x",
        });

        expect(
            await reservePort(
                PORT_FIRST,
                owner,
                depsOf({ worktreeExists: () => false })
            )
        ).toBe(true);
    });

    it("skips a port something outside the registry listens on, and keeps no lock", async () => {
        const busy = depsOf({ probe: () => Promise.resolve(false) });

        expect(await reservePort(PORT_FIRST, owner, busy)).toBe(false);
        expect(await reservePort(PORT_FIRST, owner, depsOf())).toBe(true);
    });
});

describe("releasePorts", () => {
    it("removes only the locks of its own worktree", async () => {
        plantLock(PORT_FIRST, {
            pid: 1,
            worktree: WORKTREE,
            service: "app",
            reservedAt: "x",
        });
        plantLock(PORT_SECOND, {
            pid: 2,
            worktree: OTHER_WORKTREE,
            service: "app",
            reservedAt: "x",
        });

        await releasePorts(
            lockRoot,
            { app: PORT_FIRST, api: PORT_SECOND },
            WORKTREE
        );

        expect(
            await reservePort(
                PORT_FIRST,
                { pid: OTHER_PID, worktree: WORKTREE, service: "app" },
                depsOf()
            )
        ).toBe(true);
        expect(
            await reservePort(
                PORT_SECOND,
                { pid: OTHER_PID, worktree: WORKTREE, service: "api" },
                depsOf()
            )
        ).toBe(false);
    });
});
