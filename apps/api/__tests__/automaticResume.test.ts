import {
    RUN_CONTINUE_WINDOW_MS,
    RUN_RESUME_RUNNER_WAIT_MS,
    RUNNER_CLAIM_GRACE_MS,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { automaticResume } from "@/(shared)/lib/orchestrator/automatic-resume";
import {
    findUnclaimed,
    pickClaimable,
} from "@/(shared)/lib/runner/runner-claim";
import { runFixture, runnerFixture } from "./runnerFixtures";

const NOW = new Date("2026-12-01T12:00:00.000Z");
const RELEASE = RUN_RESUME_RUNNER_WAIT_MS;
const UNCLAIMED = RELEASE + RUNNER_CLAIM_GRACE_MS;
const at = (offset: number) => new Date(NOW.getTime() + offset);

const cut = runFixture({
    id: "cut",
    runnerId: "runnerA",
    runnerName: "laptop",
    sessionId: "sess-1",
    worktreeId: "cut",
});

const resume = (overrides: Parameters<typeof automaticResume>[0] = cut) =>
    automaticResume(overrides, {
        endReason: "timeout",
        startsAt: NOW,
        keptAt: NOW,
    });

describe("automaticResume", () => {
    it("links the session and counts a resume by deadline only", () => {
        expect(resume()).toMatchObject({
            ok: true,
            timeoutResumes: 1,
            continuation: { number: 0, reason: "timeout", worktreeId: "cut" },
        });
        expect(
            automaticResume(cut, {
                endReason: "usage_limited",
                startsAt: NOW,
                keptAt: NOW,
            })
        ).toMatchObject({ ok: true, timeoutResumes: 0 });
    });

    it("resumes once per deadline and only inside the kept window", () => {
        expect(resume({ ...cut, timeoutResumes: 1 })).toEqual({
            ok: false,
            reason: "timeout_ceiling",
        });
        expect(
            automaticResume(cut, {
                endReason: "usage_limited",
                startsAt: at(RUN_CONTINUE_WINDOW_MS),
                keptAt: NOW,
            })
        ).toEqual({ ok: false, reason: "window_expired" });
    });
});

describe("waiting for the runner that kept the session", () => {
    const linked = resume();
    const run = runFixture({
        id: "next",
        continuation: linked.ok ? linked.continuation : null,
        startedAt: NOW.toISOString(),
        notBefore: null,
    });
    const other = runnerFixture({ id: "runnerB" });

    it("keeps it for that runner during 15 minutes, then opens it", () => {
        expect(pickClaimable([run], other, at(RELEASE - 1))).toBeNull();
        expect(pickClaimable([run], other, at(RELEASE))?.id).toBe("next");
    });

    it("ends it as unclaimed only after the release", () => {
        expect(findUnclaimed([run], at(UNCLAIMED - 1))).toEqual([]);
        expect(findUnclaimed([run], at(UNCLAIMED))).toHaveLength(1);
    });
});
