import {
    RUN_HEARTBEAT_LOST_MS,
    RUNNER_CLAIM_GRACE_MS,
    RUNNER_ONLINE_WINDOW_MS,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    activeUsageHold,
    claimDeadline,
    deferForUsageHold,
    findLost,
    findUnclaimed,
    isRunnerAvailable,
    isRunnerOnline,
    pickClaimable,
    runnersAllBusy,
    runnersKeepQueueWaiting,
} from "@/(shared)/lib/runner/runner-claim";
import type { RunContinuation } from "@/(shared)/mappers/run.mapper";
import {
    isoAfter,
    isoBefore,
    NOW,
    RECENT_MS,
    runFixture,
    runnerFixture,
    SECOND_MS,
    TEN_MINUTES_MS,
} from "./runnerFixtures";

describe("isRunnerOnline", () => {
    it("counts a contact up to 180 s old as online, longer than the idle poll", () => {
        expect(
            isRunnerOnline(
                runnerFixture({
                    lastSeenAt: isoBefore(RUNNER_ONLINE_WINDOW_MS),
                }),
                NOW
            )
        ).toBe(true);
        expect(
            isRunnerOnline(
                runnerFixture({
                    lastSeenAt: isoBefore(RUNNER_ONLINE_WINDOW_MS + 1),
                }),
                NOW
            )
        ).toBe(false);
    });

    it("never counts a revoked runner", () => {
        expect(
            isRunnerOnline(runnerFixture({ deletedAt: isoBefore(1) }), NOW)
        ).toBe(false);
    });
});

describe("isRunnerAvailable", () => {
    const signedOut = {
        claude: { installed: true, version: "2.1.321" },
        login: {
            status: "invalid" as const,
            kind: "none" as const,
            expiresAt: null,
        },
        git: { installed: true, version: "git" },
        gh: { installed: true, authenticated: true },
        node: { version: "v22" },
    };
    const ready = {
        ...signedOut,
        login: {
            status: "valid" as const,
            kind: "long_lived_token" as const,
            expiresAt: null,
        },
    };

    it("takes an online runner that is ready or reported nothing", () => {
        expect(isRunnerAvailable(runnerFixture({ health: ready }), NOW)).toBe(
            true
        );
        expect(isRunnerAvailable(runnerFixture({ health: null }), NOW)).toBe(
            true
        );
    });

    it("leaves out an online runner without a login", () => {
        expect(
            isRunnerAvailable(runnerFixture({ health: signedOut }), NOW)
        ).toBe(false);
    });

    it("leaves out an offline runner, ready or not", () => {
        expect(
            isRunnerAvailable(
                runnerFixture({
                    health: ready,
                    lastSeenAt: isoBefore(RUNNER_ONLINE_WINDOW_MS + 1),
                }),
                NOW
            )
        ).toBe(false);
    });
});

describe("pickClaimable", () => {
    const runner = runnerFixture();

    it("keeps a run on a work base for a runner that knows cycle runs", () => {
        const runs = [runFixture({ workBase: "cycle/x" })];

        expect(
            pickClaimable(runs, runnerFixture({ kinds: ["card"] }), NOW)
        ).toBeNull();
        expect(
            pickClaimable(
                runs,
                runnerFixture({ kinds: ["card", "cycle"] }),
                NOW
            )
        ).not.toBeNull();
    });

    it("hands a continuation only to the runner that kept its worktree", () => {
        const continuation: RunContinuation = {
            fromRunId: "r0",
            runnerId: "runnerB",
            sessionId: "sess-1",
            worktreeId: "r0",
            number: 1,
            runnerName: "laptop",
            reason: "turn_limit",
        };
        const runs = [runFixture({ id: "resume", continuation })];

        expect(pickClaimable(runs, runner, NOW)).toBeNull();
        expect(
            pickClaimable(runs, runnerFixture({ id: "runnerB" }), NOW)?.id
        ).toBe("resume");
    });

    it("ignores runs of another person, of the fake executor, already claimed or not started", () => {
        const runs = [
            runFixture({
                id: "other",
                triggeredBy: { userId: "u2", login: "x" },
            }),
            runFixture({ id: "fake", executor: "fake" }),
            runFixture({ id: "claimed", runnerId: "runnerB" }),
            runFixture({ id: "queued", status: "queued" }),
        ];
        expect(pickClaimable(runs, runner, NOW)).toBeNull();
    });

    it("takes the oldest run that started", () => {
        const runs = [
            runFixture({ id: "newer", startedAt: isoBefore(SECOND_MS) }),
            runFixture({ id: "older", startedAt: isoBefore(RECENT_MS * 2) }),
        ];
        expect(pickClaimable(runs, runner, NOW)?.id).toBe("older");
    });

    it("still takes a run whose deadline passed while it waited for a runner", () => {
        const runs = [runFixture({ id: "late", deadlineAt: isoBefore(1) })];
        expect(pickClaimable(runs, runner, NOW)?.id).toBe("late");
    });

    it("follows the stored queue position over the release order", () => {
        const runs = [
            runFixture({ id: "older", startedAt: isoBefore(RECENT_MS * 2) }),
            runFixture({
                id: "moved",
                startedAt: isoBefore(SECOND_MS),
                queueRank: Date.parse(isoBefore(TEN_MINUTES_MS)),
            }),
        ];
        expect(pickClaimable(runs, runner, NOW)?.id).toBe("moved");
    });

    it("breaks a tie by id", () => {
        const startedAt = isoBefore(RECENT_MS);
        const runs = [
            runFixture({ id: "b", startedAt }),
            runFixture({ id: "a", startedAt }),
        ];
        expect(pickClaimable(runs, runner, NOW)?.id).toBe("a");
    });

    it("keeps a retry in its position and skips it until its time", () => {
        const runs = [
            runFixture({
                id: "retry",
                startedAt: isoBefore(RECENT_MS * 2),
                notBefore: isoAfter(SECOND_MS),
            }),
            runFixture({ id: "next", startedAt: isoBefore(SECOND_MS) }),
        ];
        expect(pickClaimable(runs, runner, NOW)?.id).toBe("next");
    });

    it("leaves a discovery to a runner that said it knows discoveries", () => {
        const runs = [runFixture({ id: "discovery", kind: "discovery" })];

        expect(
            pickClaimable(runs, runnerFixture({ kinds: ["card"] }), NOW)
        ).toBeNull();
        expect(pickClaimable(runs, runner, NOW)?.id).toBe("discovery");
    });

    it("waits for a retry's time before handing it over", () => {
        const waiting = [runFixture({ notBefore: isoAfter(SECOND_MS) })];
        const due = [runFixture({ notBefore: isoBefore(SECOND_MS) })];

        expect(pickClaimable(waiting, runner, NOW)).toBeNull();
        expect(pickClaimable(due, runner, NOW)?.id).toBe("run1");
    });
});

describe("activeUsageHold", () => {
    it("returns the hold while it is ahead, and nothing once it passed", () => {
        expect(
            activeUsageHold({ usageLimitedUntil: isoAfter(RECENT_MS) }, NOW)
        ).toEqual(new Date(isoAfter(RECENT_MS)));
        expect(
            activeUsageHold({ usageLimitedUntil: isoBefore(SECOND_MS) }, NOW)
        ).toBeNull();
        expect(activeUsageHold({ usageLimitedUntil: null }, NOW)).toBeNull();
    });
});

describe("deferForUsageHold", () => {
    const hold = new Date(isoAfter(TEN_MINUTES_MS));

    it("moves the start to the hold and the deadline by the same amount", () => {
        const run = runFixture();
        const waitsFrom = Date.parse(run.startedAt as string);
        const shift = deferForUsageHold(run, hold);

        expect(shift?.notBefore).toEqual(hold);
        expect(shift?.deadlineAt.getTime()).toBe(
            Date.parse(run.deadlineAt as string) + hold.getTime() - waitsFrom
        );
    });

    it("counts from the retry time when the run already waits for one", () => {
        const notBefore = isoAfter(SECOND_MS);
        const run = runFixture({ notBefore });
        const shift = deferForUsageHold(run, hold);

        expect(shift?.deadlineAt.getTime()).toBe(
            Date.parse(run.deadlineAt as string) +
                hold.getTime() -
                Date.parse(notBefore)
        );
    });

    it("leaves a run that already waits past the hold", () => {
        const run = runFixture({ notBefore: isoAfter(TEN_MINUTES_MS * 2) });

        expect(deferForUsageHold(run, hold)).toBeNull();
        expect(
            deferForUsageHold(
                runFixture({ notBefore: hold.toISOString() }),
                hold
            )
        ).toBeNull();
    });
});

describe("findUnclaimed", () => {
    it("ends a local run nobody claimed after four minutes, not before", () => {
        const late = runFixture({
            id: "late",
            startedAt: isoBefore(RUNNER_CLAIM_GRACE_MS),
        });
        const early = runFixture({
            id: "early",
            startedAt: isoBefore(RUNNER_CLAIM_GRACE_MS - 1),
        });
        expect(findUnclaimed([late, early], NOW).map((run) => run.id)).toEqual([
            "late",
        ]);
    });

    it("counts the four minutes from a retry's time, not from its promotion", () => {
        const retry = runFixture({
            startedAt: isoBefore(TEN_MINUTES_MS),
            notBefore: isoBefore(RUNNER_CLAIM_GRACE_MS - 1),
        });

        expect(findUnclaimed([retry], NOW)).toEqual([]);
    });

    it("leaves claimed and fake runs alone", () => {
        const runs = [
            runFixture({
                startedAt: isoBefore(TEN_MINUTES_MS),
                runnerId: "runnerA",
            }),
            runFixture({
                startedAt: isoBefore(TEN_MINUTES_MS),
                executor: "fake",
            }),
            runFixture({
                startedAt: isoBefore(TEN_MINUTES_MS),
                deadlineAt: isoAfter(1),
                status: "queued",
            }),
        ];
        expect(findUnclaimed(runs, NOW)).toEqual([]);
    });
});

describe("findLost", () => {
    const claimed = (
        overrides: Parameters<typeof runFixture>[0] = {}
    ): ReturnType<typeof runFixture> =>
        runFixture({
            runnerId: "runnerA",
            claimedAt: isoBefore(TEN_MINUTES_MS),
            updatedAt: isoBefore(TEN_MINUTES_MS),
            ...overrides,
        });

    it("ends a claimed local run silent for more than three minutes, not at three", () => {
        const silent = claimed({
            id: "silent",
            lastHeartbeatAt: isoBefore(RUN_HEARTBEAT_LOST_MS + 1),
        });
        const edge = claimed({
            id: "edge",
            lastHeartbeatAt: isoBefore(RUN_HEARTBEAT_LOST_MS),
        });

        expect(findLost([silent, edge], NOW).map((run) => run.id)).toEqual([
            "silent",
        ]);
    });

    it("keeps a run whose runner sent a heartbeat recently", () => {
        expect(
            findLost([claimed({ lastHeartbeatAt: isoBefore(RECENT_MS) })], NOW)
        ).toEqual([]);
    });

    it("leaves unclaimed, fake, cloud, finished and queued runs alone", () => {
        const silent = isoBefore(TEN_MINUTES_MS);
        const runs = [
            claimed({ id: "unclaimed", runnerId: null, claimedAt: null }),
            claimed({ id: "fake", executor: "fake", lastHeartbeatAt: silent }),
            claimed({
                id: "cloud",
                executor: "cloud",
                lastHeartbeatAt: silent,
            }),
            claimed({
                id: "finished",
                active: false,
                status: "finished",
                lastHeartbeatAt: silent,
            }),
            claimed({
                id: "queued",
                status: "queued",
                lastHeartbeatAt: silent,
            }),
        ];

        expect(findLost(runs, NOW)).toEqual([]);
    });

    it("waits for the first heartbeat, however long the runner takes to prepare", () => {
        const preparing = claimed({ id: "preparing", lastHeartbeatAt: null });

        expect(findLost([preparing], NOW)).toEqual([]);
    });
});

describe("findUnclaimed waiting for a slot", () => {
    it("spares a run the caller says waits for a slot", () => {
        const late = runFixture({ startedAt: isoBefore(TEN_MINUTES_MS) });
        expect(findUnclaimed([late], NOW, () => true)).toEqual([]);
    });
});

describe("runnersAllBusy", () => {
    const full = { currentRunIds: ["x"], slots: 1 };

    it("is true when every available runner that knows the kind is full", () => {
        expect(
            runnersAllBusy(
                [runnerFixture(full), runnerFixture(full)],
                "card",
                NOW
            )
        ).toBe(true);
    });

    it("is false with a free slot, no runner, or only runners that cannot serve", () => {
        expect(
            runnersAllBusy([runnerFixture(full), runnerFixture()], "card", NOW)
        ).toBe(false);
        expect(runnersAllBusy([], "card", NOW)).toBe(false);
        expect(
            runnersAllBusy(
                [
                    runnerFixture({
                        ...full,
                        lastSeenAt: isoBefore(RUNNER_ONLINE_WINDOW_MS + 1),
                    }),
                    runnerFixture({ ...full, kinds: ["discovery"] }),
                ],
                "card",
                NOW
            )
        ).toBe(false);
    });
});

describe("runnersKeepQueueWaiting", () => {
    const full = { currentRunIds: ["x"], slots: 1 };
    const freed = (ago: number) =>
        runnerFixture({ slotFreedAt: isoBefore(ago) });

    it("counts a slot that opened less than the claim grace ago as still waiting", () => {
        expect(
            runnersKeepQueueWaiting(
                [runnerFixture(full), freed(RUNNER_CLAIM_GRACE_MS - 1)],
                "card",
                NOW
            )
        ).toBe(true);
    });

    it("stops waiting once a slot has been free for the whole grace", () => {
        expect(
            runnersKeepQueueWaiting(
                [runnerFixture(full), freed(RUNNER_CLAIM_GRACE_MS)],
                "card",
                NOW
            )
        ).toBe(false);
        expect(runnersKeepQueueWaiting([runnerFixture()], "card", NOW)).toBe(
            false
        );
    });

    it("does not wait for a runner that freed its slot and went offline", () => {
        expect(
            runnersKeepQueueWaiting(
                [
                    runnerFixture({
                        slotFreedAt: isoBefore(RECENT_MS),
                        lastSeenAt: isoBefore(RUNNER_ONLINE_WINDOW_MS + 1),
                    }),
                ],
                "card",
                NOW
            )
        ).toBe(false);
    });
});

describe("claimDeadline", () => {
    it("moves the deadline by the time the run waited, keeping the stage time", () => {
        const startedAt = isoBefore(TEN_MINUTES_MS);
        const deadlineAt = isoAfter(TEN_MINUTES_MS);
        const moved = claimDeadline(
            { startedAt, notBefore: null, deadlineAt },
            NOW
        );
        expect(moved?.getTime()).toBe(Date.parse(deadlineAt) + TEN_MINUTES_MS);
    });
});

describe("findUnclaimed and a run of a cycle", () => {
    it("lets it wait for its runner with no time limit", () => {
        const run = runFixture({
            kind: "cycle",
            startedAt: isoBefore(RUNNER_CLAIM_GRACE_MS * 2),
        });

        expect(findUnclaimed([run], NOW)).toEqual([]);
    });
});
