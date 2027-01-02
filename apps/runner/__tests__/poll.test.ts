import type { RunnerHealth } from "@repo/kanban-contract";
import { describe, expect, it, vi } from "vitest";
import { ApiError, type RunnerApi } from "../src/api.ts";
import type { HealthMonitor } from "../src/health.ts";
import {
    failureBackoff,
    failureMessage,
    IDLE_AFTER_MS,
    IDLE_POLL_MS,
    lowDiskMessage,
    MIN_FREE_DISK_BYTES,
    nextIdleWait,
    POLL_MS,
    pollForWork,
} from "../src/poll.ts";
import { jobFixture } from "./fixtures.ts";

const UNAUTHORIZED = 401;
const POLLS_BEFORE_CTRL_C = 3;
const CLAIMS_AFTER_FREE = 3;
const SETTLE_MS = 20;

const apiWith = (claim: RunnerApi["claim"]): RunnerApi => ({
    claim,
    reportVerification: vi.fn(),
    heartbeat: vi.fn(),
    finish: vi.fn(),
    reportCycleWork: vi.fn(),
    tool: vi.fn(),
});

const options = (api: RunnerApi, signal: AbortSignal) => ({
    api,
    signal,
    apiUrl: "http://x",
    runner: { name: "m", id: "runnerM1" },
    home: "/nowhere",
    repoBase: "file:///nowhere",
    agent: { command: "true", args: [] },
    permissions: { mode: "acceptEdits" as const, allow: [] },
    keepWorktrees: false,
    log: () => null,
    pollIntervalMs: 1,
});

describe("pollForWork", () => {
    it("ends when the board says the runner was revoked", async () => {
        const api = apiWith(() =>
            Promise.reject(new ApiError(UNAUTHORIZED, "RUNNER_REVOKED"))
        );
        await expect(
            pollForWork(options(api, new AbortController().signal))
        ).resolves.toEqual({ reason: "refused", code: "RUNNER_REVOKED" });
    });

    it("keeps polling while there is nothing to run, and stops on Ctrl+C", async () => {
        const controller = new AbortController();
        let polls = 0;
        const api = apiWith(() => {
            polls += 1;
            if (polls === POLLS_BEFORE_CTRL_C) {
                controller.abort();
            }
            return Promise.resolve({ job: null });
        });

        await expect(
            pollForWork(options(api, controller.signal))
        ).resolves.toEqual({
            reason: "stopped",
        });
        expect(polls).toBe(POLLS_BEFORE_CTRL_C);
    });

    it("waits and retries when the board is unreachable", async () => {
        const controller = new AbortController();
        let polls = 0;
        const api = apiWith(() => {
            polls += 1;
            if (polls === 1) {
                return Promise.reject(new TypeError("fetch failed"));
            }
            controller.abort();
            return Promise.resolve({ job: null });
        });

        await pollForWork(options(api, controller.signal));
        expect(polls).toBe(2);
    });
});

const blockedHealth = (): RunnerHealth => ({
    claude: { installed: true, version: "2.1.321" },
    login: { status: "invalid", kind: "none", expiresAt: null },
    git: { installed: true, version: "git" },
    gh: { installed: true, authenticated: true },
    node: { version: "v22" },
});

describe("pollForWork with a health monitor", () => {
    it("asks the monitor before every claim", async () => {
        const controller = new AbortController();
        const refreshIfDue = vi.fn(() => Promise.resolve(blockedHealth()));
        const monitor: HealthMonitor = {
            current: () => null,
            refreshIfDue,
        };
        let polls = 0;
        const api = apiWith(() => {
            polls += 1;
            if (polls === 2) {
                controller.abort();
            }
            return Promise.resolve({ job: null });
        });

        await pollForWork({
            ...options(api, controller.signal),
            health: monitor,
        });

        expect(refreshIfDue).toHaveBeenCalledTimes(2);
    });

    it("hands a job received while blocked to runJob with the reason, which closes it as failed", async () => {
        const controller = new AbortController();
        const tool = vi.fn((_token: string, _name: string, _input: unknown) =>
            Promise.resolve({})
        );
        const finish = vi.fn(() => Promise.resolve({ recorded: true }));
        const api: RunnerApi = {
            claim: vi
                .fn()
                .mockResolvedValueOnce({ job: jobFixture() })
                .mockImplementation(() => {
                    controller.abort();
                    return Promise.resolve({ job: null });
                }),
            reportVerification: vi.fn(),
            heartbeat: vi.fn(),
            finish,
            reportCycleWork: vi.fn(),
            tool,
        };

        await pollForWork({
            ...options(api, controller.signal),
            health: {
                current: () => blockedHealth(),
                refreshIfDue: () => Promise.resolve(blockedHealth()),
            },
        });

        const closing = tool.mock.calls.find(
            ([, name]) => name === "complete_stage"
        );
        expect(closing?.[2]).toMatchObject({ outcome: "failed" });
        expect(JSON.stringify(closing?.[2])).toContain("claude auth login");
        expect(finish).toHaveBeenCalledTimes(1);
    });
});

describe("poll intervals", () => {
    const THIRTY_SECONDS_MS = 30_000;
    const TWO_MINUTES_MS = 120_000;
    const MANY_FAILURES = 5;

    it("polls every 30 s until 5 min without work, then every 120 s", () => {
        expect(nextIdleWait(0, POLL_MS)).toBe(THIRTY_SECONDS_MS);
        expect(nextIdleWait(IDLE_AFTER_MS - 1, POLL_MS)).toBe(POLL_MS);
        expect(nextIdleWait(IDLE_AFTER_MS, POLL_MS)).toBe(TWO_MINUTES_MS);
    });

    it("keeps a longer interval chosen by the person", () => {
        const slower = 2 * TWO_MINUTES_MS;
        expect(nextIdleWait(IDLE_AFTER_MS, slower)).toBe(slower);
    });

    it("backs off up to 120 s after failures", () => {
        expect(failureBackoff(1, POLL_MS)).toBe(2 * THIRTY_SECONDS_MS);
        expect(failureBackoff(MANY_FAILURES, POLL_MS)).toBe(IDLE_POLL_MS);
    });

    it("says the Firestore quota ran out instead of a generic outage", () => {
        const QUOTA_STATUS = 503;
        const SERVER_ERROR = 500;
        expect(
            failureMessage(
                new ApiError(QUOTA_STATUS, "FIRESTORE_QUOTA_EXCEEDED"),
                IDLE_POLL_MS
            )
        ).toBe("cota do Firestore esgotada; nova tentativa em 120 s");
        expect(failureMessage(new ApiError(SERVER_ERROR, null), POLL_MS)).toBe(
            "board fora do ar (HTTP 500); nova tentativa em 30 s"
        );
        expect(
            failureMessage(
                new ApiError(QUOTA_STATUS, "GITHUB_UNAVAILABLE"),
                POLL_MS
            )
        ).toBe("board fora do ar (GITHUB_UNAVAILABLE); nova tentativa em 30 s");
    });

    it("waits 30 s while idle and 120 s once idle for 5 min, without claiming more often", async () => {
        const controller = new AbortController();
        let clock = 0;
        const waits: number[] = [];
        const api = apiWith(() => Promise.resolve({ job: null }));
        const IDLE_POLLS = 14;

        await pollForWork({
            ...options(api, controller.signal),
            pollIntervalMs: POLL_MS,
            now: () => clock,
            sleep: (ms) => {
                waits.push(ms);
                clock += ms;
                if (waits.length === IDLE_POLLS) {
                    controller.abort();
                }
                return Promise.resolve();
            },
        });

        const shortWaits = IDLE_AFTER_MS / POLL_MS;
        expect(waits.slice(0, shortWaits)).toEqual(
            Array.from({ length: shortWaits }, () => POLL_MS)
        );
        expect(waits.slice(shortWaits)).toEqual(
            Array.from({ length: IDLE_POLLS - shortWaits }, () => IDLE_POLL_MS)
        );
    });

    it("logs the quota error and retries with the backoff", async () => {
        const controller = new AbortController();
        const lines: string[] = [];
        const QUOTA_STATUS = 503;
        const api = apiWith(() => {
            controller.abort();
            return Promise.reject(
                new ApiError(QUOTA_STATUS, "FIRESTORE_QUOTA_EXCEEDED")
            );
        });

        await pollForWork({
            ...options(api, controller.signal),
            pollIntervalMs: POLL_MS,
            log: (line: string) => {
                lines.push(line);
            },
            sleep: () => Promise.resolve(),
        });

        expect(lines).toEqual([
            "cota do Firestore esgotada; nova tentativa em 60 s",
        ]);
    });

    it("does not claim while the disk is nearly full, and claims again once space is freed", async () => {
        const controller = new AbortController();
        const lines: string[] = [];
        const waits: number[] = [];
        const LOW_DISK_CHECKS = 2;
        let checks = 0;
        const claim = vi.fn(() => {
            controller.abort();
            return Promise.resolve({ job: null });
        });

        await pollForWork({
            ...options(apiWith(claim), controller.signal),
            log: (line: string) => {
                lines.push(line);
            },
            sleep: (ms) => {
                waits.push(ms);
                return Promise.resolve();
            },
            freeDiskBytes: () => {
                checks += 1;
                return Promise.resolve(
                    checks <= LOW_DISK_CHECKS ? 0 : MIN_FREE_DISK_BYTES
                );
            },
        });

        expect(claim).toHaveBeenCalledTimes(1);
        expect(waits.slice(0, LOW_DISK_CHECKS)).toEqual([
            IDLE_POLL_MS,
            IDLE_POLL_MS,
        ]);
        expect(lines).toEqual([
            lowDiskMessage("/nowhere", 0, MIN_FREE_DISK_BYTES),
            "espaço em disco liberado; voltando a buscar trabalho",
        ]);
    });

    it("says how much is free and the minimum it waits for", () => {
        const HALF_GIB = 536_870_912;
        expect(lowDiskMessage("/runner", HALF_GIB, MIN_FREE_DISK_BYTES)).toBe(
            "pouco espaço em disco: 0.5 GiB livres em /runner, abaixo de 5.0 GiB; o runner não pega trabalho até liberar espaço"
        );
    });

    it("never reads the disk when the minimum is 0", async () => {
        const controller = new AbortController();
        const freeDiskBytes = vi.fn(() => Promise.resolve(0));
        const claim = vi.fn(() => {
            controller.abort();
            return Promise.resolve({ job: null });
        });

        await pollForWork({
            ...options(apiWith(claim), controller.signal),
            minFreeDiskBytes: 0,
            freeDiskBytes,
            sleep: () => Promise.resolve(),
        });

        expect(freeDiskBytes).not.toHaveBeenCalled();
        expect(claim).toHaveBeenCalledTimes(1);
    });
});

describe("pollForWork with slots", () => {
    const jobOf = (runId: string, branch: string) =>
        jobFixture({ runId, branch, slug: branch.replace("feat/", "") });
    const result = {
        exit: "exited" as const,
        turns: 0,
        durationMs: 0,
        revoked: false,
    };

    function gate() {
        let open: () => void = () => null;
        const opened = new Promise<void>((resolve) => {
            open = resolve;
        });
        return { opened, open };
    }

    it("runs two jobs at once and claims nothing while both slots are taken", async () => {
        const controller = new AbortController();
        const first = gate();
        const second = gate();
        const gates = new Map([
            ["r1", first],
            ["r2", second],
        ]);
        const started: string[] = [];
        const claim = vi
            .fn()
            .mockResolvedValueOnce({ job: jobOf("r1", "feat/a") })
            .mockResolvedValueOnce({ job: jobOf("r2", "feat/b") })
            .mockImplementation(() => {
                controller.abort();
                return Promise.resolve({ job: null });
            });
        const run = vi.fn(async (job: { runId: string }) => {
            started.push(job.runId);
            await gates.get(job.runId)?.opened;
            return result;
        });

        const ended = pollForWork({
            ...options(apiWith(claim), controller.signal),
            slots: 2,
            run: run as never,
        });
        await vi.waitFor(() => expect(started).toEqual(["r1", "r2"]));
        expect(claim).toHaveBeenCalledTimes(2);

        first.open();
        await vi.waitFor(() =>
            expect(claim).toHaveBeenCalledTimes(CLAIMS_AFTER_FREE)
        );
        second.open();
        await expect(ended).resolves.toEqual({ reason: "stopped" });
    });

    it("keeps the other slot running when one job fails", async () => {
        const controller = new AbortController();
        const slow = gate();
        let finished = false;
        const claim = vi
            .fn()
            .mockResolvedValueOnce({ job: jobOf("slow", "feat/a") })
            .mockResolvedValueOnce({ job: jobOf("bad", "feat/b") })
            .mockImplementation(() => {
                controller.abort();
                return Promise.resolve({ job: null });
            });
        const run = vi.fn(async (job: { runId: string }) => {
            if (job.runId === "bad") {
                throw new Error("boom");
            }
            await slow.opened;
            finished = true;
            return result;
        });
        const lines: string[] = [];

        const ended = pollForWork({
            ...options(apiWith(claim), controller.signal),
            log: (line: string) => lines.push(line),
            slots: 2,
            run: run as never,
        });
        await vi.waitFor(() =>
            expect(lines.some((line) => line.includes("boom"))).toBe(true)
        );
        expect(finished).toBe(false);
        slow.open();
        await expect(ended).resolves.toEqual({ reason: "stopped" });
        expect(finished).toBe(true);
    });

    it("waits for every running job before it returns after an abort", async () => {
        const controller = new AbortController();
        const hold = gate();
        let done = false;
        const claim = vi
            .fn()
            .mockResolvedValueOnce({ job: jobOf("r1", "feat/a") })
            .mockImplementation(() => Promise.resolve({ job: null }));
        const run = vi.fn(async () => {
            await hold.opened;
            done = true;
            return result;
        });

        const ended = pollForWork({
            ...options(apiWith(claim), controller.signal),
            slots: 2,
            run: run as never,
        });
        await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
        controller.abort();
        await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
        expect(done).toBe(false);
        hold.open();
        await expect(ended).resolves.toEqual({ reason: "stopped" });
        expect(done).toBe(true);
    });

    it("waits for the running jobs and then reports a revoked runner", async () => {
        const hold = gate();
        let done = false;
        const claim = vi
            .fn()
            .mockResolvedValueOnce({ job: jobOf("r1", "feat/a") })
            .mockRejectedValue(new ApiError(UNAUTHORIZED, "RUNNER_REVOKED"));
        const run = vi.fn(async () => {
            await hold.opened;
            done = true;
            return result;
        });

        const ended = pollForWork({
            ...options(apiWith(claim), new AbortController().signal),
            slots: 2,
            run: run as never,
        });
        await vi.waitFor(() => expect(claim).toHaveBeenCalledTimes(2));
        expect(done).toBe(false);
        hold.open();
        await expect(ended).resolves.toEqual({
            reason: "refused",
            code: "RUNNER_REVOKED",
        });
        expect(done).toBe(true);
    });

    it("starts a job of the same branch only after the previous one ended", async () => {
        const controller = new AbortController();
        const hold = gate();
        const started: string[] = [];
        const claim = vi
            .fn()
            .mockResolvedValueOnce({ job: jobOf("r1", "feat/a") })
            .mockResolvedValueOnce({ job: jobOf("r2", "feat/a") })
            .mockImplementation(() => {
                controller.abort();
                return Promise.resolve({ job: null });
            });
        const run = vi.fn(async (job: { runId: string }) => {
            started.push(job.runId);
            if (job.runId === "r1") {
                await hold.opened;
            }
            return result;
        });

        const ended = pollForWork({
            ...options(apiWith(claim), controller.signal),
            slots: 2,
            run: run as never,
        });
        await vi.waitFor(() => expect(claim).toHaveBeenCalledTimes(2));
        await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
        expect(started).toEqual(["r1"]);
        hold.open();
        await expect(ended).resolves.toEqual({ reason: "stopped" });
        expect(started).toEqual(["r1", "r2"]);
    });

    it("gives the jobs the set of runs live in this process", async () => {
        const controller = new AbortController();
        const seen: string[][] = [];
        const claim = vi
            .fn()
            .mockResolvedValueOnce({ job: jobOf("r1", "feat/a") })
            .mockImplementation(() => {
                controller.abort();
                return Promise.resolve({ job: null });
            });
        const run = vi.fn(
            (_job: unknown, context: { liveRuns?: ReadonlySet<string> }) => {
                seen.push([...(context.liveRuns ?? [])]);
                return Promise.resolve(result);
            }
        );

        await pollForWork({
            ...options(apiWith(claim), controller.signal),
            slots: 2,
            run: run as never,
        });

        expect(seen).toEqual([["r1"]]);
    });
});
