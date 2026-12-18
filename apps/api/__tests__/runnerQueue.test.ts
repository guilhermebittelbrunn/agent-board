import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {},
}));
vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {},
}));

const { runnerQueueStatusOf } = await import(
    "@/(shared)/lib/runner/runner-queue"
);

import { isoAfter, NOW, SECOND_MS } from "./runnerFixtures";

describe("runnerQueueStatusOf", () => {
    it("is waiting when nothing delays the run", () => {
        expect(
            runnerQueueStatusOf(
                { status: "running", notBefore: null },
                false,
                NOW
            )
        ).toEqual({ status: "waiting", resumesAt: null });
    });

    it("is a retry while its time is ahead", () => {
        const notBefore = isoAfter(SECOND_MS);
        expect(
            runnerQueueStatusOf({ status: "running", notBefore }, false, NOW)
        ).toEqual({ status: "retry", resumesAt: notBefore });
    });

    it("is a usage hold when a runner of the person is held", () => {
        const notBefore = isoAfter(SECOND_MS);
        expect(
            runnerQueueStatusOf({ status: "running", notBefore }, true, NOW)
                .status
        ).toBe("usage_hold");
    });

    it("is waiting again once the retry time passed", () => {
        const notBefore = new Date(NOW.getTime() - SECOND_MS).toISOString();
        expect(
            runnerQueueStatusOf({ status: "running", notBefore }, true, NOW)
                .status
        ).toBe("waiting");
    });

    it("is held by the column limit while queued", () => {
        expect(
            runnerQueueStatusOf(
                { status: "queued", notBefore: null },
                false,
                NOW
            )
        ).toEqual({ status: "held_by_wip", resumesAt: null });
    });
});
