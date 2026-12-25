import {
    MAX_ARTIFACT_SUMMARY,
    MAX_INFRA_PENDING,
    parseBoardConfig,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    hashRunSecretForTest,
    RUN_SECRET,
    RUN_SECRET_LENGTH,
} from "./agentRunFixtures";
import {
    createFakeCardEventRepository,
    type FakeCardEventRepository,
} from "./fakeCardEventRepository";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";
import { firestoreQuotaError } from "./firestoreFixtures";

const {
    findWithTokenMock,
    listRunsByCardMock,
    listMembersMock,
    findBoardMock,
    completeRunMock,
    completeDiscoveryRunMock,
    holdForUsageMock,
    getGithubClientMock,
    cardStore,
    eventStore,
    storageOnMock,
    readObjectMock,
} = vi.hoisted(() => ({
    storageOnMock: vi.fn(),
    readObjectMock: vi.fn(),
    findWithTokenMock: vi.fn(),
    listRunsByCardMock: vi.fn(),
    listMembersMock: vi.fn(),
    findBoardMock: vi.fn(),
    completeRunMock: vi.fn(),
    completeDiscoveryRunMock: vi.fn(),
    holdForUsageMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    cardStore: { current: null as FakeCardRepository | null },
    eventStore: { current: null as FakeCardEventRepository | null },
}));

vi.mock("@/(shared)/lib/repo-setup/setup-adaptation", () => ({
    completeRepoSetupRun: vi.fn(),
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {},
}));
vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: vi.fn(),
}));
vi.mock("@/(shared)/repositories/backlog-audit.repository", () => ({
    backlogAuditRepository: { findById: vi.fn() },
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        findById: vi.fn(),
        listByBoard: vi.fn(),
        addProposal: vi.fn(),
        updateProposal: vi.fn(),
    },
}));

vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => storageOnMock(),
    readObject: (...args: unknown[]) => readObjectMock(...args),
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findWithToken: (...args: unknown[]) => findWithTokenMock(...args),
        listByCard: (...args: unknown[]) => listRunsByCardMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {
        listByBoard: (...args: unknown[]) => listMembersMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        holdForUsage: (...args: unknown[]) => holdForUsageMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findById: (...args: unknown[]) => findBoardMock(...args),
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

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: proxyTo(cardStore),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: proxyTo(eventStore),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    completeRun: (...args: unknown[]) => completeRunMock(...args),
    completeDiscoveryRun: (...args: unknown[]) =>
        completeDiscoveryRunMock(...args),
}));

// Not `importActual`: the real module reads `@/env`, which validates every variable.
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => getGithubClientMock(),
}));

const { POST } = await import("@/app/(routes)/agent/tools/[tool]/route");

const BOARD_ID = "agent-board-demo--sample-app";
const SLUG = "search-cards";
const CARD_ID = `${BOARD_ID}__${SLUG}`;
const RUN_ID = "run1";
const TWO_HOURS_MS = 7_200_000;
const SHA_LENGTH = 40;
const OVER_LABEL_MAX = 41;
const TOKEN = `kbr_${RUN_ID}_${RUN_SECRET}`;
const SHA = "a".repeat(SHA_LENGTH);
const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const config = parsed.data;

const board = {
    id: BOARD_ID,
    repository: {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
        fullName: "agent-board-demo/sample-app",
        defaultBranch: "main",
        private: false,
    },
    config,
    stageSettings: {},
};

const runRecord = (overrides: Record<string, unknown> = {}) => ({
    id: RUN_ID,
    boardId: BOARD_ID,
    cardId: CARD_ID,
    slug: SLUG,
    stageKey: "analyze",
    command: "/analyze",
    agent: "planejador-tarefa",
    model: "opus",
    effort: "high",
    maxTurns: 200,
    branch: `feat/${SLUG}`,
    status: "running",
    active: true,
    deadlineAt: "2099-01-01T00:00:00.000Z",
    cycleId: null,
    triggeredBy: { userId: "u1", login: "octo" },
    verify: null,
    verifyGate: null,
    verification: null,
    ...overrides,
});

const storedToken = (overrides: Record<string, unknown> = {}) => ({
    tokenHash: hashRunSecretForTest(RUN_SECRET),
    tokenExpiresAt: "2099-01-01T00:00:00.000Z",
    ...overrides,
});

function request(
    body: unknown,
    authorization: string | null = `Bearer ${TOKEN}`
): NextRequest {
    const headers = new Headers({ "content-type": "application/json" });
    if (authorization !== null) {
        headers.set("authorization", authorization);
    }
    return new Request("http://localhost:3002/agent/tools/x", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
    }) as unknown as NextRequest;
}

const call = (tool: string, body: unknown, authorization?: string | null) =>
    POST(request(body, authorization), { params: Promise.resolve({ tool }) });

async function errorOf(response: Response) {
    const body = (await response.json()) as { error: { code: string } };
    return { status: response.status, code: body.error.code };
}

async function dataOf<T>(response: Response): Promise<T> {
    if (response.status !== HTTP_STATUS.OK) {
        throw new Error(`expected 200, got ${response.status}`);
    }
    return ((await response.json()) as { data: T }).data;
}

const ref = { cardId: CARD_ID, stage: "analyze" };
let cards: FakeCardRepository;
let events: FakeCardEventRepository;

const agentEvents = () =>
    [...events.documents.values()].filter(
        (document) => (document.author as { kind: string }).kind === "agent"
    );

beforeEach(() => {
    for (const mock of [
        findWithTokenMock,
        listRunsByCardMock,
        listMembersMock,
        findBoardMock,
        completeRunMock,
        completeDiscoveryRunMock,
        holdForUsageMock,
        getGithubClientMock,
        storageOnMock,
        readObjectMock,
    ]) {
        mock.mockReset();
    }
    storageOnMock.mockReturnValue(false);
    listRunsByCardMock.mockResolvedValue([]);
    listMembersMock.mockResolvedValue([]);
    cards = createFakeCardRepository();
    cardStore.current = cards;
    events = createFakeCardEventRepository(cards);
    eventStore.current = events;
    cards.seed(BOARD_ID, SLUG, {
        lane: "stage",
        stageKey: "analyze",
        state: "running",
        activeRunId: RUN_ID,
    });
    cards.seed(BOARD_ID, "other-card");
    findWithTokenMock.mockResolvedValue({
        run: runRecord(),
        token: storedToken(),
    });
    findBoardMock.mockResolvedValue(board);
    completeRunMock.mockResolvedValue({ ignored: false });
    completeDiscoveryRunMock.mockResolvedValue({ ignored: false });
    getGithubClientMock.mockReturnValue(null);
});

describe("agent token", () => {
    it("refuses a call without a token, with WWW-Authenticate", async () => {
        const response = await call("get_card", { cardId: CARD_ID }, null);

        expect(await errorOf(response)).toEqual({
            status: 401,
            code: "AGENT_TOKEN_INVALID",
        });
        expect(response.headers.get("www-authenticate")).toBe("Bearer");
        expect(findWithTokenMock).not.toHaveBeenCalled();
    });

    it("refuses a token of the wrong format before reading the database", async () => {
        const response = await call(
            "get_card",
            { cardId: CARD_ID },
            "Bearer kbr_run1_short"
        );

        expect(await errorOf(response)).toEqual({
            status: 401,
            code: "AGENT_TOKEN_INVALID",
        });
        expect(findWithTokenMock).not.toHaveBeenCalled();
    });

    it("answers a missing run and a wrong secret the same way", async () => {
        findWithTokenMock.mockResolvedValueOnce(null);
        const missing = await call("get_card", { cardId: CARD_ID });
        const wrong = await call(
            "get_card",
            { cardId: CARD_ID },
            `Bearer kbr_${RUN_ID}_${"B".repeat(RUN_SECRET_LENGTH)}`
        );

        expect(await errorOf(missing)).toEqual({
            status: 401,
            code: "AGENT_TOKEN_INVALID",
        });
        expect(await errorOf(wrong)).toEqual({
            status: 401,
            code: "AGENT_TOKEN_INVALID",
        });
    });

    it("refuses a run that never got a token", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord(),
            token: { tokenHash: null, tokenExpiresAt: null },
        });

        expect(
            await errorOf(await call("get_card", { cardId: CARD_ID }))
        ).toEqual({ status: 401, code: "AGENT_TOKEN_INVALID" });
    });

    it("refuses an expired token", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord(),
            token: storedToken({ tokenExpiresAt: "2020-01-01T00:00:00.000Z" }),
        });

        expect(
            await errorOf(await call("get_card", { cardId: CARD_ID }))
        ).toEqual({ status: 401, code: "AGENT_TOKEN_EXPIRED" });
    });

    it("answers 404 when the board of the run is gone", async () => {
        findBoardMock.mockResolvedValue(null);

        expect(
            await errorOf(await call("get_card", { cardId: CARD_ID }))
        ).toEqual({ status: 404, code: "BOARD_NOT_FOUND" });
    });
});

describe("agent tools", () => {
    it("refuses an unknown tool", async () => {
        expect(
            await errorOf(await call("delete_card", { cardId: CARD_ID }))
        ).toEqual({ status: 404, code: "AGENT_TOOL_NOT_FOUND" });
    });

    it("refuses a payload outside the contract schema", async () => {
        const fiveQuestions = Array.from({ length: 5 }, () => ({
            question: "Q?",
            header: "H",
            options: [{ label: "A" }, { label: "B" }],
        }));

        expect(
            await errorOf(
                await call("ask", { ...ref, questions: fiveQuestions })
            )
        ).toEqual({ status: 400, code: "VALIDATION_FAILED" });
        expect(agentEvents()).toHaveLength(0);
    });

    it("refuses the token on another card", async () => {
        const response = await call("post_update", {
            cardId: `${BOARD_ID}__other-card`,
            stage: "analyze",
            markdown: "hi",
        });

        expect(await errorOf(response)).toEqual({
            status: 403,
            code: "AGENT_CARD_MISMATCH",
        });
        expect(agentEvents()).toHaveLength(0);
    });

    it("refuses the token on another stage", async () => {
        expect(
            await errorOf(
                await call("post_update", {
                    cardId: CARD_ID,
                    stage: "develop",
                    markdown: "hi",
                })
            )
        ).toEqual({ status: 403, code: "AGENT_STAGE_MISMATCH" });
    });

    it("writes post_update on the timeline with the run id", async () => {
        const data = await dataOf<{ eventId: string }>(
            await call("post_update", { ...ref, markdown: "Reading the spec" })
        );

        expect(events.documents.get(data.eventId)).toMatchObject({
            type: "update",
            markdown: "Reading the spec",
            runId: RUN_ID,
            stageKey: "analyze",
            author: { kind: "agent", name: "planejador-tarefa" },
        });
    });

    it("opens the card's pending ask on ask", async () => {
        const data = await dataOf<{ eventId: string }>(
            await call("ask", {
                ...ref,
                questions: [
                    {
                        question: "Header or OAuth?",
                        header: "Auth",
                        options: [{ label: "Header" }, { label: "OAuth" }],
                        recommended: 0,
                    },
                ],
            })
        );

        expect(cards.documents.get(CARD_ID)?.pendingAsk).toEqual({
            eventId: data.eventId,
            stageKey: "analyze",
            count: 1,
        });
        expect(events.documents.get(data.eventId)?.runId).toBe(RUN_ID);
    });

    it("refuses an ask once the card runs another run, without opening it", async () => {
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            activeRunId: "run2",
        });

        expect(
            await errorOf(
                await call("ask", {
                    ...ref,
                    questions: [
                        {
                            question: "Header or OAuth?",
                            header: "Auth",
                            options: [{ label: "Header" }, { label: "OAuth" }],
                        },
                    ],
                })
            )
        ).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "AGENT_RUN_CLOSED",
        });
        expect(cards.documents.get(CARD_ID)?.pendingAsk ?? null).toBeNull();
        expect(agentEvents()).toHaveLength(0);
    });

    it("refuses an artifact path that leaves the repository", async () => {
        expect(
            await errorOf(
                await call("attach_artifact", {
                    ...ref,
                    path: "../secrets.md",
                    commitSha: SHA,
                })
            )
        ).toEqual({ status: 422, code: "CARD_ARTIFACT_PATH_INVALID" });
        await dataOf(
            await call("attach_artifact", {
                ...ref,
                path: "docs/x.md",
                commitSha: SHA,
            })
        );
        expect(agentEvents()).toHaveLength(1);
    });

    it("stores the trimmed summary of an artifact and refuses one over 280 characters", async () => {
        const refused = await call("attach_artifact", {
            ...ref,
            path: "docs/x.md",
            commitSha: SHA,
            summary: "s".repeat(MAX_ARTIFACT_SUMMARY + 1),
        });
        expect((await errorOf(refused)).code).toBe("VALIDATION_FAILED");
        expect(agentEvents()).toHaveLength(0);

        await dataOf(
            await call("attach_artifact", {
                ...ref,
                path: "docs/x.md",
                commitSha: SHA,
                summary: "  Plan with **bold** and <b>tags</b>  ",
            })
        );
        expect(agentEvents()[0]?.artifact).toMatchObject({
            summary: "Plan with **bold** and <b>tags</b>",
        });
    });

    it("records the report, then lets completeRun decide, once", async () => {
        const data = await dataOf<{ ignored: boolean }>(
            await call("complete_stage", {
                ...ref,
                outcome: "success",
                summary: "### Análise — plano pronto",
            })
        );

        expect(data).toEqual({ ignored: false });
        expect(completeRunMock).toHaveBeenCalledTimes(1);
        expect(completeRunMock).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: RUN_ID,
                outcome: "success",
                endReason: "agent",
                board,
            })
        );
        expect(agentEvents()).toMatchObject([
            { type: "report", outcome: "success", runId: RUN_ID },
        ]);
        expect(cards.documents.get(CARD_ID)).toMatchObject({
            lane: "stage",
            stageKey: "analyze",
            state: "running",
        });
    });

    it("passes the checks report and the run trigger to completeRun", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ trigger: "pr_checks" }),
            token: storedToken(),
        });
        const checksReport = {
            pushed: false,
            unfixable: [
                {
                    check: "Vercel – app",
                    reason: "Limite de builds do plano",
                    action: "Esperar a renovação da cota",
                },
            ],
        };

        await call("complete_stage", {
            ...ref,
            outcome: "needs_input",
            summary: "### Checks — nada corrigível",
            checksReport,
        });

        expect(completeRunMock).toHaveBeenCalledWith(
            expect.objectContaining({
                outcome: "needs_input",
                trigger: "pr_checks",
                checksReport,
            })
        );
    });

    it.each([
        [
            "an item without reason",
            { pushed: false, unfixable: [{ check: "ci", action: "x" }] },
        ],
        [
            "more than 20 items",
            {
                pushed: false,
                unfixable: Array.from({ length: 21 }, (_, index) => ({
                    check: `c${index}`,
                    reason: "r",
                    action: "a",
                })),
            },
        ],
    ])(
        "refuses a checks report with %s, without closing the run",
        async (_name, checksReport) => {
            const response = await call("complete_stage", {
                ...ref,
                outcome: "needs_input",
                summary: "### Checks",
                checksReport,
            });

            expect(await errorOf(response)).toMatchObject({
                status: HTTP_STATUS.BAD_REQUEST,
                code: "VALIDATION_FAILED",
            });
            expect(completeRunMock).not.toHaveBeenCalled();
        }
    );

    it("refuses ask in a cycle run, without writing a question", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ cycleId: "cycle1" }),
            token: storedToken(),
        });

        expect(
            await errorOf(
                await call("ask", {
                    ...ref,
                    questions: [
                        {
                            question: "Header or OAuth?",
                            header: "Auth",
                            options: [{ label: "Header" }, { label: "OAuth" }],
                        },
                    ],
                })
            )
        ).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "AGENT_ASK_IN_CYCLE",
        });
        expect(agentEvents()).toHaveLength(0);
        expect(cards.documents.get(CARD_ID)?.pendingAsk ?? null).toBeNull();
    });

    it("tells a turn limit from other failures by the runner exit", async () => {
        await call("complete_stage", {
            ...ref,
            outcome: "failed",
            summary: "### Falha",
            runnerExit: "turn_limit",
        });
        expect(completeRunMock).toHaveBeenLastCalledWith(
            expect.objectContaining({
                outcome: "failed",
                endReason: "turn_limit",
            })
        );

        await call("complete_stage", {
            ...ref,
            outcome: "failed",
            summary: "### Falha",
            runnerExit: "error",
        });
        expect(completeRunMock).toHaveBeenLastCalledWith(
            expect.objectContaining({ endReason: "agent" })
        );
    });

    it("keeps the CLI error only of a broken session the runner closed", async () => {
        const report = async (extra: Record<string, unknown>) => {
            await call("complete_stage", {
                ...ref,
                outcome: "failed",
                summary: "### Falha",
                cliError: "server_error",
                ...extra,
            });
            return completeRunMock.mock.lastCall?.[0].cliError;
        };

        expect(await report({ runnerExit: "error" })).toBe("server_error");
        expect(await report({ runnerExit: "turn_limit" })).toBeNull();
        expect(await report({})).toBeNull();
        expect(
            await report({ runnerExit: "error", outcome: "success" })
        ).toBeNull();
    });

    it("holds the person's runners and closes the run as usage limited, with the reset time", async () => {
        const resetAt = new Date(Date.now() + TWO_HOURS_MS).toISOString();
        await call("complete_stage", {
            ...ref,
            outcome: "failed",
            summary: "### Limite",
            runnerExit: "usage_limited",
            usageResetAt: resetAt,
        });

        expect(holdForUsageMock).toHaveBeenCalledTimes(1);
        expect(holdForUsageMock.mock.calls[0]?.[0]).toBe("u1");
        expect(
            (holdForUsageMock.mock.calls[0]?.[1] as Date).getTime()
        ).toBeGreaterThan(Date.parse(resetAt));
        expect(completeRunMock).toHaveBeenLastCalledWith(
            expect.objectContaining({
                endReason: "usage_limited",
                usageResetAt: resetAt,
            })
        );
    });

    it("does not hold any runner for other exits", async () => {
        await call("complete_stage", {
            ...ref,
            outcome: "failed",
            summary: "### Falha",
            runnerExit: "error",
        });

        expect(holdForUsageMock).not.toHaveBeenCalled();
    });

    it("hands the stage result to completeRun, trimmed, and none when absent", async () => {
        await call("complete_stage", {
            ...ref,
            outcome: "success",
            summary: "### Triagem",
            result: { label: "  Reprovada · 23/35 ", tone: "negative" },
        });
        expect(completeRunMock).toHaveBeenLastCalledWith(
            expect.objectContaining({
                stageResult: { label: "Reprovada · 23/35", tone: "negative" },
            })
        );

        await call("complete_stage", {
            ...ref,
            outcome: "success",
            summary: "### Triagem",
        });
        expect(completeRunMock.mock.lastCall?.[0].stageResult).toBeUndefined();
    });

    it("refuses a result label over 40 characters without closing the stage", async () => {
        const response = await call("complete_stage", {
            ...ref,
            outcome: "success",
            summary: "### Triagem",
            result: { label: "a".repeat(OVER_LABEL_MAX), tone: "neutral" },
        });

        expect(await errorOf(response)).toMatchObject({
            status: HTTP_STATUS.BAD_REQUEST,
            code: "VALIDATION_FAILED",
        });
        expect(completeRunMock).not.toHaveBeenCalled();
    });

    it("refuses a reset time that is not an ISO instant", async () => {
        const response = await call("complete_stage", {
            ...ref,
            outcome: "failed",
            summary: "### Limite",
            runnerExit: "usage_limited",
            usageResetAt: "3:45pm",
        });

        expect(await errorOf(response)).toMatchObject({
            status: HTTP_STATUS.BAD_REQUEST,
            code: "VALIDATION_FAILED",
        });
        expect(completeRunMock).not.toHaveBeenCalled();
    });

    it("records a job the runner refused as an outdated runner, with the report", async () => {
        await call("complete_stage", {
            ...ref,
            outcome: "failed",
            summary: "### Recusada pelo runner",
            runnerExit: "rejected",
        });

        expect(completeRunMock).toHaveBeenLastCalledWith(
            expect.objectContaining({
                endReason: "runner_outdated",
                summary: "### Recusada pelo runner",
            })
        );
    });

    it("stores the decisions of complete_stage and the cycle on the report", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ cycleId: "cycle1" }),
            token: storedToken(),
        });
        const decisions = [
            {
                decision: "Busca só pelo título.",
                rule: "spec",
                product: true,
            },
        ];

        await dataOf(
            await call("complete_stage", {
                ...ref,
                outcome: "success",
                summary: "### Análise — plano pronto",
                decisions,
            })
        );

        expect(agentEvents()).toMatchObject([
            { type: "report", decisions, cycleId: "cycle1" },
        ]);
    });

    it("stores infraPending on the report and refuses more than 10 items", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ cycleId: "cycle1" }),
            token: storedToken(),
        });
        const infraPending = ["Publicar a regra do Firestore."];
        const input = {
            ...ref,
            outcome: "success",
            summary: "### Análise — plano pronto",
        };

        await dataOf(await call("complete_stage", { ...input, infraPending }));
        expect(agentEvents()).toMatchObject([{ type: "report", infraPending }]);

        const refused = await call("complete_stage", {
            ...input,
            infraPending: Array.from(
                { length: MAX_INFRA_PENDING + 1 },
                () => "x"
            ),
        });
        expect(refused.status).toBe(HTTP_STATUS.BAD_REQUEST);
    });

    it("stores suggestions on the report and refuses more than 5", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ cycleId: "cycle1" }),
            token: storedToken(),
        });
        const suggestions = [
            { title: "Fix the toast", body: "Called twice in members." },
            { title: "Add a test", body: "No test covers the guard." },
        ];
        const input = {
            ...ref,
            outcome: "success",
            summary: "### Análise — plano pronto",
        };

        await dataOf(await call("complete_stage", { ...input, suggestions }));
        expect(agentEvents()).toMatchObject([{ type: "report", suggestions }]);

        const refused = await call("complete_stage", {
            ...input,
            suggestions: Array.from({ length: 6 }, () => suggestions[0]),
        });
        expect(refused.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorOf(refused)).toEqual({
            status: HTTP_STATUS.BAD_REQUEST,
            code: "VALIDATION_FAILED",
        });
    });

    it("closes the stage even with a malformed unpushedWork, storing none", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord(),
            token: storedToken(),
        });

        await dataOf(
            await call("complete_stage", {
                ...ref,
                outcome: "success",
                summary: "### Develop",
                unpushedWork: { state: "lost" },
            })
        );

        expect(agentEvents()).toMatchObject([
            { type: "report", unpushedWork: null },
        ]);
    });

    it("ignores complete_stage once the run is closed, without a second report", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ active: false, status: "finished" }),
            token: storedToken(),
        });

        const data = await dataOf<{ ignored: boolean }>(
            await call("complete_stage", {
                ...ref,
                outcome: "success",
                summary: "again",
            })
        );

        expect(data).toEqual({ ignored: true });
        expect(completeRunMock).not.toHaveBeenCalled();
        expect(agentEvents()).toHaveLength(0);
    });

    it("refuses every other tool once the run is closed", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ active: false, status: "stopped" }),
            token: storedToken(),
        });

        expect(
            await errorOf(await call("post_update", { ...ref, markdown: "x" }))
        ).toEqual({ status: 409, code: "AGENT_RUN_CLOSED" });
        expect(
            await errorOf(await call("get_card", { cardId: CARD_ID }))
        ).toEqual({ status: 409, code: "AGENT_RUN_CLOSED" });
    });

    it("answers 404 to create_card, which is not in the contract", async () => {
        expect(
            await errorOf(
                await call("create_card", {
                    boardId: BOARD_ID,
                    title: "Epic part",
                    specMarkdown: "# Spec",
                })
            )
        ).toEqual({ status: 404, code: "AGENT_TOOL_NOT_FOUND" });
    });
});

describe("complete_stage with the discarded outcome", () => {
    const withDiscardConfig = (discard: Record<string, unknown>) => {
        const result = parseBoardConfig({
            ...SAMPLE_BOARD_CONFIGS.valid,
            discard,
        });
        if (!result.success) {
            throw new Error("sample config is invalid");
        }
        findBoardMock.mockResolvedValue({ ...board, config: result.data });
        return { ...board, config: result.data };
    };
    const discarded = {
        ...ref,
        outcome: "discarded",
        summary: "Nota 3 na Triagem.\n\nO resto.",
    };

    it("hands the outcome to completeRun when the board lets the agent discard", async () => {
        withDiscardConfig({ byAgent: true });

        const data = await dataOf<{ ignored: boolean }>(
            await call("complete_stage", discarded)
        );

        expect(data).toEqual({ ignored: false });
        expect(completeRunMock).toHaveBeenCalledTimes(1);
        expect(completeRunMock).toHaveBeenCalledWith(
            expect.objectContaining({
                outcome: "discarded",
                summary: discarded.summary,
            })
        );
        expect(completeRunMock.mock.calls[0][0].noRetry).toBeUndefined();
    });

    it("does not pass the result of a refused discard to completeRun", async () => {
        await call("complete_stage", {
            ...discarded,
            result: { label: "Nota 3", tone: "negative" },
        });

        expect(completeRunMock).toHaveBeenCalledTimes(1);
        expect(completeRunMock.mock.calls[0][0].stageResult).toBeUndefined();
    });

    it("refuses with 403, reports a failure with the board's note and closes without a retry", async () => {
        const response = await call("complete_stage", discarded);

        expect(await errorOf(response)).toEqual({
            status: 403,
            code: "AGENT_DISCARD_NOT_ALLOWED",
        });
        expect(completeRunMock).toHaveBeenCalledTimes(1);
        expect(completeRunMock).toHaveBeenCalledWith(
            expect.objectContaining({
                outcome: "failed",
                endReason: "agent",
                noRetry: true,
            })
        );
        expect(agentEvents()).toMatchObject([
            {
                type: "report",
                outcome: "failed",
                markdown: expect.stringContaining("discard.byAgent"),
            },
        ]);
    });

    it("refuses a spec draft run even when the board allows it", async () => {
        withDiscardConfig({ byAgent: true });
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ stageKey: "spec" }),
            token: storedToken(),
        });

        const response = await call("complete_stage", {
            ...discarded,
            stage: "spec",
        });

        expect((await errorOf(response)).code).toBe(
            "AGENT_DISCARD_NOT_ALLOWED"
        );
    });

    it("refuses a card with an open pull request outside the record stage", async () => {
        withDiscardConfig({ byAgent: true, via: "analyze" });
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            stageKey: "develop",
            pullRequest: { state: "open", number: 3 },
        });
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ stageKey: "develop" }),
            token: storedToken(),
        });

        const response = await call("complete_stage", {
            ...discarded,
            stage: "develop",
        });

        expect(await errorOf(response)).toEqual({
            status: 409,
            code: "CARD_HAS_OPEN_PULL_REQUEST",
        });
        expect(completeRunMock).toHaveBeenCalledWith(
            expect.objectContaining({ outcome: "failed", noRetry: true })
        );
    });
});

describe("complete_stage of a spec writing round", () => {
    const SPEC_PATH = `specs/features/${SLUG}.md`;
    const BRANCH = `feat/${SLUG}`;
    const finished = {
        cardId: CARD_ID,
        stage: "spec",
        outcome: "success",
        summary: "Rascunho escrito.",
    };
    const readFileMock = vi.fn();
    const draftOnBranch = (content: string | null) => {
        readFileMock.mockResolvedValue(
            content === null ? null : { content, sha: "blob1" }
        );
    };

    beforeEach(() => {
        readFileMock.mockReset();
        getGithubClientMock.mockReturnValue({ readFile: readFileMock });
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            lane: "drafts",
            stageKey: "spec",
            spec: { path: SPEC_PATH, sha: "", status: "", ref: BRANCH },
        });
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ stageKey: "spec" }),
            token: storedToken(),
        });
    });

    it("closes the round when the draft on the card branch can be approved", async () => {
        draftOnBranch(`---\nid: ${SLUG}\nstatus: proposed\n---\n# Busca\n`);

        const data = await dataOf<{ ignored: boolean }>(
            await call("complete_stage", finished)
        );

        expect(data).toEqual({ ignored: false });
        expect(readFileMock).toHaveBeenCalledWith(
            board.repository,
            SPEC_PATH,
            BRANCH
        );
        expect(completeRunMock).toHaveBeenCalledTimes(1);
    });

    it("refuses a header that is not valid YAML, with the line, and keeps the run open", async () => {
        draftOnBranch(
            `---\nid: ${SLUG}\nstatus: proposed\nresumo: Busca de cards. Risco principal: o índice.\n---\n`
        );

        const response = await call("complete_stage", finished);

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await response.json()).toEqual({
            error: {
                code: "AGENT_SPEC_DRAFT_INVALID",
                detail: {
                    path: SPEC_PATH,
                    ref: BRANCH,
                    reason: "yaml_invalid",
                    line: 4,
                    message: expect.any(String),
                },
            },
        });
        expect(completeRunMock).not.toHaveBeenCalled();
        expect(agentEvents()).toEqual([]);
    });

    it("refuses another id with the one it expected", async () => {
        draftOnBranch("---\nid: card-search\nstatus: proposed\n---\n");

        const body = (await (
            await call("complete_stage", finished)
        ).json()) as {
            error: { code: string; detail: Record<string, unknown> };
        };

        expect(body.error.code).toBe("AGENT_SPEC_DRAFT_INVALID");
        expect(body.error.detail).toMatchObject({
            reason: "id_mismatch",
            id: "card-search",
            expected: SLUG,
        });
    });

    it("refuses a draft that is not on the card branch", async () => {
        draftOnBranch(null);

        expect(await errorOf(await call("complete_stage", finished))).toEqual({
            status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
            code: "AGENT_SPEC_DRAFT_MISSING",
        });
        expect(completeRunMock).not.toHaveBeenCalled();
    });

    it("does not read the draft when the round does not succeed", async () => {
        draftOnBranch("# Sem cabeçalho\n");

        await dataOf(
            await call("complete_stage", { ...finished, outcome: "failed" })
        );

        expect(readFileMock).not.toHaveBeenCalled();
        expect(completeRunMock).toHaveBeenCalledTimes(1);
    });

    describe("with a split", () => {
        const part = (slug: string, dependsOn: string[] = []) => ({
            slug,
            title: slug,
            summary: "summary",
            request: "request",
            dependsOn,
        });
        const split = [part("invite-link"), part("roles", ["invite-link"])];
        const answered = () =>
            events.seed({
                boardId: BOARD_ID,
                cardId: CARD_ID,
                stageKey: "spec",
                lane: "drafts",
                type: "answer",
                author: { kind: "person", userId: "u1", login: "octo" },
            });

        it("closes without reading a spec file and hands the parts over", async () => {
            answered();

            await dataOf(await call("complete_stage", { ...finished, split }));

            expect(readFileMock).not.toHaveBeenCalled();
            expect(completeRunMock).toHaveBeenCalledWith(
                expect.objectContaining({ split })
            );
        });

        it("clears an earlier proposal when the round writes a spec", async () => {
            draftOnBranch(`---\nid: ${SLUG}\nstatus: proposed\n---\n`);

            await dataOf(await call("complete_stage", finished));

            expect(completeRunMock).toHaveBeenCalledWith(
                expect.objectContaining({ split: null })
            );
        });

        it("needs a question somebody answered", async () => {
            expect(
                await errorOf(
                    await call("complete_stage", { ...finished, split })
                )
            ).toEqual({
                status: HTTP_STATUS.CONFLICT,
                code: "AGENT_SPLIT_NOT_CONFIRMED",
            });
            expect(completeRunMock).not.toHaveBeenCalled();
            expect(agentEvents()).toEqual([]);
        });

        it.each([
            [{ outcome: "failed" }, {}, "outcome"],
            [{}, { cycleId: "c1" }, "cycle"],
        ])("is not allowed with %o %o", async (body, run, reason) => {
            answered();
            findWithTokenMock.mockResolvedValue({
                run: runRecord({ stageKey: "spec", ...run }),
                token: storedToken(),
            });

            const response = await call("complete_stage", {
                ...finished,
                ...body,
                split,
            });

            expect(await response.json()).toEqual({
                error: {
                    code: "AGENT_SPLIT_NOT_ALLOWED",
                    detail: { reason },
                },
            });
            expect(completeRunMock).not.toHaveBeenCalled();
        });

        it.each([
            ["stage", { stageKey: "analyze" }, {}],
            [
                "unrefined_proposal",
                { stageKey: "spec" },
                {
                    request: {
                        text: "Pedido",
                        proposal: {
                            discoveryId: "d1",
                            proposalId: "p1",
                            refine: false,
                        },
                    },
                },
            ],
        ])("is not allowed, with reason %s", async (reason, run, card) => {
            answered();
            cards.documents.set(CARD_ID, {
                ...cards.documents.get(CARD_ID),
                ...card,
            });
            findWithTokenMock.mockResolvedValue({
                run: runRecord(run),
                token: storedToken(),
            });

            const response = await call("complete_stage", {
                ...finished,
                stage: run.stageKey,
                split,
            });

            expect(await response.json()).toEqual({
                error: {
                    code: "AGENT_SPLIT_NOT_ALLOWED",
                    detail: { reason },
                },
            });
            expect(completeRunMock).not.toHaveBeenCalled();
        });

        it("refuses one part or seven parts and keeps the run open", async () => {
            answered();
            const seven = Array.from({ length: 7 }, (_, index) =>
                part(`part-${index}`)
            );

            for (const parts of [[part("a")], seven]) {
                expect(
                    await errorOf(
                        await call("complete_stage", {
                            ...finished,
                            split: parts,
                        })
                    )
                ).toEqual({
                    status: HTTP_STATUS.BAD_REQUEST,
                    code: "VALIDATION_FAILED",
                });
            }
            expect(completeRunMock).not.toHaveBeenCalled();
        });

        it("tells the agent of a part only the dependencies still on the board", async () => {
            cards.seed(BOARD_ID, "invite-link", { lane: "drafts" });
            cards.seed(BOARD_ID, "dropped", { lane: "discarded" });
            cards.seed(BOARD_ID, "removed", { deletedAt: new Date() });
            cards.seed("another-board", "foreign", { lane: "drafts" });
            cards.documents.set(CARD_ID, {
                ...cards.documents.get(CARD_ID),
                request: {
                    text: "Papéis",
                    split: {
                        cardSlug: "big",
                        cardTitle: "Big",
                        part: 2,
                        total: 2,
                        dependsOn: [
                            { slug: "invite-link", title: "Link" },
                            { slug: "dropped", title: "Dropped" },
                            { slug: "removed", title: "Removed" },
                            { slug: "foreign", title: "Foreign" },
                        ],
                        missing: ["Auditoria"],
                    },
                },
            });

            const data = await dataOf<{
                request: { split: unknown } | null;
            }>(await call("get_card", { cardId: CARD_ID }));

            expect(data.request?.split).toEqual({
                cardSlug: "big",
                cardTitle: "Big",
                part: 2,
                total: 2,
                dependsOn: [{ slug: "invite-link", title: "Link" }],
                missing: ["Auditoria"],
            });
        });

        it("refuses a dependency on a later part", async () => {
            const response = await call("complete_stage", {
                ...finished,
                split: [part("a", ["b"]), part("b")],
            });

            expect(await errorOf(response)).toEqual({
                status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
                code: "AGENT_SPLIT_INVALID",
            });
        });

        it("asks the spec of a part for its live dependencies", async () => {
            cards.seed(BOARD_ID, "invite-link", { lane: "drafts" });
            cards.seed(BOARD_ID, "dropped", { lane: "discarded" });
            cards.documents.set(CARD_ID, {
                ...cards.documents.get(CARD_ID),
                request: {
                    text: "Papéis",
                    split: {
                        cardSlug: "big",
                        cardTitle: "Big",
                        part: 3,
                        total: 3,
                        dependsOn: [
                            { slug: "invite-link", title: "Link" },
                            { slug: "dropped", title: "Dropped" },
                        ],
                        missing: [],
                    },
                },
            });
            draftOnBranch(`---\nid: ${SLUG}\nstatus: proposed\n---\n`);

            const response = await call("complete_stage", finished);

            expect(await response.json()).toEqual({
                error: {
                    code: "AGENT_SPEC_DRAFT_INVALID",
                    detail: {
                        path: SPEC_PATH,
                        ref: BRANCH,
                        reason: "depends_on_missing",
                        slugs: ["invite-link"],
                    },
                },
            });
        });
    });

    it("closes the round when GitHub cannot be read, leaving the check to the approval", async () => {
        readFileMock.mockRejectedValue(new Error("boom"));

        await dataOf(await call("complete_stage", finished));

        expect(completeRunMock).toHaveBeenCalledTimes(1);
    });

    it("does not read the spec when another stage succeeds", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord(),
            token: storedToken(),
        });

        await dataOf(
            await call("complete_stage", {
                ...ref,
                outcome: "success",
                summary: "ok",
            })
        );

        expect(readFileMock).not.toHaveBeenCalled();
    });
});

describe("get_card", () => {
    it("reads the card without GitHub, with the answers paired and the artifacts", async () => {
        const question = events.seed({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: "analyze",
            lane: "stage",
            type: "question",
            author: { kind: "agent", name: "planejador-tarefa" },
            questions: [
                {
                    question: "Header?",
                    header: "Auth",
                    options: [{ label: "Header" }, { label: "OAuth" }],
                },
            ],
        });
        const answers = [
            {
                question: "Header?",
                header: "Auth",
                choice: { kind: "option" as const, option: 0, label: "Header" },
            },
        ];
        events.seed({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: "analyze",
            lane: "stage",
            type: "answer",
            author: { kind: "person", userId: "p1", login: "octo" },
            answers,
            questionEventId: question,
        });
        events.seed({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: "analyze",
            lane: "stage",
            type: "artifact",
            author: { kind: "agent", name: "planejador-tarefa" },
            artifact: {
                kind: "file",
                path: "docs/plan.md",
                commitSha: SHA,
                summary: null,
            },
        });
        events.seed({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: "analyze",
            lane: "stage",
            type: "artifact",
            author: { kind: "agent", name: "planejador-tarefa" },
            artifact: { kind: "image", contentType: "image/png", label: null },
        });

        const view = await dataOf<Record<string, unknown>>(
            await call("get_card", { cardId: CARD_ID })
        );

        expect(view).toMatchObject({
            card: { id: CARD_ID, slug: SLUG, branch: `feat/${SLUG}` },
            run: { id: RUN_ID, stageKey: "analyze", command: "/analyze" },
            repository: {
                owner: "agent-board-demo",
                name: "sample-app",
                baseBranch: config.baseBranch,
            },
            spec: {
                path: `specs/features/${SLUG}.md`,
                sha: null,
                content: null,
            },
            answers: [
                { questionEventId: question, stageKey: "analyze", answers },
            ],
            artifacts: [{ path: "docs/plan.md", commitSha: SHA }],
            pullRequest: null,
        });
        expect(JSON.stringify(view)).not.toContain(RUN_SECRET);
    });

    it("hands the run request and the comments of who can trigger a stage over as feedback", async () => {
        const seedComment = (
            markdown: string,
            runId: string | null,
            userId = "p-owner"
        ) =>
            events.seed({
                boardId: BOARD_ID,
                cardId: CARD_ID,
                stageKey: "analyze",
                lane: "stage",
                type: "comment",
                author: { kind: "person", userId, login: userId },
                markdown,
                runId,
            });
        const member = (userId: string, role: string) => ({
            userId,
            role,
            status: "active",
            effectiveRole: role,
            deletedAt: null,
        });
        listMembersMock.mockResolvedValue([
            member("p-owner", "owner"),
            member("p-viewer", "viewer"),
        ]);
        const comment = seedComment("The plan mixes two things.", null);
        seedComment("Rewrite it all.", null, "p-viewer");
        const runRequest = seedComment("Split into two slices.", RUN_ID);
        listRunsByCardMock.mockResolvedValue([
            {
                id: RUN_ID,
                stageKey: "analyze",
                trigger: "rerun",
                queuedAt: "2999-01-01T00:00:00.000Z",
                finishedAt: null,
            },
        ]);

        const view = await dataOf<{
            feedback: {
                request: { eventId: string; text: string } | null;
                comments: { eventId: string }[];
                since: string | null;
            };
        }>(await call("get_card", { cardId: CARD_ID }));

        expect(view.feedback.request).toMatchObject({
            eventId: runRequest,
            text: "Split into two slices.",
        });
        expect(view.feedback.comments.map((item) => item.eventId)).toEqual([
            comment,
        ]);
        expect(view.feedback.since).toBeNull();
    });

    it("shows the board approval on get_card, without the person's id", async () => {
        const without = await dataOf<{ card: { specApproval: unknown } }>(
            await call("get_card", { cardId: CARD_ID })
        );
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            specApproval: {
                userId: "p-owner",
                login: "octo",
                at: new Date("2026-11-28T20:40:00.000Z"),
                sha: "a1b2c3",
            },
        });

        const approved = await dataOf<{ card: { specApproval: unknown } }>(
            await call("get_card", { cardId: CARD_ID })
        );

        expect(without.card.specApproval).toBeNull();
        expect(approved.card.specApproval).toEqual({
            login: "octo",
            at: "2026-11-28T20:40:00.000Z",
            sha: "a1b2c3",
        });
    });

    it("shows the card's pull request on get_card, without who runs the comments", async () => {
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            pullRequest: {
                number: 12,
                url: "https://github.com/agent-board-demo/sample-app/pull/12",
                title: "Busca",
                draft: true,
                state: "open",
                headRef: `feat/${SLUG}`,
                baseRef: "main",
                openedAt: new Date("2026-11-27T10:00:00.000Z"),
                dispatchAs: { userId: "p-secret-id", login: "octo" },
            },
        });

        const view = await dataOf<Record<string, unknown>>(
            await call("get_card", { cardId: CARD_ID })
        );

        expect(view.pullRequest).toEqual({
            number: 12,
            url: "https://github.com/agent-board-demo/sample-app/pull/12",
            draft: true,
            state: "open",
            headSha: null,
            failedChecks: [],
        });
        expect(JSON.stringify(view)).not.toContain("p-secret-id");
    });

    it("lists the failed checks of the current head on get_card, and nothing else about them", async () => {
        const check = (conclusion: string, headSha: string, app: string) => ({
            app,
            name: app,
            conclusion,
            headSha,
            at: new Date("2026-11-27T10:00:00.000Z"),
        });
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            pullRequest: {
                number: 12,
                url: "https://github.com/agent-board-demo/sample-app/pull/12",
                title: "Busca",
                draft: true,
                state: "open",
                headRef: `feat/${SLUG}`,
                baseRef: "main",
                headSha: "sha-2",
                openedAt: new Date("2026-11-27T10:00:00.000Z"),
                dispatchAs: { userId: "p-owner", login: "octo" },
                checks: [
                    check("failure", "sha-2", "ci"),
                    check("success", "sha-2", "lint"),
                    check("failure", "sha-1", "stale"),
                    check("cancelled", "sha-2", "docs"),
                    {
                        ...check("failure", "sha-2", "Vercel – app"),
                        source: "status",
                        description: "Rate limited",
                    },
                ],
            },
        });

        const view = await dataOf<{
            pullRequest: { headSha: string; failedChecks: unknown[] };
        }>(await call("get_card", { cardId: CARD_ID }));

        expect(view.pullRequest.headSha).toBe("sha-2");
        expect(view.pullRequest.failedChecks).toEqual([
            {
                app: "ci",
                name: "ci",
                conclusion: "failure",
                headSha: "sha-2",
                source: "suite",
                description: null,
            },
            {
                app: "Vercel – app",
                name: "Vercel – app",
                conclusion: "failure",
                headSha: "sha-2",
                source: "status",
                description: "Rate limited",
            },
        ]);
    });

    it("returns the spec body from GitHub without its frontmatter", async () => {
        getGithubClientMock.mockReturnValue({
            readFile: () =>
                Promise.resolve({
                    content: "---\nstatus: approved\n---\n# Search cards\n",
                    sha: "blob1",
                }),
        });

        const view = await dataOf<{ spec: { sha: string; content: string } }>(
            await call("get_card", { cardId: CARD_ID })
        );

        expect(view.spec.sha).toBe("blob1");
        expect(view.spec.content).toContain("# Search cards");
        expect(view.spec.content).not.toContain("status: approved");
    });

    it("keeps answering when GitHub fails", async () => {
        getGithubClientMock.mockReturnValue({
            readFile: () => Promise.reject(new Error("boom")),
        });

        const view = await dataOf<{ spec: { content: string | null } }>(
            await call("get_card", { cardId: CARD_ID })
        );

        expect(view.spec.content).toBeNull();
    });
});

describe("get_attachment", () => {
    const ATTACHMENT_ID = "3f0c9e1a-1b2c-4d5e-8f90-123456789abc";
    const OTHER_ID = "0a0c9e1a-1b2c-4d5e-8f90-123456789abc";
    const specRef = { cardId: CARD_ID, stage: "spec" };

    beforeEach(() => {
        cards.seed(BOARD_ID, SLUG, {
            lane: "drafts",
            stageKey: "spec",
            origin: "board",
            state: "running",
            activeRunId: RUN_ID,
            spec: {
                path: `specs/features/${SLUG}.md`,
                sha: "",
                status: "",
                ref: `feat/${SLUG}`,
            },
            request: {
                text: "Quero um alerta",
                attachments: [
                    {
                        id: ATTACHMENT_ID,
                        name: "print.png",
                        contentType: "image/png",
                        size: 3,
                        path: `uploads/u1/${ATTACHMENT_ID}.png`,
                    },
                ],
                requestedBy: { userId: "u1", login: "octo" },
                requestedAt: new Date("2026-11-27T09:00:00.000Z"),
                followup: {
                    cardSlug: "origin-card",
                    cardTitle: "Origin card",
                    eventId: "ev-origin",
                },
            },
        });
        cards.seed(BOARD_ID, "other-card", {
            request: {
                text: "x",
                attachments: [
                    {
                        id: OTHER_ID,
                        name: "other.png",
                        contentType: "image/png",
                        size: 3,
                        path: `uploads/u2/${OTHER_ID}.png`,
                    },
                ],
                requestedBy: { userId: "u2", login: "someone" },
                requestedAt: new Date("2026-11-27T09:00:00.000Z"),
            },
        });
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ stageKey: "spec", command: "/spec" }),
            token: storedToken(),
        });
        storageOnMock.mockReturnValue(true);
        readObjectMock.mockResolvedValue(Buffer.from("AQID", "base64"));
    });

    it("answers the card's own attachment in base64", async () => {
        const data = await dataOf<Record<string, unknown>>(
            await call("get_attachment", {
                ...specRef,
                attachmentId: ATTACHMENT_ID,
            })
        );

        expect(data).toEqual({
            id: ATTACHMENT_ID,
            name: "print.png",
            contentType: "image/png",
            size: 3,
            base64: "AQID",
        });
        expect(readObjectMock).toHaveBeenCalledWith(
            `uploads/u1/${ATTACHMENT_ID}.png`
        );
    });

    it("answers 404 for an attachment of another card", async () => {
        const response = await call("get_attachment", {
            ...specRef,
            attachmentId: OTHER_ID,
        });

        expect(await errorOf(response)).toEqual({
            status: 404,
            code: "AGENT_ATTACHMENT_NOT_FOUND",
        });
        expect(readObjectMock).not.toHaveBeenCalled();
    });

    it("answers 503 while storage is off", async () => {
        storageOnMock.mockReturnValue(false);

        const response = await call("get_attachment", {
            ...specRef,
            attachmentId: ATTACHMENT_ID,
        });

        expect(await errorOf(response)).toEqual({
            status: 503,
            code: "STORAGE_NOT_CONFIGURED",
        });
    });

    it("looks a comment picture up on the card of the run, never on one the agent names", async () => {
        const find = vi.spyOn(events.repository, "findAttachment");
        find.mockResolvedValueOnce({
            id: OTHER_ID,
            name: "comment.png",
            contentType: "image/png",
            size: 3,
            path: `uploads/u1/${OTHER_ID}.png`,
        } as never);

        const data = await dataOf<Record<string, unknown>>(
            await call("get_attachment", {
                ...specRef,
                attachmentId: OTHER_ID,
            })
        );

        expect(find).toHaveBeenCalledWith(CARD_ID, OTHER_ID);
        expect(data).toMatchObject({ name: "comment.png", base64: "AQID" });
        expect(data).not.toHaveProperty("path");
    });

    it("shows the request on get_card without the bucket path", async () => {
        const data = await dataOf<{
            card: { origin: string };
            spec: { ref: string };
            request: {
                attachments: Record<string, unknown>[];
                followup: Record<string, unknown> | null;
            };
        }>(await call("get_card", { cardId: CARD_ID }));

        expect(data.card.origin).toBe("board");
        expect(data.spec.ref).toBe(`feat/${SLUG}`);
        expect(data.request.attachments).toEqual([
            {
                id: ATTACHMENT_ID,
                name: "print.png",
                contentType: "image/png",
                size: 3,
            },
        ]);
        expect(data.request.followup).toEqual({
            cardSlug: "origin-card",
            cardTitle: "Origin card",
        });
    });
});

describe("complete_stage with the discarded outcome outside the card flow", () => {
    const discarded = {
        cardId: CARD_ID,
        stage: "analyze",
        outcome: "discarded",
        summary: "Nota 3 na Triagem.",
    };

    it("lets the record stage of a pending discard report discarded without discard.byAgent", async () => {
        const result = parseBoardConfig({
            ...SAMPLE_BOARD_CONFIGS.valid,
            discard: { byAgent: false, via: "analyze" },
        });
        if (!result.success) {
            throw new Error("sample config is invalid");
        }
        findBoardMock.mockResolvedValue({ ...board, config: result.data });
        cards.documents.set(CARD_ID, {
            ...cards.documents.get(CARD_ID),
            discard: {
                pending: true,
                reason: "Nota 3",
                stageKey: "analyze",
                by: { kind: "person", userId: "u1", login: "octo" },
                at: new Date("2026-01-01T00:00:00.000Z"),
            },
        });

        const data = await dataOf<{ ignored: boolean }>(
            await call("complete_stage", discarded)
        );

        expect(data).toEqual({ ignored: false });
        expect(completeRunMock).toHaveBeenCalledWith(
            expect.objectContaining({ outcome: "discarded" })
        );
        expect(completeRunMock.mock.calls[0][0].noRetry).toBeUndefined();
    });

    it("refuses discarded in a discovery run with 403 AGENT_DISCARD_NOT_ALLOWED", async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        vi.mocked(discoveryRepository.findById).mockResolvedValue({
            id: "d1",
            boardId: BOARD_ID,
            sources: ["code"],
            focus: "balanced",
            context: "",
            count: 3,
            proposals: [],
        } as never);
        findWithTokenMock.mockResolvedValue({
            run: runRecord({
                kind: "discovery",
                discoveryId: "d1",
                cardId: "",
                slug: "",
                stageKey: "spec",
                command: "/spec",
            }),
            token: storedToken(),
        });

        const response = await call("complete_stage", {
            ...discarded,
            cardId: "d1",
            stage: "spec",
        });

        expect(await errorOf(response)).toEqual({
            status: 403,
            code: "AGENT_DISCARD_NOT_ALLOWED",
        });
        expect(completeDiscoveryRunMock).toHaveBeenCalledWith(
            expect.objectContaining({ outcome: "failed" })
        );
    });
});

describe("agent guard with Firestore out of quota", () => {
    it("answers 503 FIRESTORE_QUOTA_EXCEEDED when the run read runs out of quota", async () => {
        findWithTokenMock.mockRejectedValue(firestoreQuotaError());

        const response = await call("get_card", { cardId: CARD_ID });

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.SERVICE_UNAVAILABLE,
            code: "FIRESTORE_QUOTA_EXCEEDED",
        });
    });
});

describe("agent token of a discovery run", () => {
    const DISCOVERY_ID = "d1";

    const discoveryRun = () =>
        runRecord({
            kind: "discovery",
            discoveryId: DISCOVERY_ID,
            cardId: "",
            slug: "",
            stageKey: "spec",
            command: "/spec",
        });

    beforeEach(async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        vi.mocked(discoveryRepository.findById).mockReset();
        vi.mocked(discoveryRepository.listByBoard).mockReset();
        findWithTokenMock.mockResolvedValue({
            run: discoveryRun(),
            token: storedToken(),
        });
    });

    it("answers 404 when the discovery of the run is gone", async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        vi.mocked(discoveryRepository.findById).mockResolvedValue(null);

        const response = await call("get_discovery", {
            discoveryId: DISCOVERY_ID,
        });

        expect(await errorOf(response)).toEqual({
            status: 404,
            code: "DISCOVERY_NOT_FOUND",
        });
    });

    it("answers 404 when the discovery belongs to another board", async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        vi.mocked(discoveryRepository.findById).mockResolvedValue({
            id: DISCOVERY_ID,
            boardId: "another-board",
        } as never);

        const response = await call("get_discovery", {
            discoveryId: DISCOVERY_ID,
        });

        expect(await errorOf(response)).toEqual({
            status: 404,
            code: "DISCOVERY_NOT_FOUND",
        });
    });

    it("serves get_discovery to the run's own discovery and refuses the card tools", async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        const stored = {
            id: DISCOVERY_ID,
            boardId: BOARD_ID,
            sources: ["code"],
            focus: "balanced",
            context: "",
            count: 3,
            proposals: [],
        };
        vi.mocked(discoveryRepository.findById).mockResolvedValue(
            stored as never
        );
        vi.mocked(discoveryRepository.listByBoard).mockResolvedValue([
            stored,
        ] as never);

        const view = await dataOf<{ discovery: { id: string } }>(
            await call("get_discovery", { discoveryId: DISCOVERY_ID })
        );
        const card = await call("get_card", { cardId: DISCOVERY_ID });

        expect(view.discovery.id).toBe(DISCOVERY_ID);
        expect(await errorOf(card)).toEqual({
            status: 501,
            code: "AGENT_TOOL_NOT_AVAILABLE",
        });
    });
});

describe("complete_stage of a stage with a verification", () => {
    const verify = { command: "pnpm test", timeoutMinutes: 10 };
    const failed = {
        status: "failed",
        exitCode: 1,
        durationMs: 5,
        failures: 2,
        output: "boom",
    };
    const success = {
        ...ref,
        outcome: "success",
        summary: "Feito.",
        result: { label: "Aprovada", tone: "positive" },
    };
    const gatedRun = (overrides: Record<string, unknown> = {}) =>
        findWithTokenMock.mockResolvedValue({
            run: runRecord({
                verify,
                verifyGate: "on",
                verification: null,
                ...overrides,
            }),
            token: storedToken(),
        });

    it("refuses a success the runner has not measured, writing nothing", async () => {
        gatedRun();

        expect(await errorOf(await call("complete_stage", success))).toEqual({
            status: 409,
            code: "AGENT_VERIFICATION_PENDING",
        });
        expect(agentEvents()).toHaveLength(0);
        expect(completeRunMock).not.toHaveBeenCalled();
    });

    it("accepts a measured pass and reports it beside the agent's text", async () => {
        gatedRun({
            verification: { ...failed, status: "passed", failures: 0 },
        });

        await dataOf(await call("complete_stage", success));

        expect(completeRunMock.mock.calls[0][0].outcome).toBe("success");
        expect(agentEvents()).toMatchObject([
            {
                markdown: "Feito.",
                verification: {
                    measured: true,
                    status: "passed",
                    command: "pnpm test",
                },
            },
        ]);
    });

    it("closes a stage without rework as failed, without the badge the agent sent", async () => {
        gatedRun({ verification: failed });

        await dataOf(await call("complete_stage", success));

        const [closed] = completeRunMock.mock.calls[0];
        expect(closed.outcome).toBe("failed");
        expect(closed.stageResult).toBeUndefined();
        expect(closed.summary).toContain("falhou duas vezes");
        expect(closed.summary.endsWith("Feito.")).toBe(true);
    });

    it("sends a stage with rework back", async () => {
        gatedRun({ stageKey: "review", verification: failed });
        cards.seed(BOARD_ID, SLUG, {
            lane: "stage",
            stageKey: "review",
            state: "running",
            activeRunId: RUN_ID,
        });

        await dataOf(
            await call("complete_stage", { ...success, stage: "review" })
        );

        expect(completeRunMock.mock.calls[0][0].outcome).toBe("needs_rework");
    });

    it("lets any other outcome through without a measurement", async () => {
        gatedRun();

        await dataOf(
            await call("complete_stage", { ...success, outcome: "failed" })
        );

        expect(agentEvents()).toMatchObject([
            { outcome: "failed", verification: null },
        ]);
    });

    it("says why a success was not measured", async () => {
        gatedRun({ verifyGate: "sandbox" });

        await dataOf(await call("complete_stage", success));

        expect(agentEvents()).toMatchObject([
            { verification: { measured: false, reason: "sandbox" } },
        ]);
    });
});
