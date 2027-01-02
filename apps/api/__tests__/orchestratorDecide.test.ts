import {
    type CardDiscard,
    LAST_RUN_SUMMARY_MAX,
    parseBoardConfig,
    type RunEndReason,
    type StageConfig,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    deadlineFor,
    decideTrigger,
    findExpired,
    lastRunOf,
    newRunFor,
    nextRequestedExecutor,
    pickPromotions,
    planCompletion,
    planContinue,
    planTrigger,
    promotedPhase,
    startOf,
    toStageDispatch,
} from "@/(shared)/lib/orchestrator/decide";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const config = parsed.data;
const NOW = new Date("2026-11-26T10:00:00.000Z");
const OCTO = { userId: "p-owner", login: "octo" };

const card = (overrides: Partial<CardRecord> = {}): CardRecord => ({
    id: "b1__search-cards",
    boardId: "b1",
    slug: "search-cards",
    title: "Busca",
    spec: {
        path: "specs/features/search-cards.md",
        sha: "x",
        status: "approved",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    ready: true,
    orphan: false,
    lane: "tasks",
    origin: "repository",
    request: null,
    specApproval: null,
    blockers: [],
    stageKey: null,
    state: "idle",
    pendingAsk: null,
    reworkLoops: 0,
    retries: 0,
    order: 0,
    branch: "feat/search-cards",
    activeRunId: null,
    lastRun: null,
    pullRequest: null,
    pullRequestError: null,
    pullRequestSyncedAt: null,
    pullRequestCheckedAt: null,
    doneBySync: false,
    discard: null,
    cycleId: null,
    movedAt: null,
    movedByUserId: null,
    syncedAt: NOW.toISOString(),
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    deletedAt: null,
    ...overrides,
});

const run = (overrides: Partial<RunRecord> = {}): RunRecord => ({
    id: "r1",
    kind: "card",
    discoveryId: null,
    auditId: null,
    setupId: null,
    boardId: "b1",
    cardId: "b1__search-cards",
    slug: "search-cards",
    stageKey: "analyze",
    command: "/analyze",
    agent: "planejador-tarefa",
    model: "opus",
    effort: "high",
    maxTurns: 200,
    branch: "feat/search-cards",
    trigger: "drag",
    triggeredBy: OCTO,
    cycleId: null,
    requestedExecutor: "auto",
    modelOverride: null,
    verify: null,
    verifyGate: null,
    verification: null,
    executor: null,
    status: "queued",
    active: true,
    outcome: null,
    endReason: null,
    stoppedBy: null,
    cliError: null,
    queuedAt: "2026-11-26T09:00:00.000Z",
    startedAt: null,
    deadlineAt: null,
    finishedAt: null,
    sessionUrl: null,
    turns: null,
    permissionDenials: 0,
    lastHeartbeatAt: null,
    lastAction: null,
    runnerId: null,
    runnerName: null,
    claimedAt: null,
    runnerFinishedAt: null,
    acceptsMessages: false,
    pendingMessages: [],
    sandboxed: null,
    sessionId: null,
    worktreeId: null,
    continuation: null,
    timeoutResumes: 0,
    previousRunId: null,
    resumeFailure: null,
    notBefore: null,
    queueRank: null,
    createdAt: "2026-11-26T09:00:00.000Z",
    updatedAt: "2026-11-26T09:00:00.000Z",
    deletedAt: null,
    ...overrides,
});

describe("decideTrigger", () => {
    it("drags a ready card from Tasks into a stage, starting a new journey", () => {
        expect(
            decideTrigger(card({ reworkLoops: 2 }), "analyze", config)
        ).toMatchObject({
            ok: true,
            trigger: "drag",
            branch: "feat/search-cards",
            resetReworkLoops: true,
        });
    });

    it("refuses a stage outside board.yml and a card that is not ready", () => {
        expect(decideTrigger(card(), "deploy", config)).toEqual({
            ok: false,
            code: "CARD_STAGE_NOT_FOUND",
            status: 422,
        });
        expect(
            decideTrigger(card({ ready: false }), "analyze", config)
        ).toEqual({
            ok: false,
            code: "CARD_NOT_READY",
            status: 409,
        });
    });

    it("derives the branch from board.yml and refuses a protected one", () => {
        expect(
            decideTrigger(card({ branch: null }), "analyze", config)
        ).toMatchObject({ ok: true, branch: "feat/search-cards" });
        const protectedPattern = {
            ...config,
            branchPattern: "{slug}",
            protectedBranches: ["main", "search-cards"],
        };
        expect(
            decideTrigger(card({ branch: null }), "analyze", protectedPattern)
        ).toEqual({ ok: false, code: "CARD_BRANCH_INVALID", status: 422 });
    });

    it("runs the same stage again without resetting the rework loops", () => {
        const failed = card({
            lane: "stage",
            stageKey: "develop",
            state: "failed",
            reworkLoops: 1,
            retries: 0,
        });
        expect(decideTrigger(failed, "develop", config)).toMatchObject({
            ok: true,
            trigger: "rerun",
            resetReworkLoops: false,
        });
        expect(decideTrigger(failed, "review", config)).toMatchObject({
            trigger: "drag",
            resetReworkLoops: false,
        });
    });

    it("approves a card waiting in the stage after a successful one", () => {
        const waiting = card({
            lane: "stage",
            stageKey: "develop",
            lastRun: {
                id: "r0",
                stageKey: "analyze",
                status: "finished",
                outcome: "success",
                endReason: "agent",
                stoppedByLogin: null,
                finishedAt: NOW.toISOString(),
            },
        });
        expect(decideTrigger(waiting, "develop", config)).toMatchObject({
            ok: true,
            trigger: "approve",
        });
    });
});

describe("planTrigger", () => {
    const input = { stageKey: "analyze", config, by: OCTO, now: NOW };

    const mark = { ...OCTO, githubId: "1", at: NOW.toISOString() };

    it.each([
        ["without a mark", card()],
        [
            "marked by someone else",
            card({ startOnRelease: { ...mark, userId: "p-other" } }),
        ],
        [
            "already in the stage",
            card({
                lane: "stage",
                stageKey: "analyze",
                startOnRelease: mark,
            }),
        ],
    ])("refuses a dependency start %s", (_label, current) => {
        expect(
            planTrigger(current, { ...input, trigger: "dependency" })
        ).toMatchObject({ ok: false, code: "CARD_NOT_READY" });
    });

    it.each(["dependency", "drag"] as const)(
        "consumes the mark on a %s start",
        (trigger) => {
            const plan = planTrigger(card({ startOnRelease: mark }), {
                ...input,
                trigger,
            });

            expect(plan).toMatchObject({
                ok: true,
                run: { trigger },
                card: { startOnRelease: null },
            });
        }
    );

    it("refuses a missing card and one with a live run", () => {
        expect(planTrigger(null, input)).toEqual({
            ok: false,
            code: "CARD_NOT_FOUND",
            status: 404,
        });
        expect(planTrigger(card({ activeRunId: "r1" }), input)).toEqual({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: 409,
        });
    });

    it("copies the stage into the run and queues the card in the column", () => {
        const plan = planTrigger(card({ reworkLoops: 2 }), input);

        expect(plan).toMatchObject({
            ok: true,
            run: {
                stageKey: "analyze",
                command: "/analyze",
                agent: "planejador-tarefa",
                model: "opus",
                effort: "high",
                maxTurns: 200,
                branch: "feat/search-cards",
                trigger: "drag",
                triggeredBy: OCTO,
            },
            card: {
                lane: "stage",
                stageKey: "analyze",
                state: "queued",
                reworkLoops: 0,
                retries: 0,
                movedByUserId: OCTO.userId,
                doneBySync: false,
            },
        });
    });

    it("closes the questions of an earlier run when a new run starts", () => {
        const waiting = card({
            lane: "stage",
            stageKey: "analyze",
            state: "waiting_input",
            pendingAsk: { eventId: "e-ask", stageKey: "analyze", count: 2 },
        });

        const plan = planTrigger(waiting, input);

        expect(plan.ok).toBe(true);
        if (plan.ok) {
            expect(plan.card.pendingAsk).toBeNull();
            expect(plan.card.state).toBe("queued");
        }
    });

    it("zeroes the retry counter when a person starts the stage", () => {
        const plan = planTrigger(
            card({ retries: 1, state: "failed", stageKey: "analyze" }),
            input
        );
        expect(plan).toMatchObject({ ok: true, card: { retries: 0 } });
    });

    it("refuses a person who skips the first stage", () => {
        expect(planTrigger(card(), { ...input, stageKey: "develop" })).toEqual({
            ok: false,
            code: "CARD_STAGE_OUT_OF_ORDER",
            status: 409,
        });
        expect(
            planTrigger(card(), {
                ...input,
                stageKey: "develop",
                trigger: "drag",
            })
        ).toMatchObject({ ok: false, code: "CARD_STAGE_OUT_OF_ORDER" });
    });

    it("lets a person skip stages when the board is free", () => {
        const free = { ...config, flow: { order: "free" as const } };
        expect(
            planTrigger(card(), { ...input, config: free, stageKey: "develop" })
        ).toMatchObject({ ok: true });
    });

    it("does not bind the starts the board makes itself", () => {
        for (const trigger of ["cycle", "answer"] as const) {
            expect(
                planTrigger(card(), { ...input, stageKey: "review", trigger })
            ).toMatchObject({ ok: true });
        }
        const plan = planTrigger(
            card({ lane: "stage", stageKey: "analyze", state: "failed" }),
            { ...input, stageKey: "review", trigger: "pr_comment" }
        );
        expect(plan).not.toMatchObject({ code: "CARD_STAGE_OUT_OF_ORDER" });
    });

    it("keeps the kind the caller forces, as an answer does", () => {
        const waiting = card({
            lane: "stage",
            stageKey: "analyze",
            state: "waiting_input",
        });
        expect(
            planTrigger(waiting, { ...input, trigger: "answer" })
        ).toMatchObject({ ok: true, run: { trigger: "answer" } });
    });
});

describe("planCompletion", () => {
    const complete = (
        outcome: Parameters<typeof planCompletion>[0]["outcome"],
        stageKey: string,
        overrides: {
            reworkLoops?: number;
            retries?: number;
            endReason?: RunEndReason;
            approvalGate?: boolean;
        } = {}
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: overrides.reworkLoops ?? 0,
                retries: overrides.retries ?? 0,
                pullRequest: null,
            },
            run: { stageKey },
            outcome,
            endReason: overrides.endReason ?? "agent",
            config,
            now: NOW,
            stageSettings: overrides.approvalGate
                ? { [stageKey]: { wipLimit: null, approvalGate: true } }
                : {},
        });

    it("queues the next stage on success", () => {
        const plan = complete("success", "analyze");

        expect(plan.card).toEqual({
            lane: "stage",
            stageKey: "develop",
            state: "queued",
            reworkLoops: 0,
            retries: 0,
        });
        expect(plan.next).toMatchObject({
            stage: { key: "develop" },
            trigger: "transition",
        });
    });

    it("stops in the next stage when the board asks for approval", () => {
        expect(complete("success", "analyze", { approvalGate: true })).toEqual({
            card: {
                lane: "stage",
                stageKey: "develop",
                state: "idle",
                reworkLoops: 0,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
    });

    it("queues the pull request stage after the test stage", () => {
        const plan = complete("success", "test");

        expect(plan.card).toEqual({
            lane: "stage",
            stageKey: "pr",
            state: "queued",
            reworkLoops: 0,
            retries: 0,
        });
        expect(plan.next).toMatchObject({
            stage: { key: "pr" },
            trigger: "transition",
        });
    });

    it("keeps the card on the pull request stage after its command", () => {
        expect(complete("success", "pr")).toEqual({
            card: {
                lane: "stage",
                stageKey: "pr",
                state: "idle",
                reworkLoops: 0,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
    });

    it("takes the card to Done after the last stage of a board without a pull request stage", () => {
        const withoutPr = parseBoardConfig({
            ...SAMPLE_BOARD_CONFIGS.valid,
            stages: SAMPLE_BOARD_CONFIGS.valid.stages.slice(0, -1),
        });
        if (!withoutPr.success) {
            throw new Error("fixture must be valid");
        }

        expect(
            planCompletion({
                card: {
                    state: "running",
                    reworkLoops: 0,
                    retries: 0,
                    pullRequest: null,
                },
                run: { stageKey: "test" },
                endReason: "agent",
                outcome: "success",
                config: withoutPr.data,
                stageSettings: {},
                now: NOW,
            })
        ).toEqual({
            card: {
                lane: "done",
                stageKey: null,
                state: "idle",
                reworkLoops: 0,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
    });

    it("sends the card back on rework and counts the loop", () => {
        const plan = complete("needs_rework", "review", { reworkLoops: 1 });

        expect(plan.card).toEqual({
            lane: "stage",
            stageKey: "develop",
            state: "queued",
            reworkLoops: 2,
            retries: 0,
        });
        expect(plan.next?.stage.key).toBe("develop");
    });

    it("stops waiting for a person once the rework loops run out", () => {
        expect(complete("needs_rework", "review", { reworkLoops: 2 })).toEqual({
            card: {
                lane: "stage",
                stageKey: "review",
                state: "waiting_input",
                reworkLoops: 2,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
    });

    it("waits for answers on needs_input and stays failed on failure", () => {
        expect(complete("needs_input", "analyze")).toEqual({
            card: {
                lane: "stage",
                stageKey: "analyze",
                state: "waiting_input",
                reworkLoops: 0,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
        expect(
            complete("failed", "develop", { endReason: "turn_limit" }).card
        ).toMatchObject({
            stageKey: "develop",
            state: "failed",
        });
    });

    it("runs the same stage again after a failure the agent reported", () => {
        const plan = complete("failed", "develop", { reworkLoops: 1 });

        expect(plan.card).toEqual({
            lane: "stage",
            stageKey: "develop",
            state: "queued",
            reworkLoops: 1,
            retries: 1,
        });
        expect(plan.next).toMatchObject({
            stage: { key: "develop" },
            trigger: "retry",
        });
        expect(plan.cycleItem).toBeNull();
    });

    it.each(["dispatch_failed", "timeout", "no_runner"] as const)(
        "repeats after %s too",
        (endReason) => {
            const plan = complete("failed", "develop", { endReason });
            expect(plan.next?.trigger).toBe("retry");
        }
    );

    it.each(["turn_limit", "no_credential", "runner_outdated"] as const)(
        "stays failed, with no new run, on %s",
        (endReason) => {
            const plan = complete("failed", "develop", { endReason });

            expect(plan.card).toMatchObject({ state: "failed", retries: 0 });
            expect(plan.next).toBeNull();
        }
    );

    it("stays failed once the retries are used up", () => {
        const plan = complete("failed", "develop", { retries: 2 });

        expect(plan.card).toMatchObject({ state: "failed", retries: 2 });
        expect(plan.next).toBeNull();
    });

    it("zeroes the counter when the stage succeeds", () => {
        expect(
            complete("success", "develop", { retries: 1 }).card.retries
        ).toBe(0);
    });

    it("fails a run whose stage left board.yml instead of throwing", () => {
        expect(complete("success", "deploy")).toEqual({
            card: {
                lane: "stage",
                stageKey: "deploy",
                state: "failed",
                reworkLoops: 0,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
    });
});

describe("cycles in the trigger and the completion", () => {
    const triggerInput = { stageKey: "analyze", config, by: OCTO, now: NOW };
    const cycleOf = (
        status: "running" | "stopped",
        until: "testing" | "pull_request" = "pull_request"
    ) => ({
        status,
        options: {
            until,
            concurrency: 1 as const,
            onFailure: "skip" as const,
            requestedExecutor: "auto" as const,
        },
    });
    const completeIn = (
        outcome: Parameters<typeof planCompletion>[0]["outcome"],
        stageKey: string,
        cycle: ReturnType<typeof cycleOf> | null,
        {
            approvalGate = false,
            endReason = "agent",
        }: { approvalGate?: boolean; endReason?: RunEndReason } = {}
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey },
            endReason,
            outcome,
            config,
            now: NOW,
            stageSettings: approvalGate
                ? { [stageKey]: { wipLimit: null, approvalGate: true } }
                : {},
            cycle,
        });

    it("links the card and the run to the cycle that starts it", () => {
        const plan = planTrigger(card(), {
            ...triggerInput,
            trigger: "cycle",
            cycleId: "c1",
        });
        expect(plan).toMatchObject({
            ok: true,
            card: { cycleId: "c1" },
            run: { cycleId: "c1", trigger: "cycle" },
        });
    });

    it.each(["cycle_conflict", "cycle_gate"] as const)(
        "keeps the card in the cycle on a %s session",
        (trigger) => {
            const plan = planTrigger(card({ cycleId: "c1" }), {
                ...triggerInput,
                trigger,
                cycleId: "c1",
            });
            expect(plan).toMatchObject({
                ok: true,
                card: { cycleId: "c1" },
                run: { cycleId: "c1", trigger },
            });
        }
    );

    it("takes the card out of the cycle on a person's start", () => {
        const plan = planTrigger(card({ cycleId: "c1" }), triggerInput);
        expect(plan).toMatchObject({
            ok: true,
            card: { cycleId: null },
            run: { cycleId: null },
        });
    });

    it("skips the approval gate inside a running cycle and keeps the item", () => {
        const plan = completeIn("success", "analyze", cycleOf("running"), {
            approvalGate: true,
        });
        expect(plan.card).toMatchObject({
            stageKey: "develop",
            state: "queued",
        });
        expect(plan.next?.stage.key).toBe("develop");
        expect(plan.cycleItem).toBeNull();
    });

    it("stops on Testing with until testing and closes the item as done", () => {
        const plan = completeIn(
            "success",
            "test",
            cycleOf("running", "testing")
        );
        expect(plan.card).toMatchObject({ stageKey: "test", state: "idle" });
        expect(plan.next).toBeNull();
        expect(plan.cycleItem).toBe("done");
    });

    it("carries a task of a cycle with its own branch into the pull request stage", () => {
        const plan = completeIn("success", "test", {
            ...cycleOf("running", "testing"),
            branch: {
                name: "cycle/2027-01-02-abcdef",
                phase: "active",
                activeRunId: null,
                request: null,
                gateFailures: 0,
                conflictRuns: 0,
                pullRequest: null,
                error: null,
                isolatedRevert: null,
                revert: null,
                log: [],
            },
        } as Parameters<typeof completeIn>[2]);
        expect(plan.next?.stage.key).toBe("pr");
        expect(plan.cycleItem).toBeNull();
    });

    it("closes the item as done when the card waits on the pull request stage", () => {
        const plan = completeIn("success", "pr", cycleOf("running"));
        expect(plan.card).toMatchObject({ stageKey: "pr", state: "idle" });
        expect(plan.cycleItem).toBe("done");
    });

    it("sends the item to integration when the pull request stage succeeds", () => {
        const plan = completeIn("success", "pr", {
            ...cycleOf("running"),
            branch: { name: "cycle/x", phase: "active" },
        } as Parameters<typeof completeIn>[2]);
        expect(plan.cycleItem).toBe("integrating");
    });

    it("reports failed and waiting_input as the item's result", () => {
        expect(
            completeIn("failed", "develop", cycleOf("running"), {
                endReason: "turn_limit",
            }).cycleItem
        ).toBe("failed");
        expect(
            completeIn("needs_input", "develop", cycleOf("running")).cycleItem
        ).toBe("waiting_input");
    });

    it("starts nothing after a stage of a stopped cycle", () => {
        const plan = completeIn("success", "develop", cycleOf("stopped"));
        expect(plan.card).toMatchObject({ stageKey: "develop", state: "idle" });
        expect(plan.next).toBeNull();
        expect(plan.cycleItem).toBe("stopped");
    });

    it("leaves the result alone outside a cycle", () => {
        expect(completeIn("success", "develop", null).cycleItem).toBeNull();
    });
});

describe("the spec stage of a draft", () => {
    const draft = (overrides: Partial<CardRecord> = {}) =>
        card({
            slug: "slack-alerts",
            lane: "drafts",
            stageKey: "spec",
            origin: "board",
            ready: false,
            branch: "feat/slack-alerts",
            ...overrides,
        });

    it("runs the spec stage on a draft without asking for readiness", () => {
        expect(decideTrigger(draft(), "spec", config)).toMatchObject({
            ok: true,
            stage: {
                key: "spec",
                command: "/spec",
                agent: "estrategista-produto",
            },
            branch: "feat/slack-alerts",
            resetReworkLoops: false,
        });
    });

    it("refuses the spec stage outside Drafts and a normal stage on a draft", () => {
        expect(decideTrigger(card(), "spec", config)).toEqual({
            ok: false,
            code: "CARD_STAGE_NOT_FOUND",
            status: 422,
        });
        expect(decideTrigger(draft(), "analyze", config)).toEqual({
            ok: false,
            code: "CARD_DRAFT_NOT_APPROVED",
            status: 409,
        });
    });

    it("keeps the draft in Drafts while the spec stage is queued", () => {
        const plan = planTrigger(draft(), {
            stageKey: "spec",
            config,
            by: OCTO,
            now: NOW,
        });

        expect(plan).toMatchObject({
            ok: true,
            run: { stageKey: "spec", command: "/spec", model: "opus" },
            card: { lane: "drafts", stageKey: "spec", state: "queued" },
        });
    });

    const specRun: NonNullable<CardRecord["lastRun"]> = {
        id: "r1",
        stageKey: "spec",
        status: "finished",
        outcome: "success",
        endReason: "agent",
        stoppedByLogin: null,
        finishedAt: NOW.toISOString(),
    };
    const finishedDraft = (overrides: Partial<CardRecord> = {}) =>
        draft({ lastRun: specRun, ...overrides });

    const startSpec = (
        target: CardRecord,
        input: Partial<Parameters<typeof planTrigger>[1]> = {}
    ) =>
        planTrigger(target, {
            stageKey: "spec",
            config,
            by: OCTO,
            now: NOW,
            ...input,
        });

    it("runs a finished draft again only with a request", () => {
        for (const feedback of [undefined, null, ""]) {
            expect(startSpec(finishedDraft(), { feedback })).toEqual({
                ok: false,
                code: "CARD_DRAFT_FEEDBACK_REQUIRED",
                status: 422,
            });
        }
        expect(
            startSpec(finishedDraft(), { feedback: "drop item 3" })
        ).toMatchObject({ ok: true, run: { trigger: "rerun" } });
        expect(
            startSpec(finishedDraft(), { feedback: null, withPictures: true })
        ).toMatchObject({ ok: true, run: { trigger: "rerun" } });
    });

    it("runs an unfinished draft again without a request", () => {
        for (const overrides of [
            { state: "failed" },
            { state: "waiting_input" },
            { lastRun: { ...specRun, status: "stopped" } },
        ] as const) {
            expect(startSpec(finishedDraft(overrides))).toMatchObject({
                ok: true,
            });
        }
    });

    it("asks no request from the board's own starts, nor for a common stage", () => {
        expect(startSpec(draft(), { trigger: "drag" })).toMatchObject({
            ok: true,
        });
        expect(startSpec(finishedDraft(), { trigger: "answer" })).toMatchObject(
            { ok: true }
        );
        expect(
            planTrigger(card({ lane: "stage", stageKey: "analyze" }), {
                stageKey: "analyze",
                config,
                by: OCTO,
                now: NOW,
            })
        ).toMatchObject({ ok: true });
    });

    it("answers the active run before asking for a request", () => {
        expect(startSpec(finishedDraft({ activeRunId: "r1" }))).toMatchObject({
            code: "CARD_RUN_ACTIVE",
        });
    });

    it("never moves the draft on its own after a round", () => {
        const completeWith = (
            outcome: "success" | "needs_input" | "needs_rework" | "failed"
        ) =>
            planCompletion({
                card: {
                    state: "running",
                    reworkLoops: 0,
                    retries: 0,
                    pullRequest: null,
                },
                run: { stageKey: "spec" },
                endReason: "turn_limit",
                outcome,
                config,
                stageSettings: {},
                now: NOW,
            });

        expect(completeWith("success")).toEqual({
            card: {
                lane: "drafts",
                stageKey: "spec",
                state: "idle",
                reworkLoops: 0,
                retries: 0,
            },
            next: null,
            cycleItem: null,
        });
        expect(completeWith("needs_input").card.state).toBe("waiting_input");
        expect(completeWith("needs_rework").card.state).toBe("failed");
        expect(completeWith("failed").card).toMatchObject({
            lane: "drafts",
            state: "failed",
        });
    });
});

describe("planCompletion on the spec stage", () => {
    const completeSpec = (
        endReason: RunEndReason,
        retries = 0,
        outcome: "failed" | "success" = "failed"
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries,
                pullRequest: null,
            },
            run: { stageKey: "spec" },
            outcome,
            endReason,
            config,
            stageSettings: {},
            now: NOW,
        });

    it("runs the spec command again after a failure", () => {
        const plan = completeSpec("agent");

        expect(plan.card).toMatchObject({
            lane: "drafts",
            state: "queued",
            retries: 1,
        });
        expect(plan.next).toMatchObject({
            stage: { key: "spec" },
            trigger: "retry",
        });
    });

    it("fails the draft at the turn limit or once the retries are used up", () => {
        expect(completeSpec("turn_limit").next).toBeNull();
        expect(completeSpec("agent", 2)).toMatchObject({
            card: { state: "failed", retries: 2 },
            next: null,
        });
    });

    it("zeroes the counter on success", () => {
        expect(completeSpec("agent", 1, "success").card.retries).toBe(0);
    });
});

describe("planCompletion retries inside a cycle", () => {
    it("keeps a running cycle item going", () => {
        const plan = planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey: "develop" },
            outcome: "failed",
            endReason: "agent",
            config,
            stageSettings: {},
            now: NOW,
            cycle: {
                status: "running",
                options: { until: "pull_request" },
            } as never,
        });

        expect(plan.next?.trigger).toBe("retry");
        expect(plan.cycleItem).toBeNull();
    });
});

describe("planCompletion inside a paused cycle", () => {
    const complete = (stageKey: string, approvalGate = false) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey },
            outcome: "success",
            endReason: "agent",
            config,
            stageSettings: approvalGate
                ? { [stageKey]: { wipLimit: null, approvalGate: true } }
                : {},
            now: NOW,
            cycle: {
                status: "paused",
                options: { until: "pull_request" },
            } as never,
        });

    it("queues the next stage and skips the approval gate", () => {
        const plan = complete("analyze", true);

        expect(plan.next).not.toBeNull();
        expect(plan.cycleItem).toBeNull();
    });

    it("keeps the retry of a failed stage in the queue", () => {
        const plan = planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey: "develop" },
            outcome: "failed",
            endReason: "agent",
            config,
            stageSettings: {},
            now: NOW,
            cycle: {
                status: "paused",
                options: { until: "pull_request" },
            } as never,
        });

        expect(plan.next?.trigger).toBe("retry");
    });
});

describe("model choice of the runs", () => {
    const input = { stageKey: "analyze", config, by: OCTO, now: NOW };
    const stage = config.stages.find((item) => item.key === "analyze");

    it("keeps the stage's model and effort without a choice", () => {
        expect(planTrigger(card(), input)).toMatchObject({
            run: {
                model: stage?.model,
                effort: stage?.effort,
                modelOverride: null,
                verify: null,
            },
        });
    });

    it("stores the chosen model and effort as an override", () => {
        expect(
            planTrigger(card(), {
                ...input,
                modelChoice: { model: "haiku", effort: "max" },
            })
        ).toMatchObject({
            run: {
                model: "haiku",
                effort: "max",
                modelOverride: { model: "haiku", effort: "max" },
            },
        });
    });

    it("is not an override when the choice equals the stage", () => {
        expect(
            planTrigger(card(), {
                ...input,
                modelChoice: { model: stage?.model, effort: stage?.effort },
            })
        ).toMatchObject({ run: { modelOverride: null } });
    });
});

describe("requested executor of the runs", () => {
    it("stores the request on the run, automatic by default", () => {
        const input = { stageKey: "analyze", config, by: OCTO, now: NOW };

        expect(planTrigger(card(), input)).toMatchObject({
            run: { requestedExecutor: "auto" },
        });
        expect(
            planTrigger(card(), { ...input, requestedExecutor: "cloud" })
        ).toMatchObject({ run: { requestedExecutor: "cloud" } });
    });

    it.each([
        ["retry", "cloud"],
        ["usage_limit", "cloud"],
        ["transition", "auto"],
        ["pr_comment", "auto"],
    ] as const)(
        "outside a cycle a %s run asks for %s after a cloud run",
        (trigger, expected) => {
            expect(
                nextRequestedExecutor({
                    trigger,
                    stageKey: "analyze",
                    previous: "cloud",
                    cyclePlan: null,
                })
            ).toBe(expected);
        }
    );

    it("inside a cycle follows the plan of the stage, and automatic for a stage outside it", () => {
        const cyclePlan = [
            { stageKey: "analyze", executor: "cloud" as const, fallback: null },
        ];
        const next = (stageKey: string) =>
            nextRequestedExecutor({
                trigger: "transition",
                stageKey,
                previous: "local",
                cyclePlan,
            });

        expect(next("analyze")).toBe("cloud");
        expect(next("review")).toBe("auto");
    });
});

describe("lastRunOf", () => {
    it("keeps the stage report on the card, cut at the limit", () => {
        const close = {
            status: "finished" as const,
            outcome: "failed" as const,
            endReason: "agent" as const,
            stoppedBy: null,
        };
        const kept = lastRunOf(
            run(),
            close,
            NOW,
            "x".repeat(LAST_RUN_SUMMARY_MAX * 2)
        );

        expect(kept.summary?.length).toBe(LAST_RUN_SUMMARY_MAX);
        expect(lastRunOf(run(), close, NOW).summary).toBeNull();
    });

    it("keeps who triggered, who ran and the CLI error, never undefined", () => {
        const close = {
            status: "finished" as const,
            outcome: "failed" as const,
            endReason: "agent" as const,
            stoppedBy: null,
        };

        expect(
            lastRunOf(
                run({ executor: "local", triggeredBy: OCTO }),
                { ...close, cliError: "server_error" },
                NOW
            )
        ).toMatchObject({
            cliError: "server_error",
            executor: "local",
            triggeredBy: OCTO,
        });
        expect(
            lastRunOf({ id: "r1", stageKey: "analyze" }, close, NOW)
        ).toMatchObject({
            cliError: null,
            executor: null,
            triggeredBy: null,
        });
    });
});

describe("pickPromotions", () => {
    const runs = [
        run({
            id: "a",
            stageKey: "analyze",
            queuedAt: "2026-11-26T09:02:00.000Z",
        }),
        run({
            id: "b",
            stageKey: "analyze",
            queuedAt: "2026-11-26T09:01:00.000Z",
        }),
        run({
            id: "c",
            stageKey: "develop",
            queuedAt: "2026-11-26T09:03:00.000Z",
        }),
    ];

    it("holds the queued runs of the paused cycle and promotes the others", () => {
        const held = run({
            id: "held",
            stageKey: "analyze",
            cycleId: "c1",
            queuedAt: "2026-11-26T09:00:00.000Z",
        });

        expect(
            pickPromotions([held, ...runs], {}, { heldCycleId: "c1" }).map(
                (picked) => picked.id
            )
        ).toEqual(["b", "a", "c"]);
        expect(
            pickPromotions([held], {}, { heldCycleId: null }).map(
                (picked) => picked.id
            )
        ).toEqual(["held"]);
    });

    it("counts the running runs of the paused cycle against the stage limit", () => {
        const runningHeld = run({
            id: "going",
            stageKey: "analyze",
            cycleId: "c1",
            status: "running",
        });
        const other = run({ id: "other", stageKey: "analyze" });

        expect(
            pickPromotions(
                [runningHeld, other],
                { analyze: { wipLimit: 1, approvalGate: false } },
                { heldCycleId: "c1" }
            )
        ).toEqual([]);
    });

    it("promotes nothing while the board is paused, with a free slot or a due retry", () => {
        const now = new Date("2026-11-26T10:00:00.000Z");
        const due = run({ id: "due", notBefore: "2026-11-26T09:59:59.000Z" });

        expect(pickPromotions(runs, {}, { paused: true })).toEqual([]);
        expect(pickPromotions([due], {}, { now, paused: true })).toEqual([]);
        expect(
            pickPromotions([due], {}, { now, paused: false }).map(
                (picked) => picked.id
            )
        ).toEqual(["due"]);
    });

    it("holds a retry until its time, unless its executor waits for the time itself", () => {
        const now = new Date("2026-11-26T10:00:00.000Z");
        const retry = run({
            id: "retry",
            notBefore: "2026-11-26T10:00:30.000Z",
        });
        const due = run({ id: "due", notBefore: "2026-11-26T09:59:59.000Z" });

        expect(
            pickPromotions([retry, due], {}, { now }).map((picked) => picked.id)
        ).toEqual(["due"]);
        expect(
            pickPromotions([retry], {}, { now, startsEarly: () => true }).map(
                (picked) => picked.id
            )
        ).toEqual(["retry"]);
    });

    it("counts the stage timeout of an early retry from its time", () => {
        const now = new Date("2026-11-26T10:00:00.000Z");

        expect(
            startOf(run({ notBefore: "2026-11-26T10:00:30.000Z" }), now)
        ).toEqual(new Date("2026-11-26T10:00:30.000Z"));
        expect(startOf(run(), now)).toEqual(now);
    });

    it("starts every queued run without a limit, oldest first", () => {
        expect(pickPromotions(runs, {}).map((picked) => picked.id)).toEqual([
            "b",
            "a",
            "c",
        ]);
    });

    it("leaves the excess queued when the column is at its limit", () => {
        const settings = { analyze: { wipLimit: 1, approvalGate: false } };
        expect(
            pickPromotions(runs, settings).map((picked) => picked.id)
        ).toEqual(["b", "c"]);
        expect(
            pickPromotions(
                [...runs, run({ id: "x", status: "running" })],
                settings
            ).map((picked) => picked.id)
        ).toEqual(["c"]);
    });
});

describe("findExpired and deadlineFor", () => {
    it("expires only running runs past their deadline", () => {
        const deadline = deadlineFor(NOW, config);
        expect(deadline.toISOString()).toBe("2026-11-26T10:45:00.000Z");

        const running = run({
            id: "late",
            status: "running",
            deadlineAt: deadline.toISOString(),
        });
        expect(
            findExpired([running, run()], new Date(deadline.getTime() - 1))
        ).toEqual([]);
        expect(
            findExpired([running, run()], deadline).map((expired) => expired.id)
        ).toEqual(["late"]);
    });

    it("never expires a local run nobody claimed yet", () => {
        const unclaimed = run({
            id: "waiting",
            status: "running",
            executor: "local",
            runnerId: null,
            deadlineAt: NOW.toISOString(),
        });
        const claimed = { ...unclaimed, id: "claimed", runnerId: "runnerA" };
        expect(
            findExpired([unclaimed, claimed], NOW).map((item) => item.id)
        ).toEqual(["claimed"]);
    });
});

describe("toStageDispatch discovery id", () => {
    it("carries the discovery id of a discovery run", () => {
        const dispatch = toStageDispatch(
            run({ kind: "discovery", discoveryId: "d1", cardId: "" }),
            {
                config,
                repository: {
                    installationId: 1,
                    owner: "o",
                    name: "n",
                    fullName: "o/n",
                    defaultBranch: "main",
                    private: false,
                },
            }
        );

        expect(dispatch.discoveryId).toBe("d1");
    });
});

describe("toStageDispatch", () => {
    it("targets the work base of the run when it has one", () => {
        const dispatch = toStageDispatch({ ...run(), workBase: "cycle/x" }, {
            config,
            repository: { owner: "o", name: "n" },
        } as never);

        expect(dispatch.baseBranch).toBe("cycle/x");
    });

    it("sends only the expected fields", () => {
        expect(
            Object.keys(
                toStageDispatch(run(), {
                    config,
                    repository: {
                        installationId: 1,
                        owner: "agent-board-demo",
                        name: "sample-app",
                        fullName: "agent-board-demo/sample-app",
                        defaultBranch: "main",
                        private: false,
                    },
                })
            ).sort()
        ).toEqual(
            [
                "agent",
                "boardId",
                "branch",
                "cardId",
                "command",
                "effort",
                "maxTurns",
                "model",
                "repository",
                "runId",
                "slug",
                "stageKey",
                "triggeredBy",
                "cycleId",
                "kind",
                "discoveryId",
                "baseBranch",
            ].sort()
        );
    });
});

describe("pull request comment runs", () => {
    const openPullRequest = (
        extra: Partial<NonNullable<CardRecord["pullRequest"]>> = {}
    ): NonNullable<CardRecord["pullRequest"]> => ({
        number: 12,
        url: "https://github.com/agent-board-demo/sample-app/pull/12",
        title: "Busca",
        draft: true,
        state: "open",
        headRef: "feat/search-cards",
        baseRef: "main",
        headSha: "sha",
        commits: 3,
        openedAt: "2026-11-26T09:00:00.000Z",
        openedByBoard: true,
        dispatchAs: OCTO,
        closedAt: null,
        closedByLogin: null,
        nodeId: null,
        mergeability: "unknown",
        behindBy: null,
        checks: [],
        reviews: [],
        commentRunsAt: [],
        unhandledCommentAt: null,
        ...extra,
    });
    const finish = (
        pullRequest: CardRecord["pullRequest"],
        outcome: "success" | "failed" | "needs_input" = "success"
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest,
            },
            run: { stageKey: "pr" },
            endReason: "agent",
            outcome,
            config,
            stageSettings: {},
            now: NOW,
        });

    it("gives the attempt back when a checks run finds nothing to fix", () => {
        const plan = planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: openPullRequest({
                    checksAttempts: 1,
                    checksAttemptSha: "sha",
                }),
            },
            run: { stageKey: "pr", trigger: "pr_checks" },
            endReason: "agent",
            outcome: "needs_input",
            checksUnfixable: true,
            config,
            stageSettings: {},
            now: NOW,
        });

        expect(plan.card.state).toBe("waiting_input");
        expect(plan.card.pullRequest).toMatchObject({
            checksAttempts: 0,
            checksEscalatedSha: "sha",
        });
    });

    it("keeps the attempt spent when the head moved since the attempt began", () => {
        const plan = planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: openPullRequest({
                    headSha: "sha-new",
                    checksAttempts: 1,
                    checksAttemptSha: "sha-old",
                }),
            },
            run: { stageKey: "pr", trigger: "pr_checks" },
            endReason: "agent",
            outcome: "needs_input",
            checksUnfixable: true,
            config,
            stageSettings: {},
            now: NOW,
        });

        expect(plan.card.pullRequest).toBeUndefined();
    });

    it("leaves the pull request alone when the run pushed", () => {
        const plan = finish(
            openPullRequest({ checksAttempts: 1 }),
            "needs_input"
        );

        expect(plan.card.pullRequest).toBeUndefined();
    });

    it("runs /mediate when a comment waited for the run to end", () => {
        const plan = finish(
            openPullRequest({ unhandledCommentAt: "2026-11-26T09:59:00.000Z" })
        );

        expect(plan.next).toMatchObject({
            stage: { key: "pr" },
            trigger: "pr_comment",
            command: "/mediate",
        });
        expect(plan.card).toMatchObject({
            lane: "stage",
            stageKey: "pr",
            state: "queued",
            pullRequest: {
                unhandledCommentAt: null,
                commentRunsAt: [NOW.toISOString()],
            },
        });
    });

    it("leaves the comment waiting when the hourly limit is reached", () => {
        const plan = finish(
            openPullRequest({
                unhandledCommentAt: "2026-11-26T09:59:00.000Z",
                commentRunsAt: [
                    "2026-11-26T09:10:00.000Z",
                    "2026-11-26T09:20:00.000Z",
                    "2026-11-26T09:30:00.000Z",
                ],
            })
        );

        expect(plan.next).toBeNull();
        expect(plan.card.state).toBe("idle");
        expect(plan.card.pullRequest).toBeUndefined();
    });

    it("does nothing without a waiting comment or while a question is open", () => {
        expect(finish(openPullRequest()).next).toBeNull();
        expect(
            finish(
                openPullRequest({
                    unhandledCommentAt: "2026-11-26T09:59:00.000Z",
                }),
                "needs_input"
            ).next
        ).toBeNull();
    });

    it("refuses a comment run off the pull request stage", () => {
        const plan = planTrigger(
            card({ lane: "stage", stageKey: "test", state: "idle" }),
            {
                stageKey: "test",
                config,
                by: OCTO,
                now: NOW,
                trigger: "pr_comment",
            }
        );

        expect(plan).toMatchObject({
            ok: false,
            code: "CARD_NOT_IN_PULL_REQUEST_STAGE",
        });
    });

    it("queues the comment command, without agent, and counts the run", () => {
        const plan = planTrigger(
            card({
                lane: "stage",
                stageKey: "pr",
                state: "idle",
                branch: "feat/search-cards",
                pullRequest: openPullRequest(),
            }),
            {
                stageKey: "pr",
                config,
                by: OCTO,
                now: NOW,
                trigger: "pr_comment",
            }
        );

        expect(plan).toMatchObject({
            ok: true,
            run: {
                stageKey: "pr",
                command: "/mediate",
                agent: null,
                trigger: "pr_comment",
            },
        });
        if (!plan.ok) {
            throw new Error("expected a plan");
        }
        const stored = plan.card.pullRequest as { commentRunsAt: Date[] };
        expect(stored.commentRunsAt).toEqual([NOW]);
    });
});

describe("pull request conflict runs", () => {
    const prCard = (extra: Partial<CardRecord> = {}) =>
        card({
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            branch: "feat/search-cards",
            pullRequest: {
                number: 12,
                url: "https://github.com/agent-board-demo/sample-app/pull/12",
                title: "Busca",
                draft: false,
                state: "open",
                headRef: "feat/search-cards",
                baseRef: "main",
                headSha: "sha",
                commits: 3,
                openedAt: "2026-11-26T09:00:00.000Z",
                openedByBoard: true,
                dispatchAs: OCTO,
                closedAt: null,
                closedByLogin: null,
                nodeId: null,
                mergeability: "conflict",
                behindBy: null,
                checks: [],
                reviews: [],
                commentRunsAt: ["2026-11-26T09:50:00.000Z"],
                unhandledCommentAt: null,
            },
            ...extra,
        });
    const trigger = (record: CardRecord) =>
        planTrigger(record, {
            stageKey: "pr",
            config,
            by: OCTO,
            now: NOW,
            trigger: "pr_conflict",
        });

    it("queues the conflict command from the stage, without agent", () => {
        const plan = trigger(prCard());

        expect(plan).toMatchObject({
            ok: true,
            run: {
                stageKey: "pr",
                command: "/resolve-conflicts",
                agent: null,
                trigger: "pr_conflict",
            },
        });
    });

    it("does not count against the comment limit and marks the head it runs on", () => {
        const conflicting = prCard();
        const plan = trigger(conflicting);

        if (!plan.ok) {
            throw new Error("expected a plan");
        }
        const stored = plan.card.pullRequest as Record<string, unknown>;
        expect(stored.conflictAttemptSha).toBe(
            conflicting.pullRequest?.headSha
        );
        expect(stored.commentRunsAt).toEqual(
            conflicting.pullRequest?.commentRunsAt.map((at) => new Date(at))
        );
    });

    it("refuses without an open pull request", () => {
        const record = prCard();
        const plan = trigger({
            ...record,
            pullRequest: record.pullRequest && {
                ...record.pullRequest,
                state: "merged",
            },
        });

        expect(plan).toMatchObject({
            ok: false,
            code: "CARD_NOT_IN_PULL_REQUEST_STAGE",
        });
    });

    it("refuses a stage that declares no conflict command", () => {
        const withoutCommand = {
            ...config,
            stages: config.stages.map((stage) =>
                stage.key === "pr" ? { ...stage, onConflict: undefined } : stage
            ),
        };

        const plan = planTrigger(prCard(), {
            stageKey: "pr",
            config: withoutCommand,
            by: OCTO,
            now: NOW,
            trigger: "pr_conflict",
        });

        expect(plan).toMatchObject({
            ok: false,
            code: "CARD_NOT_IN_PULL_REQUEST_STAGE",
        });
    });
});

describe("pull request checks runs", () => {
    const prCard = (extra: Partial<CardRecord> = {}) =>
        card({
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            branch: "feat/search-cards",
            pullRequest: {
                number: 12,
                url: "https://github.com/agent-board-demo/sample-app/pull/12",
                title: "Busca",
                draft: false,
                state: "open",
                headRef: "feat/search-cards",
                baseRef: "main",
                headSha: "sha",
                commits: 3,
                openedAt: "2026-11-26T09:00:00.000Z",
                openedByBoard: true,
                dispatchAs: OCTO,
                closedAt: null,
                closedByLogin: null,
                nodeId: null,
                mergeability: "clean",
                behindBy: null,
                checks: [],
                reviews: [],
                commentRunsAt: [],
                unhandledCommentAt: null,
            },
            ...extra,
        });
    const trigger = (record: CardRecord, withConfig = config) =>
        planTrigger(record, {
            stageKey: "pr",
            config: withConfig,
            by: OCTO,
            now: NOW,
            trigger: "pr_checks",
        });

    it("queues the checks command from the stage and leaves the pull request as it is", () => {
        const record = prCard();
        const plan = trigger(record);

        expect(plan).toMatchObject({
            ok: true,
            run: {
                stageKey: "pr",
                command: "/fix-checks",
                trigger: "pr_checks",
            },
        });
        if (!plan.ok) {
            throw new Error("expected a plan");
        }
        expect(plan.card.pullRequest).toBeUndefined();
    });

    it("refuses a stage that declares no checks command", () => {
        const withoutCommand = {
            ...config,
            stages: config.stages.map((stage) =>
                stage.key === "pr"
                    ? { ...stage, onChecksFailed: undefined }
                    : stage
            ),
        };

        expect(trigger(prCard(), withoutCommand)).toMatchObject({
            ok: false,
            code: "CARD_NOT_IN_PULL_REQUEST_STAGE",
        });
    });

    it("refuses without an open pull request", () => {
        const record = prCard();

        expect(
            trigger({
                ...record,
                pullRequest: record.pullRequest && {
                    ...record.pullRequest,
                    state: "merged",
                },
            })
        ).toMatchObject({ ok: false, code: "CARD_NOT_IN_PULL_REQUEST_STAGE" });
    });
});

describe("retries that depend on the cycle and on the run's command", () => {
    const failedRun = (
        overrides: Partial<Parameters<typeof planCompletion>[0]> = {}
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey: "develop" },
            outcome: "failed",
            endReason: "agent",
            config,
            stageSettings: {},
            now: NOW,
            ...overrides,
        });

    it("leaves the card failed, and the item failed, when the cycle was stopped", () => {
        const plan = failedRun({
            cycle: {
                status: "stopped",
                options: {
                    until: "pull_request",
                    concurrency: 1,
                    onFailure: "skip",
                    requestedExecutor: "auto",
                },
            },
        });

        expect(plan.card).toMatchObject({
            stageKey: "develop",
            state: "failed",
            retries: 0,
        });
        expect(plan.next).toBeNull();
        expect(plan.cycleItem).toBe("failed");
    });

    it("repeats the command of a comment run that failed", () => {
        const plan = failedRun({
            run: { stageKey: "pr", command: "/mediate" },
        });

        expect(plan.next).toMatchObject({
            stage: { key: "pr" },
            trigger: "retry",
            command: "/mediate",
        });
    });

    it("does not override the command when the run used the stage's own", () => {
        const plan = failedRun();

        expect(plan.next?.trigger).toBe("retry");
        expect(plan.next).not.toHaveProperty("command");
    });

    it("starts the comment run with a fresh counter after the retries ran out", () => {
        const plan = failedRun({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 2,
                pullRequest: {
                    number: 12,
                    url: "https://github.com/agent-board-demo/sample-app/pull/12",
                    title: "Busca",
                    draft: true,
                    state: "open",
                    headRef: "feat/search-cards",
                    baseRef: "main",
                    headSha: "sha",
                    commits: 3,
                    openedAt: "2026-11-26T09:00:00.000Z",
                    openedByBoard: true,
                    dispatchAs: OCTO,
                    closedAt: null,
                    closedByLogin: null,
                    nodeId: null,
                    mergeability: "unknown",
                    behindBy: null,
                    checks: [],
                    reviews: [],
                    commentRunsAt: [],
                    unhandledCommentAt: "2026-11-26T09:59:00.000Z",
                },
            },
            run: { stageKey: "pr" },
        });

        expect(plan.next).toMatchObject({
            trigger: "pr_comment",
            command: "/mediate",
        });
        expect(plan.card).toMatchObject({ state: "queued", retries: 0 });
    });
});

describe("promotedPhase", () => {
    it("shows a cloud session and the fake executor as running, and waits on a local runner", () => {
        expect(promotedPhase("cloud")).toBe("running");
        expect(promotedPhase("fake")).toBe("running");
        expect(promotedPhase("local")).toBe("waiting_runner");
        expect(promotedPhase(null)).toBe("waiting_runner");
    });
});

describe("planCompletion on a usage limit", () => {
    const RESET = "2026-11-26T13:00:00.000Z";
    const MINUTE_MS = 60_000;
    const FIVE_MINUTES_MS = 300_000;
    const limited = (
        overrides: {
            stageKey?: string;
            retries?: number;
            usageResetAt?: string | null;
            trigger?: RunRecord["trigger"];
            command?: string;
            cycleStatus?: "running" | "stopped";
        } = {}
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 1,
                retries: overrides.retries ?? 1,
                pullRequest: null,
            },
            run: {
                stageKey: overrides.stageKey ?? "develop",
                trigger: overrides.trigger,
                command: overrides.command,
            },
            outcome: "failed",
            endReason: "usage_limited",
            usageResetAt: overrides.usageResetAt,
            config,
            stageSettings: {},
            now: NOW,
            cycle: overrides.cycleStatus
                ? ({
                      status: overrides.cycleStatus,
                      options: { until: "pull_request" },
                  } as never)
                : null,
        });

    it("queues the same stage again after the reset, without spending a retry", () => {
        const plan = limited({ usageResetAt: RESET });

        expect(plan.card).toEqual({
            lane: "stage",
            stageKey: "develop",
            state: "queued",
            reworkLoops: 1,
            retries: 1,
        });
        expect(plan.next).toMatchObject({
            stage: { key: "develop" },
            trigger: "usage_limit",
        });
        expect(plan.resumeAt?.getTime()).toBe(
            Date.parse(RESET) + FIVE_MINUTES_MS
        );
        expect(plan.cycleItem).toBeNull();
    });

    it("waits an hour when the message gave no time", () => {
        const plan = limited({ usageResetAt: null, trigger: "drag" });

        expect(plan.resumeAt?.getTime()).toBe(NOW.getTime() + 60 * MINUTE_MS);
    });

    it("fails the card when the wait itself ended at the limit with no time", () => {
        const plan = limited({ usageResetAt: null, trigger: "usage_limit" });

        expect(plan.next).toBeNull();
        expect(plan.card).toMatchObject({ state: "failed", retries: 1 });
    });

    it("keeps waiting when the wait ended at the limit and the message gave a time", () => {
        const plan = limited({ usageResetAt: RESET, trigger: "usage_limit" });

        expect(plan.next?.trigger).toBe("usage_limit");
    });

    it("keeps a spec draft in Drafts", () => {
        const plan = limited({ stageKey: "spec", usageResetAt: RESET });

        expect(plan.card).toMatchObject({ lane: "drafts", state: "queued" });
        expect(plan.next).toMatchObject({
            stage: { key: "spec" },
            trigger: "usage_limit",
        });
    });

    it("repeats the command of a pull request comment run", () => {
        const plan = limited({
            usageResetAt: RESET,
            command: "/mediate",
        });

        expect(plan.next).toMatchObject({
            trigger: "usage_limit",
            command: "/mediate",
        });
    });

    it("keeps a running cycle item going", () => {
        const plan = limited({ usageResetAt: RESET, cycleStatus: "running" });

        expect(plan.next?.trigger).toBe("usage_limit");
        expect(plan.cycleItem).toBeNull();
    });

    it("starts nothing in a cycle that was stopped", () => {
        const plan = limited({ usageResetAt: RESET, cycleStatus: "stopped" });

        expect(plan.next).toBeNull();
        expect(plan.card.state).toBe("failed");
        expect(plan.cycleItem).toBe("failed");
    });
});

describe("discard", () => {
    const withDiscard = (discard: Record<string, unknown>) => {
        const result = parseBoardConfig({
            ...SAMPLE_BOARD_CONFIGS.valid,
            discard,
        });
        if (!result.success) {
            throw new Error("sample config is invalid");
        }
        return result.data;
    };
    const personDiscard = (extra: Partial<CardDiscard> = {}): CardDiscard => ({
        reason: "Reprovada.",
        stageKey: "analyze",
        by: { kind: "person", userId: "p-owner", login: "octo" },
        at: NOW.toISOString(),
        pending: true,
        recorded: null,
        ...extra,
    });
    const complete = (
        outcome: "discarded" | "success" | "needs_rework",
        stageKey: string,
        options: {
            config?: typeof config;
            discard?: CardDiscard | null;
            summary?: string;
            cycle?: boolean;
        } = {}
    ) =>
        planCompletion({
            card: {
                state: "running",
                reworkLoops: 1,
                retries: 0,
                pullRequest: null,
                discard: options.discard ?? null,
            },
            run: { id: "run-9", stageKey },
            outcome,
            endReason: "agent",
            summary: options.summary,
            config: options.config ?? withDiscard({ byAgent: true }),
            now: NOW,
            stageSettings: {},
            cycle: options.cycle
                ? {
                      status: "running",
                      options: { until: "develop", executor: "auto" },
                  }
                : null,
        } as unknown as Parameters<typeof planCompletion>[0]);

    it("sends the card to Discarded with the reason from the summary and the agent as author", () => {
        const plan = complete("discarded", "analyze", {
            summary: "### Nota 3 na Triagem\n\ncorpo",
        });

        expect(plan.card).toMatchObject({
            lane: "discarded",
            stageKey: null,
            state: "idle",
            discard: {
                reason: "Nota 3 na Triagem",
                stageKey: "analyze",
                by: { kind: "agent", runId: "run-9", stageKey: "analyze" },
                pending: false,
                recorded: null,
            },
        });
        expect(plan.next).toBeNull();
        expect(plan.discard).toBe("finished");
    });

    it("queues the record stage with the discard trigger when the board has discard.via", () => {
        const plan = complete("discarded", "analyze", {
            config: withDiscard({ byAgent: true, via: "develop" }),
            summary: "Reprovada.",
        });

        expect(plan.card).toMatchObject({
            lane: "stage",
            stageKey: "develop",
            state: "queued",
            discard: { reason: "Reprovada.", pending: true },
        });
        expect(plan.next).toMatchObject({
            stage: { key: "develop" },
            trigger: "discard",
        });
        expect(plan.discard).toBe("started");
    });

    it("waits for the merge on a record stage with a pull request", () => {
        const plan = complete("success", "pr", {
            config: withDiscard({ via: "pr" }),
            discard: personDiscard({ stageKey: "develop" }),
        });

        expect(plan.card).toMatchObject({
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            discard: { pending: true },
        });
        expect(plan.next).toBeNull();
        expect(plan.discard).toBeUndefined();
    });

    it("finishes with the record when the record stage has no pull request", () => {
        const plan = complete("success", "develop", {
            config: withDiscard({ via: "develop" }),
            discard: personDiscard(),
        });

        expect(plan.card).toMatchObject({
            lane: "discarded",
            stageKey: null,
            discard: { pending: false, recorded: true },
        });
        expect(plan.discard).toBe("finished");
    });

    it("does not send a discarding card back through onRework", () => {
        const plan = complete("needs_rework", "review", {
            config: withDiscard({ via: "review" }),
            discard: personDiscard(),
        });

        expect(plan.card).toMatchObject({
            stageKey: "review",
            state: "waiting_input",
        });
        expect(plan.next).toBeNull();
    });

    it("closes the cycle item as stopped, even when the cycle is paused", () => {
        for (const status of ["running", "paused"] as const) {
            const plan = planCompletion({
                card: {
                    state: "running",
                    reworkLoops: 0,
                    retries: 0,
                    pullRequest: null,
                },
                run: { id: "run-9", stageKey: "analyze" },
                outcome: "discarded",
                endReason: "agent",
                summary: "Reprovada.",
                config: withDiscard({ byAgent: true, via: "develop" }),
                now: NOW,
                stageSettings: {},
                cycle: {
                    status,
                    options: { until: "develop", executor: "auto" },
                } as unknown as Parameters<typeof planCompletion>[0]["cycle"],
            });

            expect(plan.cycleItem).toBe("stopped");
            expect(plan.next).toMatchObject({ trigger: "discard" });
        }
    });

    it("does not retry a failure the board marked as final", () => {
        const plan = planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey: "analyze" },
            outcome: "failed",
            endReason: "agent",
            noRetry: true,
            config,
            now: NOW,
            stageSettings: {},
        });

        expect(plan.card.state).toBe("failed");
        expect(plan.next).toBeNull();
    });

    describe("planTrigger with the discard trigger", () => {
        const discard = personDiscard({ pending: true });
        const input = {
            stageKey: "develop",
            config: withDiscard({ via: "develop" }),
            by: OCTO,
            now: NOW,
            trigger: "discard" as const,
            discard,
        };

        it("queues the record stage for a card that is not ready and writes the discard", () => {
            const plan = planTrigger(
                card({ ready: false, lane: "tasks" }),
                input
            );

            expect(plan).toMatchObject({
                ok: true,
                run: { stageKey: "develop", trigger: "discard" },
                card: {
                    lane: "stage",
                    stageKey: "develop",
                    state: "queued",
                    discard: { reason: "Reprovada.", pending: true },
                },
            });
        });

        it("refuses drafts, Done, live runs, open pull requests and discarded cards", () => {
            const refused = (overrides: Partial<CardRecord>) =>
                planTrigger(card(overrides), input);

            expect(refused({ lane: "drafts", stageKey: "spec" })).toMatchObject(
                {
                    code: "CARD_NOT_DISCARDABLE",
                }
            );
            expect(refused({ lane: "done" })).toMatchObject({
                code: "CARD_NOT_DISCARDABLE",
            });
            expect(refused({ lane: "discarded" })).toMatchObject({
                code: "CARD_ALREADY_DISCARDED",
            });
            expect(
                refused({
                    lane: "stage",
                    stageKey: "analyze",
                    activeRunId: "r1",
                })
            ).toMatchObject({ code: "CARD_RUN_ACTIVE" });
        });
    });

    describe("planTrigger on a discarded or discarding card", () => {
        const pending = personDiscard();

        it("refuses any trigger on a discarded card", () => {
            expect(
                planTrigger(card({ lane: "discarded" }), {
                    stageKey: "analyze",
                    config,
                    by: OCTO,
                    now: NOW,
                })
            ).toMatchObject({ ok: false, code: "CARD_ALREADY_DISCARDED" });
        });

        it("lets a discarding card run its own stage again and refuses the others", () => {
            const discarding = card({
                lane: "stage",
                stageKey: "develop",
                state: "idle",
                discard: pending,
            });

            expect(
                planTrigger(discarding, {
                    stageKey: "develop",
                    config,
                    by: OCTO,
                    now: NOW,
                })
            ).toMatchObject({ ok: true, run: { trigger: "rerun" } });
            expect(
                planTrigger(discarding, {
                    stageKey: "review",
                    config,
                    by: OCTO,
                    now: NOW,
                })
            ).toMatchObject({ ok: false, code: "CARD_ALREADY_DISCARDED" });
        });
    });
});

describe("planContinue", () => {
    const continuable = (overrides: Partial<CardRecord> = {}): CardRecord =>
        card({
            lane: "stage",
            stageKey: "develop",
            state: "failed",
            lastRun: {
                id: "r1",
                stageKey: "develop",
                status: "finished",
                outcome: "failed",
                endReason: "turn_limit",
                stoppedByLogin: null,
                finishedAt: NOW.toISOString(),
                continuation: {
                    runnerName: "mac",
                    ownerLogin: "octo",
                    keptAt: NOW.toISOString(),
                    continuations: 0,
                },
            },
            ...overrides,
        });
    const previous = run({
        id: "r1",
        stageKey: "develop",
        runnerId: "runnerA",
        sessionId: "sess-1",
        worktreeId: "r1",
        modelOverride: { model: "sonnet", effort: "low" },
    });
    const plan = (current: CardRecord | null, prev: RunRecord = previous) =>
        planContinue(current, {
            previous: prev,
            config,
            by: OCTO,
            now: NOW,
        });

    it("refuses a card that is gone, running or no longer continuable", () => {
        expect(plan(null)).toMatchObject({ ok: false, code: "CARD_NOT_FOUND" });
        expect(plan(continuable({ activeRunId: "r2" }))).toMatchObject({
            ok: false,
            code: "CARD_RUN_ACTIVE",
        });
        expect(plan(continuable({ state: "idle" }))).toMatchObject({
            ok: false,
            code: "CARD_CONTINUE_UNAVAILABLE",
        });
        expect(
            plan(
                continuable({
                    lastRun: {
                        ...continuable().lastRun,
                        id: "r9",
                    } as CardRecord["lastRun"],
                })
            )
        ).toMatchObject({ ok: false, code: "CARD_CONTINUE_UNAVAILABLE" });
    });

    it("refuses a run that kept no session", () => {
        expect(
            plan(continuable(), { ...previous, sessionId: null })
        ).toMatchObject({ ok: false, code: "CARD_CONTINUE_UNAVAILABLE" });
    });

    it("queues a local run tied to the runner, outside any cycle", () => {
        const planned = plan(continuable());

        expect(planned).toMatchObject({
            ok: true,
            run: {
                trigger: "continue",
                requestedExecutor: "local",
                cycleId: null,
                stageKey: "develop",
                maxTurns: config.limits.maxTurnsPerStage,
                modelOverride: { model: "sonnet", effort: "low" },
                continuation: {
                    fromRunId: "r1",
                    runnerId: "runnerA",
                    sessionId: "sess-1",
                    worktreeId: "r1",
                    number: 1,
                },
            },
            card: { state: "queued", retries: 0, cycleId: null },
        });
    });

    it("keeps the command of a pull request run that hit the limit, without agent", () => {
        const planned = plan(continuable(), {
            ...previous,
            command: "/mediate",
        });

        expect(planned).toMatchObject({
            ok: true,
            run: { trigger: "continue", command: "/mediate", agent: null },
        });
    });

    it("keeps the command of the previous run when it is the stage command", () => {
        const planned = plan(continuable());

        expect(planned).toMatchObject({
            ok: true,
            run: { command: previous.command },
        });
    });

    it("never retries a failed continuation on its own", () => {
        const completion = planCompletion({
            card: {
                state: "running",
                reworkLoops: 0,
                retries: 0,
                pullRequest: null,
            },
            run: { stageKey: "develop", trigger: "continue" },
            outcome: "failed",
            endReason: "agent",
            config,
            stageSettings: {},
            now: NOW,
        });

        expect(completion.next).toBeNull();
    });
});

describe("the verify command a run copies", () => {
    const verify = { command: "pnpm test", timeoutMinutes: 10 };
    const stage = { ...config.stages[1], verify } as StageConfig;
    const start = (
        extra: Partial<Parameters<typeof newRunFor>[0]> = {}
    ): unknown =>
        newRunFor({
            card: card(),
            stage,
            config,
            branch: "feat/search-cards",
            trigger: "drag",
            by: OCTO,
            cycleId: null,
            requestedExecutor: "auto",
            ...extra,
        }).verify;

    it.each(["drag", "retry", "usage_limit", "cycle", "continue"] as const)(
        "copies it for the stage command started by %s",
        (trigger) => {
            expect(start({ trigger })).toEqual(verify);
        }
    );

    it("leaves it out of a pull request command and of the discard record", () => {
        expect(
            start({ command: "/mediate", trigger: "pr_comment" })
        ).toBeNull();
        expect(start({ command: "/mediate", trigger: "retry" })).toBeNull();
        expect(start({ trigger: "discard" })).toBeNull();
        expect(
            start({
                trigger: "usage_limit",
                card: card({ discard: { pending: true } as never }),
            })
        ).toBeNull();
    });
});
