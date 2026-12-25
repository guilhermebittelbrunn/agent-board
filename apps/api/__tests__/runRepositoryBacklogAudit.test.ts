import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewRun } from "@/(shared)/mappers/run.mapper";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { newRunDocument } = await import("@/(shared)/mappers/run.mapper");

const BOARD_ID = "b1";
const PR_NUMBER = 57;
const ONE_MINUTE_MS = 60_000;
const BRANCH_PATTERN = /^specs\/backlog-audit-2026-12-07-[A-Za-z0-9]{1,8}$/;
const AT = new Date("2026-12-07T12:00:00.000Z");
const PERSON = { userId: "u1", login: "octo" };

const RUN: Omit<NewRun, "discoveryId" | "auditId" | "kind" | "branch"> = {
    boardId: BOARD_ID,
    cardId: "",
    slug: "",
    stageKey: "spec",
    command: "/spec",
    agent: null,
    model: "opus",
    effort: "high",
    maxTurns: 80,
    trigger: "backlog_audit",
    triggeredBy: PERSON,
    cycleId: null,
    requestedExecutor: "local",
    modelOverride: null,
    verify: null,
};

const enqueue = () =>
    runRepository.enqueueBacklogAudit({
        audit: { boardId: BOARD_ID, requestedBy: PERSON },
        run: RUN,
        now: AT,
    });

beforeEach(() => {
    fake.reset();
    fake.seed(`board/${BOARD_ID}`, { name: "board" });
});

describe("enqueueBacklogAudit", () => {
    it("creates the audit and its run on a branch of their own", async () => {
        const result = await enqueue();

        expect(result.ok).toBe(true);
        if (!result.ok) {
            return;
        }
        expect(result.audit.branch).toMatch(BRANCH_PATTERN);
        expect(
            fake.documents.get(`backlogAudit/${result.audit.id}`)
        ).toMatchObject({
            status: "queued",
            runId: result.runId,
            activeRunId: result.runId,
            branch: result.audit.branch,
        });
        expect(fake.documents.get(`run/${result.runId}`)).toMatchObject({
            kind: "audit",
            auditId: result.audit.id,
            discoveryId: null,
            cardId: "",
            branch: result.audit.branch,
            trigger: "backlog_audit",
            active: true,
        });
    });

    it.each(["queued", "running", "pr_open"])(
        "refuses a second audit while one is %s, writing nothing",
        async (status) => {
            fake.seed("backlogAudit/a0", {
                boardId: BOARD_ID,
                status,
                deletedAt: null,
            });

            const result = await enqueue();

            expect(result).toEqual({
                ok: false,
                code: "BACKLOG_AUDIT_ALREADY_ACTIVE",
                status: 409,
            });
            expect(fake.writes).toEqual([]);
        }
    );

    it("lets a new audit start after the others finished or failed, or on another board", async () => {
        fake.seed("backlogAudit/a0", {
            boardId: BOARD_ID,
            status: "finished",
            deletedAt: null,
        });
        fake.seed("backlogAudit/a1", {
            boardId: BOARD_ID,
            status: "failed",
            deletedAt: null,
        });
        fake.seed("backlogAudit/a2", {
            boardId: "b2",
            status: "running",
            deletedAt: null,
        });

        expect((await enqueue()).ok).toBe(true);
    });
});

describe("promote and finishBacklogAudit", () => {
    const seedLive = () => {
        fake.seed(
            "run/r1",
            newRunDocument(
                {
                    ...RUN,
                    kind: "audit",
                    discoveryId: null,
                    auditId: "a1",
                    branch: "specs/backlog-audit-2026-12-07-a1",
                },
                AT
            )
        );
        fake.seed("backlogAudit/a1", {
            boardId: BOARD_ID,
            status: "queued",
            activeRunId: "r1",
            deletedAt: null,
        });
    };
    const close = (outcome: "success" | "failed") => ({
        status: "finished" as const,
        outcome,
        endReason: "agent" as const,
        stoppedBy: null,
    });

    it("marks the audit running when its run starts, without touching a card", async () => {
        seedLive();

        await runRepository.promote({
            boardId: BOARD_ID,
            pick: (runs) => runs,
            executorFor: () => "local",
            deadlineFor: (startedAt) =>
                new Date(startedAt.getTime() + ONE_MINUTE_MS),
            now: AT,
        });

        expect(fake.documents.get("backlogAudit/a1")).toMatchObject({
            status: "running",
        });
        expect(
            fake.writes.filter((write) => write.path.startsWith("card/"))
        ).toEqual([]);
    });

    it("closes the run and stores the pull request on the audit", async () => {
        seedLive();
        const pullRequest = {
            number: PR_NUMBER,
            url: "https://github.com/o/r/pull/57",
            state: "open" as const,
            openedByBoard: true,
        };

        const result = await runRepository.finishBacklogAudit({
            runId: "r1",
            close: close("success"),
            summary: "## Relatório",
            result: { status: "pr_open", pullRequest, pullRequestError: null },
            now: AT,
        });

        expect(result).toEqual({ ignored: false, auditId: "a1" });
        expect(fake.documents.get("backlogAudit/a1")).toMatchObject({
            status: "pr_open",
            endReason: "agent",
            summary: "## Relatório",
            pullRequest,
            activeRunId: null,
        });
        expect(fake.documents.get("run/r1")).toMatchObject({ active: false });
    });

    it("ignores a run that already closed", async () => {
        seedLive();
        const finish = () =>
            runRepository.finishBacklogAudit({
                runId: "r1",
                close: close("failed"),
                summary: null,
                result: {
                    status: "failed",
                    pullRequest: null,
                    pullRequestError: null,
                },
                now: AT,
            });
        await finish();
        fake.writes.length = 0;

        expect(await finish()).toEqual({ ignored: true });
        expect(fake.writes).toEqual([]);
    });
});
