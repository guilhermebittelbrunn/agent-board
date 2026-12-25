import { type BoardRole, canTriggerStages } from "@repo/kanban-contract";
import type {
    CardEventViewDTO,
    DraftSuggestionResultDTO,
} from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    createFakeCardEventRepository,
    type FakeCardEventRepository,
} from "./fakeCardEventRepository";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const {
    access,
    cardStore,
    eventStore,
    executorChoiceMock,
    githubMock,
    createDraftMock,
    triggerMock,
} = vi.hoisted(() => ({
    access: { role: "operator" as string },
    cardStore: { current: null as FakeCardRepository | null },
    eventStore: { current: null as FakeCardEventRepository | null },
    executorChoiceMock: vi.fn(),
    githubMock: vi.fn(),
    createDraftMock: vi.fn(),
    triggerMock: vi.fn(),
}));

const BOARD_ID = "b1";
const SLUG = "search-cards";
const CARD_ID = `${BOARD_ID}__${SLUG}`;

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            _capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (!canTriggerStages(access.role as BoardRole)) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: 403 }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: {
                    id: BOARD_ID,
                    config: { specAuthoring: { runners: ["local"] } },
                    repository: { owner: "o", name: "n" },
                    stageSettings: {},
                },
                profile: { id: "u1" },
                member: { login: "octo" },
            });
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
vi.mock("@/(shared)/repositories/board-activity.repository", () => ({
    boardActivityRepository: {},
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => executorChoiceMock(...args),
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => githubMock(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));
vi.mock("@/(shared)/lib/spec-draft", () => ({
    createSpecDraft: (...args: unknown[]) => createDraftMock(...args),
}));
vi.mock("@/(shared)/mappers/card.mapper", async (importOriginal) => ({
    ...(await importOriginal<
        typeof import("@/(shared)/mappers/card.mapper")
    >()),
    toCardDTO: (stored: unknown) => stored,
}));
vi.mock("@/(shared)/mappers/run.mapper", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/(shared)/mappers/run.mapper")>()),
    toRunDTO: (stored: unknown) => stored,
}));

const { POST: DRAFT } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/suggestions/draft/route"
);
const { POST: DISMISS } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/suggestions/dismiss/route"
);

const post = (body: unknown) =>
    new Request("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    }) as unknown as NextRequest;
const params = (slug = SLUG) => ({
    params: Promise.resolve({ id: BOARD_ID, slug }),
});
const errorCode = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;
const dataOf = async <T>(response: Response) =>
    ((await response.json()) as { data: T }).data;

const draftCard = { id: "b1__fix-toast", slug: "fix-toast", lane: "drafts" };
const run = { id: "r1", stageKey: "spec" };

let cards: FakeCardRepository;
let events: FakeCardEventRepository;
let reportId: string;

const draft = (body: unknown, slug = SLUG) => DRAFT(post(body), params(slug));
const dismiss = (body: unknown, slug = SLUG) =>
    DISMISS(post(body), params(slug));
const actions = () =>
    [...events.documents.values()].filter(
        (document) => document.type === "action"
    );

beforeEach(() => {
    access.role = "operator";
    for (const mock of [
        executorChoiceMock,
        githubMock,
        createDraftMock,
        triggerMock,
    ]) {
        mock.mockReset();
    }
    executorChoiceMock.mockResolvedValue({ ok: true, executor: "local" });
    githubMock.mockReturnValue({});
    createDraftMock.mockResolvedValue({ ok: true, card: draftCard });
    triggerMock.mockResolvedValue({ ok: true, card: draftCard, run });

    cards = createFakeCardRepository();
    cardStore.current = cards;
    cards.seed(BOARD_ID, SLUG, { lane: "stage", stageKey: "review" });
    events = createFakeCardEventRepository(cards);
    eventStore.current = events;
    reportId = events.seed({
        boardId: BOARD_ID,
        cardId: CARD_ID,
        stageKey: "review",
        lane: "stage",
        author: { kind: "agent", name: "revisor-codigo" },
        type: "report",
        markdown: "### Review",
        outcome: "success",
        suggestions: [
            { title: "Fix the toast", body: "Called twice in members." },
            { title: "Add a test", body: "No test covers the guard." },
        ],
    });
});

describe("POST .../suggestions/draft", () => {
    it("creates the draft from the suggestion, queues the writing and records the action", async () => {
        const response = await draft({ eventId: reportId, index: 0 });

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const data = await dataOf<DraftSuggestionResultDTO>(response);
        expect(data.card).toMatchObject({ slug: "fix-toast" });
        expect(data.run).toMatchObject({ stageKey: "spec" });
        expect(data.event).toMatchObject({
            suggestionStates: {
                0: {
                    status: "drafted",
                    byLogin: "octo",
                    draftSlug: "fix-toast",
                },
            },
        });
        expect(createDraftMock).toHaveBeenCalledWith(
            expect.objectContaining({
                text: "Fix the toast\n\nCalled twice in members.",
                title: "Fix the toast",
                attachments: [],
                followup: {
                    cardSlug: SLUG,
                    cardTitle: SLUG,
                    eventId: reportId,
                },
            })
        );
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "fix-toast",
                stageKey: "spec",
                trigger: "drag",
            })
        );
        expect(actions()).toMatchObject([
            {
                action: "suggestion_drafted",
                suggestion: { title: "Fix the toast", draftSlug: "fix-toast" },
            },
        ]);
    });

    it("creates one draft only and refuses the second call with 409", async () => {
        await draft({ eventId: reportId, index: 0 });
        const again = await draft({ eventId: reportId, index: 0 });

        expect(again.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(again)).toBe("CARD_SUGGESTION_ALREADY_DECIDED");
        expect(createDraftMock).toHaveBeenCalledTimes(1);
        expect(actions()).toHaveLength(1);
    });

    it("refuses a dismissed suggestion with 409", async () => {
        await dismiss({ eventId: reportId, index: 1 });
        const response = await draft({ eventId: reportId, index: 1 });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe(
            "CARD_SUGGESTION_ALREADY_DECIDED"
        );
        expect(createDraftMock).not.toHaveBeenCalled();
    });

    it("gives the suggestion back when the draft cannot be created", async () => {
        createDraftMock.mockResolvedValueOnce({
            ok: false,
            code: "SPEC_DRAFT_SLUG_UNAVAILABLE",
            status: HTTP_STATUS.CONFLICT,
        });

        const failed = await draft({ eventId: reportId, index: 0 });
        const retry = await draft({ eventId: reportId, index: 0 });

        expect(failed.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(failed)).toBe("SPEC_DRAFT_SLUG_UNAVAILABLE");
        expect(retry.status).toBe(HTTP_STATUS.CREATED);
        expect(actions()).toHaveLength(1);
    });

    it("answers the card with run null when the queue refuses", async () => {
        triggerMock.mockResolvedValue({ ok: false, code: "CARD_RUN_ACTIVE" });

        const response = await draft({ eventId: reportId, index: 0 });
        const data = await dataOf<DraftSuggestionResultDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(data.run).toBeNull();
        expect(data.card).toMatchObject({ slug: "fix-toast" });
    });

    it("answers 404 CARD_NOT_FOUND for an unknown card", async () => {
        const response = await draft({ eventId: reportId, index: 0 }, "nope");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
    });

    it("answers 404 CARD_SUGGESTION_NOT_FOUND for another card's report, a non-report and an index past the list", async () => {
        const otherCard = events.seed({
            boardId: BOARD_ID,
            cardId: `${BOARD_ID}__other`,
            stageKey: "review",
            lane: "stage",
            author: { kind: "agent", name: "revisor-codigo" },
            type: "report",
            markdown: "x",
            outcome: "success",
            suggestions: [{ title: "t", body: "b" }],
        });
        const update = events.seed({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: "review",
            lane: "stage",
            author: { kind: "agent", name: "revisor-codigo" },
            type: "update",
            markdown: "x",
        });
        for (const body of [
            { eventId: otherCard, index: 0 },
            { eventId: update, index: 0 },
            { eventId: reportId, index: 2 },
        ]) {
            const response = await draft(body);

            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(response)).toBe("CARD_SUGGESTION_NOT_FOUND");
        }
        expect(createDraftMock).not.toHaveBeenCalled();
    });

    it("reserves nothing without an executor", async () => {
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "no_executor",
        });

        const response = await draft({ eventId: reportId, index: 0 });
        executorChoiceMock.mockResolvedValue({ ok: true, executor: "local" });
        const retry = await draft({ eventId: reportId, index: 0 });

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("RUN_EXECUTOR_UNAVAILABLE");
        expect(retry.status).toBe(HTTP_STATUS.CREATED);
    });

    it("answers 400 for an invalid body and 403 for a viewer", async () => {
        const invalid = await draft({ eventId: reportId, index: 9 });
        access.role = "viewer";
        const viewer = await draft({ eventId: reportId, index: 0 });

        expect(invalid.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(viewer.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(createDraftMock).not.toHaveBeenCalled();
    });
});

describe("POST .../suggestions/dismiss", () => {
    it("dismisses the suggestion and records the action", async () => {
        const response = await dismiss({ eventId: reportId, index: 1 });
        const data = await dataOf<CardEventViewDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data).toMatchObject({
            suggestionStates: { 1: { status: "dismissed", byLogin: "octo" } },
        });
        expect(actions()).toMatchObject([
            {
                action: "suggestion_dismissed",
                suggestion: { title: "Add a test", draftSlug: null },
            },
        ]);
    });

    it("does not record a second action when dismissing again", async () => {
        await dismiss({ eventId: reportId, index: 1 });
        const again = await dismiss({ eventId: reportId, index: 1 });

        expect(again.status).toBe(HTTP_STATUS.OK);
        expect(actions()).toHaveLength(1);
    });

    it("refuses to dismiss a suggestion that became a draft", async () => {
        await draft({ eventId: reportId, index: 0 });
        const response = await dismiss({ eventId: reportId, index: 0 });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe(
            "CARD_SUGGESTION_ALREADY_DECIDED"
        );
    });

    it("answers 404 for an unknown card, an unknown event and an index past the list", async () => {
        const noCard = await dismiss({ eventId: reportId, index: 0 }, "nope");
        const noEvent = await dismiss({ eventId: "nope", index: 0 });
        const outOfRange = await dismiss({ eventId: reportId, index: 4 });

        expect(await errorCode(noCard)).toBe("CARD_NOT_FOUND");
        expect(await errorCode(noEvent)).toBe("CARD_SUGGESTION_NOT_FOUND");
        expect(await errorCode(outOfRange)).toBe("CARD_SUGGESTION_NOT_FOUND");
        expect(actions()).toHaveLength(0);
    });

    it("answers 400 for an invalid body and 403 for a viewer", async () => {
        const invalid = await dismiss({ index: 0 });
        access.role = "viewer";
        const viewer = await dismiss({ eventId: reportId, index: 0 });

        expect(invalid.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(viewer.status).toBe(HTTP_STATUS.FORBIDDEN);
    });
});
