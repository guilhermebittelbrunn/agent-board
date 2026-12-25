import {
    MAX_MARKDOWN,
    parseBoardConfig,
    shortRunnerId,
} from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardRunDTO,
    RunSessionDTO,
    TriggerStageResultDTO,
} from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import type { RunSessionRecord } from "@/(shared)/mappers/run-session.mapper";
import {
    createFakeBoardMemberRepository,
    type FakeBoardMemberRepository,
} from "./fakeBoardMemberRepository";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const { recordCardActionMock, recordBoardActivityMock } = vi.hoisted(() => ({
    recordCardActionMock: vi.fn(),
    recordBoardActivityMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/activity-log", () => ({
    recordCardAction: (...args: unknown[]) => recordCardActionMock(...args),
    recordBoardActivity: (...args: unknown[]) =>
        recordBoardActivityMock(...args),
}));

const {
    resolveApiActorMock,
    findByReferenceIdMock,
    getGithubClientMock,
    findBoardMock,
    recordBacklogSyncMock,
    memberStore,
    cardStore,
    triggerStageMock,
    stopRunMock,
    runNowMock,
    getStageExecutorMock,
    updateStageSettingsMock,
    chooseExecutorForMock,
    ensurePullRequestMock,
    listRunsByCardMock,
    findRunMock,
    findSessionMock,
} = vi.hoisted(() => ({
    listRunsByCardMock: vi.fn(),
    findRunMock: vi.fn(),
    findSessionMock: vi.fn(),
    runNowMock: vi.fn(),
    ensurePullRequestMock: vi.fn(),
    chooseExecutorForMock: vi.fn(),
    triggerStageMock: vi.fn(),
    stopRunMock: vi.fn(),
    getStageExecutorMock: vi.fn(),
    updateStageSettingsMock: vi.fn(),
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    findBoardMock: vi.fn(),
    recordBacklogSyncMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
    cardStore: { current: null as FakeCardRepository | null },
}));

const storageState = vi.hoisted(() => ({
    on: false,
    contentType: "image/png",
}));

vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => storageState.on,
    readObject: vi.fn(),
    readObjectMetadata: () =>
        Promise.resolve({ contentType: storageState.contentType, size: 10 }),
    isAttachmentObjectPath: () => true,
    isOwnedBy: (path: string, ownerId: string) =>
        path.startsWith(`uploads/${ownerId}/`),
    objectIdOf: (path: string) => path.split("/")[2]?.split(".")[0],
}));

vi.mock("@/(shared)/lib/resolve-api-actor", () => ({
    resolveApiActor: (...args: unknown[]) => resolveApiActorMock(...args),
}));

vi.mock("@/(shared)/repositories/user.repository", () => ({
    userRepository: {
        findByReferenceId: (...args: unknown[]) =>
            findByReferenceIdMock(...args),
    },
}));

// Not `importActual`: the real module reads `@/env`, which validates every variable.
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => getGithubClientMock(),
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findById: (...args: unknown[]) => findBoardMock(...args),
        findWithSync: async (...args: unknown[]) => {
            const board = await findBoardMock(...args);
            return board
                ? { board, sync: { revision: null, activeRunCount: null } }
                : null;
        },
        recordBacklogSync: (...args: unknown[]) =>
            recordBacklogSyncMock(...args),
        updateStageSettings: (...args: unknown[]) =>
            updateStageSettingsMock(...args),
    },
}));

const proxyTo = (store: { current: { repository: object } | null }) =>
    new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (store.current?.repository as Record<string, unknown>)[
                    property
                ],
        }
    );

vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: proxyTo(memberStore),
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: proxyTo(cardStore),
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listByCard: (...args: unknown[]) => listRunsByCardMock(...args),
        findById: (...args: unknown[]) => findRunMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/run-session.repository", () => ({
    runSessionRepository: {
        findById: (...args: unknown[]) => findSessionMock(...args),
    },
}));

// The board reads apply timeouts first; that is the orchestrator's, covered on its own.
vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: () => Promise.resolve(),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerStageMock(...args),
    stopRun: (...args: unknown[]) => stopRunMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/run-now", () => ({
    runWaitingStageNow: (...args: unknown[]) => runNowMock(...args),
}));

vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: (...args: unknown[]) => ensurePullRequestMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: () => getStageExecutorMock(),
}));

vi.mock("@/(shared)/lib/orchestrator/executor-mode", () => ({
    resolveStageExecutorMode: () =>
        getStageExecutorMock() === null ? null : "fake",
    chooseStageExecutorMode: () =>
        getStageExecutorMock() === null
            ? { ok: false, refusal: "no_executor" }
            : { ok: true, executor: "fake" },
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => chooseExecutorForMock(...args),
    resolveExecutorFor: () =>
        Promise.resolve(getStageExecutorMock() === null ? null : "fake"),
}));

const { POST: TRIGGER } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/runs/route"
);
const { GET: LIST_RUNS } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/runs/route"
);
const { GET: FIND_SESSION } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/runs/[runId]/session/route"
);
const { POST: STOP } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/stop/route"
);
const { POST: RUN_NOW } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/run-now/route"
);
const { POST: OPEN_PULL_REQUEST } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/route"
);
const { PATCH: STAGE_SETTINGS } = await import(
    "@/app/(routes)/boards/[id]/stage-settings/route"
);

const BOARD_ID = "agent-board-demo--sample-app";
const VALID_CONFIG = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
const boardWith = (config: unknown = VALID_CONFIG) => ({
    id: BOARD_ID,
    ownerUserId: "p-owner",
    ownerGithubId: "1",
    name: "sample-app",
    repository: {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
        fullName: "agent-board-demo/sample-app",
        defaultBranch: "main",
        private: false,
    },
    config,
    configSource: {
        path: ".kanban/board.yml",
        ref: "main",
        sha: "x",
        readAt: "",
    },
    backlogSync: null,
    stageSettings: {},
    columnColors: {},
    createdAt: "2026-11-25T10:00:00.000Z",
    updatedAt: "2026-11-25T10:00:00.000Z",
    deletedAt: null,
});

// GitHub permissions come from the emulator client: octo is admin, qa-writer write,
// qa-reader read.
const PEOPLE = {
    owner: { id: "p-owner", githubId: "1", login: "octo" },
    operator: { id: "p-operator", githubId: "3", login: "qa-writer" },
    reader: { id: "p-reader", githubId: "4", login: "qa-reader" },
    stranger: { id: "p-stranger", githubId: "5", login: "newcomer" },
} as const;
type Person = keyof typeof PEOPLE;

const profileOf = (person: Person) => {
    const { id, githubId, login } = PEOPLE[person];
    return {
        id,
        reference_id: `uid-${person}`,
        github: { id: githubId, login, name: null, avatarUrl: null },
    };
};

function request(
    as: Person,
    { method = "GET", body }: { method?: string; body?: unknown } = {}
): NextRequest {
    return {
        method,
        url: `http://localhost:3002/boards/${BOARD_ID}/cards`,
        headers: new Headers({
            "x-test-actor": `uid-${as}`,
            "content-type": "application/json",
        }),
        json: () => Promise.resolve(body ?? {}),
        text: () => Promise.resolve(JSON.stringify(body ?? {})),
    } as unknown as NextRequest;
}

const boardContext = { params: { id: BOARD_ID } };
const cardContext = (slug: string) => ({ params: { id: BOARD_ID, slug } });

async function errorCode(response: Response): Promise<string> {
    const body = (await response.json()) as { error: { code: string } };
    return body.error.code;
}

async function dataOf<T>(response: Response): Promise<T> {
    const body = (await response.json()) as { data: T };
    return body.data;
}

let members: FakeBoardMemberRepository;
let cards: FakeCardRepository;
let client: GithubClient;

const FAKE_EXECUTOR = { kind: "fake" };
const SLUG = "search-cards";

const trigger = (body: unknown, as: Person = "operator") =>
    TRIGGER(request(as, { method: "POST", body }), cardContext(SLUG));
const stop = (as: Person = "operator") =>
    STOP(request(as, { method: "POST" }), cardContext(SLUG));
const runNow = (as: Person = "operator") =>
    RUN_NOW(request(as, { method: "POST" }), cardContext(SLUG));
const saveStageSettings = (body: unknown, as: Person = "owner") =>
    STAGE_SETTINGS(request(as, { method: "PATCH", body }), boardContext);

beforeEach(() => {
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        getGithubClientMock,
        findBoardMock,
        recordBacklogSyncMock,
        triggerStageMock,
        stopRunMock,
        runNowMock,
        getStageExecutorMock,
        updateStageSettingsMock,
        chooseExecutorForMock,
        ensurePullRequestMock,
        recordCardActionMock,
        recordBoardActivityMock,
        listRunsByCardMock,
        findRunMock,
        findSessionMock,
    ]) {
        mock.mockReset();
    }
    Object.assign(storageState, { on: false, contentType: "image/png" });
    client = createGithubFakeClient(createGithubPermissionCache());
    getGithubClientMock.mockImplementation(() => client);
    getStageExecutorMock.mockReturnValue(FAKE_EXECUTOR);
    chooseExecutorForMock.mockImplementation(() =>
        Promise.resolve(
            getStageExecutorMock() === null
                ? { ok: false, refusal: "no_executor" }
                : { ok: true, executor: "fake" }
        )
    );
    findBoardMock.mockResolvedValue(boardWith());
    resolveApiActorMock.mockImplementation((req: NextRequest) =>
        Promise.resolve({ uid: req.headers.get("x-test-actor") })
    );
    findByReferenceIdMock.mockImplementation((uid: string) =>
        Promise.resolve(profileOf(uid.replace("uid-", "") as Person))
    );

    members = createFakeBoardMemberRepository();
    memberStore.current = members;
    members.seedOwner(
        BOARD_ID,
        {
            userId: PEOPLE.owner.id,
            github: { id: "1", login: "octo", name: null, avatarUrl: null },
        },
        new Date("2026-11-25T10:00:00.000Z")
    );
    for (const person of ["operator", "reader"] as const) {
        const { id, githubId, login } = PEOPLE[person];
        members.seedInvite(BOARD_ID, login, "operator", {
            status: "active",
            githubId,
            userId: id,
        });
    }

    cards = createFakeCardRepository();
    cardStore.current = cards;
    cards.seed(BOARD_ID, SLUG);
});

const runningCard = async () =>
    (await cards.repository.findBySlug(BOARD_ID, SLUG)) as NonNullable<
        Awaited<ReturnType<typeof cards.repository.findBySlug>>
    >;

const minimalRun = (cardId: string) => ({
    id: "r1",
    boardId: BOARD_ID,
    cardId,
    slug: SLUG,
    stageKey: "analyze",
    command: "/analyze",
    agent: null,
    model: "opus",
    effort: "high",
    maxTurns: 200,
    branch: "feat/search-cards",
    trigger: "drag",
    requestedExecutor: "auto",
    modelOverride: null,
    triggeredBy: { userId: PEOPLE.operator.id, login: "qa-writer" },
    executor: "fake",
    status: "running",
    active: true,
    outcome: null,
    endReason: null,
    stoppedBy: null,
    queuedAt: "2026-11-26T10:00:00.000Z",
    startedAt: "2026-11-26T10:00:00.000Z",
    deadlineAt: "2026-11-26T10:45:00.000Z",
    finishedAt: null,
    sessionUrl: null,
    turns: null,
    runnerId: null,
    claimedAt: null,
    runnerFinishedAt: null,
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    deletedAt: null,
});

describe("POST /boards/[id]/cards/[slug]/runs", () => {
    it("starts the stage as the operator and answers the card and the run", async () => {
        const card = await runningCard();
        triggerStageMock.mockResolvedValue({
            ok: true,
            card: {
                ...card,
                lane: "stage",
                stageKey: "analyze",
                state: "running",
                activeRunId: "r1",
            },
            run: {
                id: "r1",
                boardId: BOARD_ID,
                cardId: card.id,
                slug: SLUG,
                stageKey: "analyze",
                command: "/analyze",
                agent: null,
                model: "opus",
                effort: "high",
                maxTurns: 200,
                branch: "feat/search-cards",
                trigger: "drag",
                requestedExecutor: "auto",
                modelOverride: null,
                triggeredBy: { userId: PEOPLE.operator.id, login: "qa-writer" },
                executor: "fake",
                status: "running",
                active: true,
                outcome: null,
                endReason: null,
                stoppedBy: null,
                queuedAt: "2026-11-26T10:00:00.000Z",
                startedAt: "2026-11-26T10:00:00.000Z",
                deadlineAt: "2026-11-26T10:45:00.000Z",
                finishedAt: null,
                sessionUrl: null,
                turns: null,
                runnerId: null,
                claimedAt: null,
                runnerFinishedAt: null,
                createdAt: "2026-11-26T10:00:00.000Z",
                updatedAt: "2026-11-26T10:00:00.000Z",
                deletedAt: null,
            },
        });

        const response = await trigger({ stageKey: "analyze" });
        const data = await dataOf<TriggerStageResultDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(recordCardActionMock).toHaveBeenCalledWith(
            expect.objectContaining({
                member: expect.objectContaining({ login: "qa-writer" }),
            }),
            expect.objectContaining({ stageKey: "analyze", lane: "stage" }),
            "trigger",
            { requestedExecutor: "auto", modelOverride: null }
        );
        expect(data.card).toMatchObject({
            state: "running",
            activeRunId: "r1",
        });
        expect(data.card).not.toHaveProperty("movedByUserId");
        expect(data.run).toMatchObject({
            id: "r1",
            triggeredByLogin: "qa-writer",
            executor: "fake",
        });
        expect(data.run).not.toHaveProperty("triggeredBy");
        expect(triggerStageMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: SLUG,
                stageKey: "analyze",
                by: { userId: PEOPLE.operator.id, login: "qa-writer" },
            })
        );
    });

    it("hands the request to triggerStage, and null when it is only spaces", async () => {
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        });

        await trigger({ stageKey: "analyze", feedback: "  split it  " });
        await trigger({ stageKey: "analyze", feedback: "   " });
        await trigger({ stageKey: "analyze" });

        expect(
            triggerStageMock.mock.calls.map(
                ([input]) => (input as { feedback: unknown }).feedback
            )
        ).toEqual(["split it", null, null]);
    });

    it("answers CARD_DRAFT_FEEDBACK_REQUIRED with 422 when the orchestrator asks for a request", async () => {
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_DRAFT_FEEDBACK_REQUIRED",
            status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
        });

        const response = await trigger({ stageKey: "spec" });

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe("CARD_DRAFT_FEEDBACK_REQUIRED");
        expect(recordCardActionMock).not.toHaveBeenCalled();
    });

    const picture = (ownerId: string = PEOPLE.operator.id) => ({
        path: `uploads/${ownerId}/3f0c9e1a-1b2c-4d5e-8f90-123456789abc.png`,
        name: "print.png",
    });

    it("hands the checked pictures of the request to triggerStage", async () => {
        storageState.on = true;
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        });

        await trigger({
            stageKey: "analyze",
            feedbackAttachments: [picture()],
        });

        expect(triggerStageMock).toHaveBeenCalledWith(
            expect.objectContaining({
                feedback: null,
                feedbackAttachments: [
                    expect.objectContaining({
                        id: "3f0c9e1a-1b2c-4d5e-8f90-123456789abc",
                        contentType: "image/png",
                        size: 10,
                    }),
                ],
            })
        );
    });

    it.each([
        ["another person's file", picture("p-owner"), "image/png"],
        ["a PDF", picture(), "application/pdf"],
    ])("refuses %s before queueing", async (_label, file, contentType) => {
        Object.assign(storageState, { on: true, contentType });

        const response = await trigger({
            stageKey: "analyze",
            feedbackAttachments: [file],
        });

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe(
            "CARD_COMMENT_ATTACHMENT_INVALID"
        );
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("answers STORAGE_NOT_CONFIGURED for pictures while storage is off", async () => {
        const response = await trigger({
            stageKey: "analyze",
            feedbackAttachments: [picture()],
        });

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("STORAGE_NOT_CONFIGURED");
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("refuses four pictures with VALIDATION_FAILED", async () => {
        const response = await trigger({
            stageKey: "analyze",
            feedbackAttachments: [picture(), picture(), picture(), picture()],
        });

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });

    it("answers CARD_STAGE_OUT_OF_ORDER with 409 and records no action when the orchestrator refuses the order", async () => {
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_STAGE_OUT_OF_ORDER",
            status: HTTP_STATUS.CONFLICT,
        });

        const response = await trigger({ stageKey: "review" });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_STAGE_OUT_OF_ORDER");
        expect(recordCardActionMock).not.toHaveBeenCalled();
    });

    it("refuses a request over 20000 characters with VALIDATION_FAILED", async () => {
        const response = await trigger({
            stageKey: "analyze",
            feedback: "x".repeat(MAX_MARKDOWN + 1),
        });

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("refuses a viewer with a request before anything runs", async () => {
        const response = await trigger(
            { stageKey: "analyze", feedback: "do it again" },
            "reader"
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it.each([
        ["rerun", "rerun"],
        ["approve", "approve_stage"],
    ] as const)(
        "records the %s trigger as the %s action",
        async (runTrigger, action) => {
            const card = await runningCard();
            triggerStageMock.mockResolvedValue({
                ok: true,
                card: { ...card, lane: "stage", stageKey: "analyze" },
                run: { ...minimalRun(card.id), trigger: runTrigger },
            });

            const response = await trigger({ stageKey: "analyze" });

            expect(response.status).toBe(HTTP_STATUS.CREATED);
            expect(recordCardActionMock).toHaveBeenCalledTimes(1);
            expect(recordCardActionMock).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ stageKey: "analyze" }),
                action,
                { requestedExecutor: "auto", modelOverride: null }
            );
        }
    );

    it.each(["cycle", "retry", "answer", "pr_comment"] as const)(
        "records no action when the %s trigger is not a person's own start",
        async (runTrigger) => {
            const card = await runningCard();
            triggerStageMock.mockResolvedValue({
                ok: true,
                card: { ...card, lane: "stage", stageKey: "analyze" },
                run: { ...minimalRun(card.id), trigger: runTrigger },
            });

            const response = await trigger({ stageKey: "analyze" });

            expect(response.status).toBe(HTTP_STATUS.CREATED);
            expect(recordCardActionMock).not.toHaveBeenCalled();
        }
    );

    it("refuses a viewer before anything runs", async () => {
        const response = await trigger({ stageKey: "analyze" }, "reader");

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("BOARD_ROLE_INSUFFICIENT");
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("answers 503 RUN_EXECUTOR_UNAVAILABLE when nothing can run a stage", async () => {
        getStageExecutorMock.mockReturnValue(null);

        const response = await trigger({ stageKey: "analyze" });

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("RUN_EXECUTOR_UNAVAILABLE");
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("answers 409 RUN_NO_CREDENTIAL_FOR_STAGE when nothing the person owns serves the stage", async () => {
        chooseExecutorForMock.mockResolvedValue({
            ok: false,
            refusal: "stage_not_served",
        });

        const response = await trigger({ stageKey: "analyze" });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("RUN_NO_CREDENTIAL_FOR_STAGE");
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("asks for the executor of the person who triggers, not a global one", async () => {
        getStageExecutorMock.mockReturnValue(null);
        chooseExecutorForMock.mockResolvedValue({
            ok: true,
            executor: "local",
        });
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        });

        const response = await trigger({ stageKey: "analyze" });

        expect(chooseExecutorForMock).toHaveBeenCalledWith(
            "p-operator",
            expect.any(Date),
            expect.objectContaining({ key: "analyze" }),
            {
                boardId: expect.any(String),
                stageKey: "analyze",
                requested: "auto",
            }
        );
        expect(response.status).not.toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(triggerStageMock).toHaveBeenCalled();
    });

    it("answers 409 RUN_EXECUTOR_CHOICE_UNAVAILABLE when the chosen executor does not serve", async () => {
        chooseExecutorForMock.mockResolvedValue({
            ok: false,
            refusal: "choice_unavailable",
        });

        const response = await trigger({
            stageKey: "analyze",
            requestedExecutor: "cloud",
        });

        expect(chooseExecutorForMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.any(Date),
            expect.anything(),
            expect.objectContaining({ requested: "cloud" })
        );
        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe(
            "RUN_EXECUTOR_CHOICE_UNAVAILABLE"
        );
        expect(triggerStageMock).not.toHaveBeenCalled();
    });

    it("hands the request to the orchestrator and records only an explicit choice", async () => {
        const card = await runningCard();
        triggerStageMock.mockResolvedValue({
            ok: true,
            card: { ...card, lane: "stage", stageKey: "analyze" },
            run: {
                ...minimalRun(card.id),
                trigger: "drag",
                requestedExecutor: "cloud",
            },
        });

        await trigger({ stageKey: "analyze", requestedExecutor: "cloud" });

        expect(triggerStageMock).toHaveBeenCalledWith(
            expect.objectContaining({ requestedExecutor: "cloud" })
        );
        expect(recordCardActionMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            "trigger",
            { requestedExecutor: "cloud", modelOverride: null }
        );
    });

    it("hands the chosen model and effort to the orchestrator and records the override", async () => {
        const card = await runningCard();
        const override = { model: "opus", effort: "high" } as const;
        triggerStageMock.mockResolvedValue({
            ok: true,
            card: { ...card, lane: "stage", stageKey: "analyze" },
            run: {
                ...minimalRun(card.id),
                trigger: "rerun",
                modelOverride: override,
            },
        });

        await trigger({ stageKey: "analyze", ...override });

        expect(triggerStageMock).toHaveBeenCalledWith(
            expect.objectContaining({ modelChoice: override })
        );
        expect(recordCardActionMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            "rerun",
            expect.objectContaining({ modelOverride: override })
        );
    });

    it("passes the orchestrator's refusal through", async () => {
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        });

        const response = await trigger({ stageKey: "analyze" });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_RUN_ACTIVE");
        expect(recordCardActionMock).not.toHaveBeenCalled();
    });

    it("refuses a body without a valid stage key", async () => {
        for (const body of [
            {},
            { stageKey: "Bad Key" },
            { stageKey: 3 },
            { stageKey: "analyze", requestedExecutor: "gpu" },
            { stageKey: "analyze", model: "gpt" },
            { stageKey: "analyze", effort: null },
            { stageKey: "analyze", model: 3 },
        ]) {
            const response = await trigger(body);

            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        }
        expect(triggerStageMock).not.toHaveBeenCalled();
    });
});

describe("POST /boards/[id]/cards/[slug]/stop", () => {
    it("stops the run as the operator", async () => {
        const card = await runningCard();
        stopRunMock.mockResolvedValue({
            ok: true,
            card: { ...card, lane: "stage", stageKey: "analyze" },
        });

        const response = await stop();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(recordCardActionMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ stageKey: "analyze" }),
            "stop"
        );
        expect(await dataOf<CardDTO>(response)).toMatchObject({ slug: SLUG });
        expect(stopRunMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: SLUG,
                by: { userId: PEOPLE.operator.id, login: "qa-writer" },
            })
        );
    });

    it("answers CARD_RUN_NOT_ACTIVE for a card without a run", async () => {
        stopRunMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_NOT_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        });

        const response = await stop();

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_RUN_NOT_ACTIVE");
        expect(recordCardActionMock).not.toHaveBeenCalled();
    });

    it("refuses a viewer", async () => {
        const response = await stop("reader");

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(stopRunMock).not.toHaveBeenCalled();
    });
});

describe("POST /boards/[id]/cards/[slug]/run-now", () => {
    it("starts the waiting run as the operator", async () => {
        const card = await runningCard();
        runNowMock.mockResolvedValue({ ok: true, card });

        const response = await runNow();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await dataOf<CardDTO>(response)).toMatchObject({ slug: SLUG });
        expect(runNowMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: SLUG,
                by: { userId: PEOPLE.operator.id, login: "qa-writer" },
            })
        );
    });

    it.each([
        ["CARD_RUN_NOT_ACTIVE", HTTP_STATUS.CONFLICT],
        ["CARD_RUN_NOT_WAITING", HTTP_STATUS.CONFLICT],
        ["CARD_RUN_NOT_OWNED", HTTP_STATUS.FORBIDDEN],
    ])("passes %s through as %i", async (code, status) => {
        runNowMock.mockResolvedValue({ ok: false, code, status });

        const response = await runNow();

        expect(response.status).toBe(status);
        expect(await errorCode(response)).toBe(code);
    });

    it("refuses a viewer", async () => {
        const response = await runNow("reader");

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(runNowMock).not.toHaveBeenCalled();
    });
});

describe("PATCH /boards/[id]/stage-settings", () => {
    beforeEach(() => {
        updateStageSettingsMock.mockImplementation(
            (_id: string, stageSettings: unknown) =>
                Promise.resolve({ ...boardWith(), stageSettings })
        );
    });

    it("stores the owner's limits and gates, keeping the gate only where the stage allows it", async () => {
        const response = await saveStageSettings({
            stages: {
                analyze: { wipLimit: 1, approvalGate: true },
                develop: { wipLimit: null, approvalGate: true },
            },
        });
        const data = await dataOf<BoardViewDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(updateStageSettingsMock).toHaveBeenCalledWith(
            BOARD_ID,
            {
                analyze: { wipLimit: 1, approvalGate: true },
                develop: { wipLimit: null, approvalGate: false },
            },
            undefined
        );
        expect(data.stageSettings.analyze).toEqual({
            wipLimit: 1,
            approvalGate: true,
        });
        expect(data.access.effectiveRole).toBe("owner");
        expect(data.executor).toBe("fake");
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.objectContaining({ boardId: BOARD_ID }),
            {
                kind: "stage_settings",
                changes: [
                    {
                        stageKey: "analyze",
                        field: "wipLimit",
                        before: null,
                        after: 1,
                    },
                    {
                        stageKey: "analyze",
                        field: "approvalGate",
                        before: false,
                        after: true,
                    },
                ],
            }
        );
    });

    it("stores column colors for a fixed lane and a stage, and records the change", async () => {
        const colors = { drafts: "amber", "stage:analyze": "violet" };
        const response = await saveStageSettings({ stages: {}, colors });

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(updateStageSettingsMock).toHaveBeenCalledWith(
            BOARD_ID,
            {},
            colors
        );
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.objectContaining({ boardId: BOARD_ID }),
            {
                kind: "stage_settings",
                changes: [
                    {
                        columnId: "drafts",
                        field: "color",
                        before: null,
                        after: "amber",
                    },
                    {
                        columnId: "stage:analyze",
                        field: "color",
                        before: null,
                        after: "violet",
                    },
                ],
            }
        );
    });

    it("refuses a color outside the palette and a column outside board.yml", async () => {
        for (const colors of [{ drafts: "red" }, { "stage:deploy": "blue" }]) {
            const response = await saveStageSettings({ stages: {}, colors });

            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        }
        expect(updateStageSettingsMock).not.toHaveBeenCalled();
    });

    it("records nothing when the settings did not change", async () => {
        await saveStageSettings({
            stages: { analyze: { wipLimit: null, approvalGate: false } },
        });

        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });

    it("refuses an operator", async () => {
        const response = await saveStageSettings(
            { stages: { analyze: { wipLimit: 1, approvalGate: false } } },
            "operator"
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("BOARD_ROLE_INSUFFICIENT");
        expect(updateStageSettingsMock).not.toHaveBeenCalled();
        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });

    it("refuses a limit outside 1 to 20 and a stage outside board.yml", async () => {
        for (const stages of [
            { analyze: { wipLimit: 0, approvalGate: false } },
            { analyze: { wipLimit: 21, approvalGate: false } },
            { analyze: { wipLimit: 1.5, approvalGate: false } },
            { deploy: { wipLimit: 1, approvalGate: false } },
        ]) {
            const response = await saveStageSettings({ stages });

            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        }
        expect(updateStageSettingsMock).not.toHaveBeenCalled();
    });
});

describe("POST /boards/[id]/cards/[slug]/pull-request", () => {
    const openPullRequest = (as: Person = "operator", slug = SLUG) =>
        OPEN_PULL_REQUEST(request(as, { method: "POST" }), cardContext(slug));

    it("opens the pull request as the operator and answers the card", async () => {
        const card = await runningCard();
        ensurePullRequestMock.mockResolvedValue({ ok: true, card });

        const response = await openPullRequest();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect((await dataOf<CardDTO>(response)).slug).toBe(SLUG);
        expect(ensurePullRequestMock).toHaveBeenCalledWith(
            expect.objectContaining({
                cardId: card.id,
                dispatchAs: { userId: PEOPLE.operator.id, login: "qa-writer" },
            })
        );
    });

    it.each([
        ["CARD_NOT_IN_PULL_REQUEST_STAGE", HTTP_STATUS.CONFLICT],
        ["GITHUB_APP_NOT_CONFIGURED", HTTP_STATUS.SERVICE_UNAVAILABLE],
        ["GITHUB_APP_PERMISSION_MISSING", HTTP_STATUS.SERVICE_UNAVAILABLE],
        ["GITHUB_PULL_REQUEST_REJECTED", HTTP_STATUS.UNPROCESSABLE_ENTITY],
    ])("answers %s with %i", async (code, status) => {
        ensurePullRequestMock.mockResolvedValue({ ok: false, code, status });

        const response = await openPullRequest();

        expect(response.status).toBe(status);
        expect(await errorCode(response)).toBe(code);
    });

    it("refuses a viewer before reaching GitHub", async () => {
        const response = await openPullRequest("reader");

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(ensurePullRequestMock).not.toHaveBeenCalled();
    });

    it("answers 404 for a card that is not on the board", async () => {
        const response = await openPullRequest("operator", "missing-card");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
        expect(ensurePullRequestMock).not.toHaveBeenCalled();
    });
});

const QUEUED_AT = "2026-12-03T10:00:00.000Z";
const CLAIMED_AT = "2026-12-03T10:01:00.000Z";
const SESSION_AT = "2026-12-03T10:02:00.000Z";
const FINISHED_AT = "2026-12-03T10:11:00.000Z";
const RETRY_QUEUED_AT = "2026-12-03T10:20:00.000Z";
const RETRY_CLAIMED_AT = "2026-12-03T10:21:00.000Z";
const RETRY_FINISHED_AT = "2026-12-03T10:31:00.000Z";
const RUN_TURNS = 12;
const TEN_MINUTES_MS = 600_000;

const runRecord = (overrides: Partial<RunRecord> = {}): RunRecord =>
    ({
        id: "run1",
        kind: "card",
        boardId: BOARD_ID,
        cardId: `${BOARD_ID}__${SLUG}`,
        slug: SLUG,
        stageKey: "develop",
        command: "/develop",
        trigger: "drag",
        executor: "local",
        status: "finished",
        outcome: "success",
        endReason: "agent",
        runnerId: "runnerAbcdefghij",
        runnerName: "macbook",
        queuedAt: QUEUED_AT,
        claimedAt: CLAIMED_AT,
        startedAt: CLAIMED_AT,
        finishedAt: FINISHED_AT,
        turns: RUN_TURNS,
        deletedAt: null,
        ...overrides,
    }) as RunRecord;

const sessionRecord = (
    overrides: Partial<RunSessionRecord> = {}
): RunSessionRecord => ({
    id: "run1",
    runId: "run1",
    boardId: BOARD_ID,
    cardId: `${BOARD_ID}__${SLUG}`,
    slug: SLUG,
    stageKey: "develop",
    events: [{ seq: 1, at: SESSION_AT, kind: "text", text: "ok" }],
    lastSeq: 1,
    droppedCount: 0,
    truncated: false,
    closedAt: FINISHED_AT,
    expiresAt: "2027-01-02T10:00:00.000Z",
    createdAt: SESSION_AT,
    updatedAt: FINISHED_AT,
    deletedAt: null,
    ...overrides,
});

const listRuns = (as: Person = "owner", slug = SLUG) =>
    LIST_RUNS(request(as), cardContext(slug));
const findSession = (runId: string, as: Person = "owner", slug = SLUG) =>
    FIND_SESSION(request(as), {
        params: { id: BOARD_ID, slug, runId },
    });

describe("GET /boards/[id]/cards/[slug]/runs", () => {
    it("lists the card's runs newest first with attempt, duration and runner", async () => {
        listRunsByCardMock.mockResolvedValue([
            runRecord({ id: "a", trigger: "drag", queuedAt: QUEUED_AT }),
            runRecord({
                id: "b",
                trigger: "retry",
                queuedAt: RETRY_QUEUED_AT,
                claimedAt: RETRY_CLAIMED_AT,
                finishedAt: RETRY_FINISHED_AT,
                runnerName: null,
            }),
            runRecord({ id: "other", boardId: "another-board" }),
        ]);

        const response = await listRuns("reader");
        const data = await dataOf<CardRunDTO[]>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data.map((run) => run.id)).toEqual(["b", "a"]);
        expect(data.map((run) => run.attempt)).toEqual([2, 1]);
        expect(data[1]).toMatchObject({
            durationMs: TEN_MINUTES_MS,
            runnerName: "macbook",
            runnerShortId: shortRunnerId("runnerAbcdefghij"),
        });
        expect(data[0].runnerName).toBeNull();
        expect(data[0].runnerShortId).not.toBeNull();
    });

    it("has no duration while the run has not finished", async () => {
        listRunsByCardMock.mockResolvedValue([
            runRecord({ status: "running", finishedAt: null }),
        ]);

        const data = await dataOf<CardRunDTO[]>(await listRuns());

        expect(data[0].durationMs).toBeNull();
    });

    it("answers CARD_NOT_FOUND for a slug that does not exist", async () => {
        const response = await listRuns("owner", "missing-card");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
    });

    it("answers 404 to someone who is not a member", async () => {
        const response = await listRuns("stranger");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
    });
});

describe("GET /boards/[id]/cards/[slug]/runs/[runId]/session", () => {
    it("returns the stored session to a viewer", async () => {
        findSessionMock.mockResolvedValue(sessionRecord());

        const response = await findSession("run1", "reader");
        const data = await dataOf<RunSessionDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data).toMatchObject({
            runId: "run1",
            recorded: true,
            closed: true,
            truncated: false,
        });
        expect(data.events).toHaveLength(1);
    });

    it("answers RUN_NOT_FOUND for a session of another board or another card", async () => {
        for (const stored of [
            sessionRecord({ boardId: "another-board" }),
            sessionRecord({ slug: "another-card" }),
        ]) {
            findSessionMock.mockResolvedValue(stored);

            const response = await findSession("run1");

            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(response)).toBe("RUN_NOT_FOUND");
        }
    });

    it("answers RUN_NOT_FOUND for an id that is not a usable document id", async () => {
        const response = await findSession("a/b");

        expect(await errorCode(response)).toBe("RUN_NOT_FOUND");
        expect(findSessionMock).not.toHaveBeenCalled();
    });

    it("answers recorded: false for a run of the card with no session", async () => {
        findSessionMock.mockResolvedValue(null);
        findRunMock.mockResolvedValue(runRecord());

        const response = await findSession("run1");
        const data = await dataOf<RunSessionDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data).toMatchObject({
            runId: "run1",
            recorded: false,
            events: [],
            closed: false,
        });
    });

    it("answers RUN_NOT_FOUND when the run belongs to another board or card", async () => {
        findSessionMock.mockResolvedValue(null);
        for (const found of [
            null,
            runRecord({ boardId: "another-board" }),
            runRecord({ slug: "another-card" }),
        ]) {
            findRunMock.mockResolvedValue(found);

            const response = await findSession("run1");

            expect(await errorCode(response)).toBe("RUN_NOT_FOUND");
        }
    });
});
