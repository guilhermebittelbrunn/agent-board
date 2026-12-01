import {
    RUNNER_CLAIM_GRACE_MS,
    RUNNER_ONLINE_WINDOW_MS,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    findUnclaimed,
    isRunnerOnline,
    pickClaimable,
} from "@/(shared)/lib/runner/runner-claim";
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

describe("pickClaimable", () => {
    const runner = runnerFixture();

    it("ignores runs of another person, of the fake executor, already claimed or past the deadline", () => {
        const runs = [
            runFixture({
                id: "other",
                triggeredBy: { userId: "u2", login: "x" },
            }),
            runFixture({ id: "fake", executor: "fake" }),
            runFixture({ id: "claimed", runnerId: "runnerB" }),
            runFixture({ id: "late", deadlineAt: isoBefore(1) }),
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
