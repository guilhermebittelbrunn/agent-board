import {
    MAX_ANSWER_TEXT,
    MAX_MARKDOWN,
    parseBoardConfig,
} from "@repo/kanban-contract";
import type {
    AnswerQuestionsResultDTO,
    CardEventViewDTO,
} from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    createFakeBoardMemberRepository,
    type FakeBoardMemberRepository,
} from "./fakeBoardMemberRepository";
import {
    createFakeCardEventRepository,
    type FakeCardEventRepository,
} from "./fakeCardEventRepository";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const storageState = vi.hoisted(() => ({
    on: false,
    failDeletes: false,
    object: { contentType: "image/png", size: 10 },
}));

const {
    resolveApiActorMock,
    findByReferenceIdMock,
    getGithubClientMock,
    findBoardMock,
    recordBacklogSyncMock,
    memberStore,
    cardStore,
    eventStore,
    resumeAfterAnswerMock,
} = vi.hoisted(() => ({
    resumeAfterAnswerMock: vi.fn(),
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    findBoardMock: vi.fn(),
    recordBacklogSyncMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
    cardStore: { current: null as FakeCardRepository | null },
    eventStore: { current: null as FakeCardEventRepository | null },
}));

// Not `importActual`: the real module reaches Firebase Admin through `server-only`.
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => storageState.on,
    signReadUrl: () => Promise.resolve({ url: "https://signed" }),
    readObjectMetadata: () => Promise.resolve(storageState.object),
    isAttachmentObjectPath: () => true,
    isOwnedBy: () => true,
    objectIdOf: (path: string) => path.split("/")[2]?.split(".")[0],
    deleteObjects: () =>
        storageState.failDeletes
            ? Promise.reject(new Error("bucket down"))
            : Promise.resolve(),
}));

vi.mock("@/(shared)/repositories/pending-upload.repository", () => ({
    pendingUploadRepository: { remove: () => Promise.resolve() },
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

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: proxyTo(eventStore),
}));

vi.mock("@/(shared)/repositories/board-activity.repository", () => ({
    boardActivityRepository: {},
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    resumeAfterAnswer: (...args: unknown[]) => resumeAfterAnswerMock(...args),
}));

const { GET: LIST_EVENTS } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/events/route"
);
const { POST: COMMENT } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/comments/route"
);
const { PATCH: EDIT, DELETE: REMOVE } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/events/[eventId]/route"
);
const { POST: ANSWER } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/answers/route"
);
const { POST: MARK_INFRA_PENDING } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/infra-pending/route"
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

const SLUG = "search-cards";
const NO_CONTENT = 204;
const CARD_ID = `${BOARD_ID}__${SLUG}`;
const ctxOf = (slug = SLUG) => ({ params: { id: BOARD_ID, slug } });
const eventCtx = (eventId: string, slug = SLUG) => ({
    params: { id: BOARD_ID, slug, eventId },
});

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
let events: FakeCardEventRepository;
let client: GithubClient;
let questionId: string;

const listEvents = (as: Person = "owner", slug = SLUG) =>
    LIST_EVENTS(request(as), ctxOf(slug));
const comment = (markdown: string, as: Person = "owner") =>
    COMMENT(request(as, { method: "POST", body: { markdown } }), ctxOf());
const edit = (eventId: string, markdown: string, as: Person = "owner") =>
    EDIT(
        request(as, { method: "PATCH", body: { markdown } }),
        eventCtx(eventId)
    );
const remove = (eventId: string, as: Person = "owner", slug = SLUG) =>
    REMOVE(request(as, { method: "DELETE" }), eventCtx(eventId, slug));
const answer = (body: unknown, as: Person = "owner") =>
    ANSWER(request(as, { method: "POST", body }), ctxOf());

const QUESTIONS = [
    {
        question: "A busca considera o corpo da spec?",
        header: "Escopo",
        options: [{ label: "Só o título" }, { label: "Título e corpo" }],
        recommended: 0,
    },
    {
        question: "Qual atalho abre a busca?",
        header: "Atalho",
        options: [{ label: "Ctrl+K" }, { label: "/" }],
    },
];
const VALID_ANSWERS = [
    { kind: "option", option: 1 },
    { kind: "text", text: "Usar o atalho /" },
];
const stageEvent = {
    boardId: BOARD_ID,
    cardId: CARD_ID,
    stageKey: "analyze",
    lane: "stage" as const,
    author: { kind: "agent" as const, name: "planejador-tarefa" },
};
const cardPosition = () => {
    const stored = cards.documents.get(CARD_ID) as Record<string, unknown>;
    return {
        lane: stored.lane,
        stageKey: stored.stageKey,
        state: stored.state,
    };
};

beforeEach(() => {
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        getGithubClientMock,
        findBoardMock,
        recordBacklogSyncMock,
        resumeAfterAnswerMock,
    ]) {
        mock.mockReset();
    }
    resumeAfterAnswerMock.mockResolvedValue(undefined);
    Object.assign(storageState, {
        on: false,
        failDeletes: false,
        object: { contentType: "image/png", size: 10 },
    });
    client = createGithubFakeClient(createGithubPermissionCache());
    getGithubClientMock.mockImplementation(() => client);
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
    cards.seed(BOARD_ID, SLUG, { lane: "stage", stageKey: "analyze" });
    events = createFakeCardEventRepository(cards);
    eventStore.current = events;
    events.seed({
        ...stageEvent,
        type: "update",
        markdown: "Lendo a spec.",
    });
    questionId = events.seed({
        ...stageEvent,
        type: "question",
        questions: QUESTIONS,
    });
});

describe("POST /boards/[id]/cards/[slug]/comments to a running session", () => {
    const sendLive = (as: Person) =>
        COMMENT(
            request(as, {
                method: "POST",
                body: { markdown: "Rode só o runner.", liveRunId: "r1" },
            }),
            ctxOf()
        );

    it("refuses a viewer, who still publishes a comment", async () => {
        members.seedInvite(BOARD_ID, "qa-reader", "viewer", {
            status: "active",
            githubId: PEOPLE.reader.githubId,
            userId: PEOPLE.reader.id,
        });
        const append = vi.fn();
        events.repository.appendLiveComment = append;

        const refused = await sendLive("reader");
        const published = await comment("Só registro.", "reader");

        expect(refused.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(refused)).toBe("BOARD_ROLE_INSUFFICIENT");
        expect(append).not.toHaveBeenCalled();
        expect(published.status).toBe(HTTP_STATUS.CREATED);
    });

    it("answers the repository's refusal as a conflict", async () => {
        events.repository.appendLiveComment = vi.fn().mockResolvedValue({
            ok: false,
            code: "LIVE_COMMENT_CLOUD_RUN",
        });

        const response = await sendLive("operator");

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("LIVE_COMMENT_CLOUD_RUN");
    });

    it("sends the comment to the run it names", async () => {
        const append = vi.spyOn(events.repository, "appendLiveComment");

        const response = await sendLive("operator");
        const data = await dataOf<CardEventViewDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(data).toMatchObject({
            type: "comment",
            delivery: { runId: "r1", status: "pending" },
            isOwn: false,
        });
        expect(append).toHaveBeenCalledWith(
            expect.objectContaining({ runId: "r1" })
        );
    });

    it("ignores liveRunId on an edit", async () => {
        const created = await dataOf<CardEventViewDTO>(await comment("Texto."));

        const response = await EDIT(
            request("owner", {
                method: "PATCH",
                body: { markdown: "Outro texto.", liveRunId: "r1" },
            }),
            eventCtx(created.id)
        );
        const data = await dataOf<CardEventViewDTO>(response);

        expect(data).toMatchObject({ type: "comment", delivery: null });
    });
});

describe("GET /boards/[id]/cards/[slug]/events", () => {
    it("lists the card's events oldest first, to every member", async () => {
        for (const person of ["owner", "operator", "reader"] as const) {
            const response = await listEvents(person);
            const data = await dataOf<CardEventViewDTO[]>(response);

            expect(response.status).toBe(HTTP_STATUS.OK);
            expect(data.map((event) => event.type)).toEqual([
                "update",
                "question",
            ]);
        }
    });

    it("answers 404 to someone who is not a member", async () => {
        const response = await listEvents("stranger");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("BOARD_NOT_FOUND");
    });

    it("answers 404 for a card that does not exist", async () => {
        const response = await listEvents("owner", "missing-card");

        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
    });
});

describe("POST /boards/[id]/cards/[slug]/comments", () => {
    it("lets a viewer comment, under the card's current stage", async () => {
        const response = await comment(
            "  Olhem o caso de busca vazia.  ",
            "reader"
        );
        const data = await dataOf<CardEventViewDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(data).toMatchObject({
            type: "comment",
            markdown: "Olhem o caso de busca vazia.",
            stageKey: "analyze",
            lane: "stage",
            author: { kind: "person", userId: "p-reader", login: "qa-reader" },
            isOwn: true,
        });
    });

    it("refuses an empty comment and one above the size limit", async () => {
        for (const markdown of ["   ", "x".repeat(MAX_MARKDOWN + 1)]) {
            const response = await comment(markdown);

            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        }
    });
});

describe("PATCH and DELETE /boards/[id]/cards/[slug]/events/[eventId]", () => {
    it("lets the author edit and delete their comment", async () => {
        const created = await dataOf<CardEventViewDTO>(
            await comment("primeira versão")
        );

        const edited = await dataOf<CardEventViewDTO>(
            await edit(created.id, "segunda versão")
        );
        expect(edited).toMatchObject({
            type: "comment",
            markdown: "segunda versão",
        });
        expect(edited.type === "comment" && edited.editedAt).toBeTruthy();

        const removed = await remove(created.id);
        expect(removed.status).toBe(NO_CONTENT);
        const left = await dataOf<CardEventViewDTO[]>(await listEvents());
        expect(left.some((event) => event.id === created.id)).toBe(false);
    });

    it("refuses someone else's comment, even to the owner", async () => {
        const created = await dataOf<CardEventViewDTO>(
            await comment("comentário do operador", "operator")
        );

        const editResponse = await edit(created.id, "trocado", "owner");
        expect(editResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(editResponse)).toBe("CARD_EVENT_NOT_EDITABLE");

        const removeResponse = await remove(created.id, "owner");
        expect(await errorCode(removeResponse)).toBe("CARD_EVENT_NOT_EDITABLE");
        expect(events.documents.get(created.id)?.deletedAt).toBeNull();
    });

    it("refuses the author's own request tied to a run", async () => {
        const requestId = events.seed({
            ...stageEvent,
            type: "comment",
            markdown: "dividir em duas fatias",
            runId: "run-1",
            author: { kind: "person", userId: "p-owner", login: "octo" },
        });

        const editResponse = await edit(requestId, "trocado");
        expect(editResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(editResponse)).toBe("CARD_EVENT_NOT_EDITABLE");

        const removeResponse = await remove(requestId);
        expect(removeResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(removeResponse)).toBe("CARD_EVENT_NOT_EDITABLE");
        expect(events.documents.get(requestId)).toMatchObject({
            markdown: "dividir em duas fatias",
            deletedAt: null,
        });
    });

    it("never edits or deletes an agent event", async () => {
        const response = await remove(questionId);

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("CARD_EVENT_NOT_EDITABLE");
    });

    it("answers 404 for an event of another card or board", async () => {
        cards.seed(BOARD_ID, "dark-theme", {
            lane: "stage",
            stageKey: "analyze",
        });
        const otherCardComment = events.seed({
            ...stageEvent,
            cardId: `${BOARD_ID}__dark-theme`,
            type: "comment",
            markdown: "outro card",
            author: { kind: "person", userId: "p-owner", login: "octo" },
        });
        const otherBoardComment = events.seed({
            ...stageEvent,
            boardId: "someone--else",
            cardId: `someone--else__${SLUG}`,
            type: "comment",
            markdown: "outro board",
            author: { kind: "person", userId: "p-owner", login: "octo" },
        });

        for (const eventId of [otherCardComment, otherBoardComment]) {
            const response = await edit(eventId, "invadido");

            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(response)).toBe("CARD_EVENT_NOT_FOUND");
        }
        expect(events.documents.get(otherCardComment)?.markdown).toBe(
            "outro card"
        );
    });
});

describe("POST /boards/[id]/cards/[slug]/answers", () => {
    it("records the answers and closes the pending questions", async () => {
        const response = await answer(
            { questionEventId: questionId, answers: VALID_ANSWERS },
            "operator"
        );
        const data = await dataOf<AnswerQuestionsResultDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data.card.pendingAsk).toBeNull();
        expect(data.event).toMatchObject({
            type: "answer",
            stageKey: "analyze",
            questionEventId: questionId,
            author: { kind: "person", login: "qa-writer" },
            answers: [
                {
                    header: "Escopo",
                    choice: {
                        kind: "option",
                        option: 1,
                        label: "Título e corpo",
                    },
                },
                {
                    header: "Atalho",
                    choice: { kind: "text", text: "Usar o atalho /" },
                },
            ],
        });
        expect(events.documents.get(questionId)?.answeredByEventId).toBe(
            data.event.id
        );
    });

    it("asks the orchestrator to run the stage again, as who answered", async () => {
        await answer(
            { questionEventId: questionId, answers: VALID_ANSWERS },
            "operator"
        );

        expect(resumeAfterAnswerMock).toHaveBeenCalledTimes(1);
        expect(resumeAfterAnswerMock.mock.calls[0]?.[0]).toMatchObject({
            board: { id: BOARD_ID },
            slug: SLUG,
            by: { userId: PEOPLE.operator.id, login: "qa-writer" },
        });
    });

    it("keeps the answer when running the stage again fails", async () => {
        resumeAfterAnswerMock.mockRejectedValue(new Error("contention"));

        const response = await answer({
            questionEventId: questionId,
            answers: VALID_ANSWERS,
        });

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(events.documents.get(questionId)?.answeredByEventId).toEqual(
            expect.any(String)
        );
    });

    it("does not run the stage again when the answer is refused", async () => {
        await answer({ questionEventId: "other", answers: VALID_ANSWERS });

        expect(resumeAfterAnswerMock).not.toHaveBeenCalled();
    });

    it("refuses a second answer to the same questions", async () => {
        await answer({ questionEventId: questionId, answers: VALID_ANSWERS });

        const response = await answer({
            questionEventId: questionId,
            answers: VALID_ANSWERS,
        });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_QUESTIONS_NOT_PENDING");
    });

    it("refuses questions an agent has since replaced", async () => {
        const newer = events.seed({
            ...stageEvent,
            type: "question",
            questions: [QUESTIONS[0]],
        });

        const response = await answer({
            questionEventId: questionId,
            answers: VALID_ANSWERS,
        });

        expect(await errorCode(response)).toBe("CARD_QUESTIONS_NOT_PENDING");
        expect(
            (cards.documents.get(CARD_ID)?.pendingAsk as { eventId: string })
                .eventId
        ).toBe(newer);
    });

    it("refuses an option the question does not have", async () => {
        const response = await answer({
            questionEventId: questionId,
            answers: [
                { kind: "option", option: 3 },
                { kind: "option", option: 0 },
            ],
        });

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe("CARD_ANSWERS_MISMATCH");
        expect(cards.documents.get(CARD_ID)?.pendingAsk).not.toBeNull();
    });

    it("refuses a viewer, who can still read and comment", async () => {
        const response = await answer(
            { questionEventId: questionId, answers: VALID_ANSWERS },
            "reader"
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("BOARD_ROLE_INSUFFICIENT");
    });

    it("refuses a free text above the size limit", async () => {
        const response = await answer({
            questionEventId: questionId,
            answers: [
                { kind: "option", option: 0 },
                { kind: "text", text: "x".repeat(MAX_ANSWER_TEXT + 1) },
            ],
        });

        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });
});

describe("timeline routes and the card's position", () => {
    it("never change the card's lane, stage or state", async () => {
        const before = cardPosition();

        const created = await dataOf<CardEventViewDTO>(await comment("oi"));
        await edit(created.id, "oi de novo");
        await remove(created.id);
        await answer({ questionEventId: questionId, answers: VALID_ANSWERS });

        expect(cardPosition()).toEqual(before);
    });
});

describe("POST /boards/[id]/cards/[slug]/infra-pending", () => {
    let reportId: string;
    const mark = (body: unknown, as: Person = "operator", slug = SLUG) =>
        MARK_INFRA_PENDING(request(as, { method: "POST", body }), ctxOf(slug));
    const actions = () =>
        [...events.documents.values()].filter(
            (document) => document.type === "action"
        );

    beforeEach(() => {
        reportId = events.seed({
            ...stageEvent,
            type: "report",
            markdown: "### Analyze",
            outcome: "success",
            infraPending: ["Create the variable.", "Publish the rule."],
        });
    });

    it("marks an item as done and records the action with its text", async () => {
        const response = await mark({
            eventId: reportId,
            index: 0,
            done: true,
        });
        const data = await dataOf<CardEventViewDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data).toMatchObject({
            type: "report",
            infraPendingDone: { 0: { byLogin: "qa-writer" } },
        });
        expect(actions()).toMatchObject([
            {
                action: "infra_pending_done",
                infraPending: ["Create the variable."],
            },
        ]);
    });

    it("does not record a second action when the item is already in that state", async () => {
        await mark({ eventId: reportId, index: 0, done: true });
        const again = await mark({ eventId: reportId, index: 0, done: true });
        const neverDone = await mark({
            eventId: reportId,
            index: 1,
            done: false,
        });

        expect(again.status).toBe(HTTP_STATUS.OK);
        expect(neverDone.status).toBe(HTTP_STATUS.OK);
        expect(actions()).toHaveLength(1);
    });

    it("opens an item again and records the reopen", async () => {
        await mark({ eventId: reportId, index: 0, done: true });
        const response = await mark({
            eventId: reportId,
            index: 0,
            done: false,
        });
        const data = await dataOf<CardEventViewDTO>(response);

        expect(data).toMatchObject({ infraPendingDone: {} });
        expect(actions().map((document) => document.action)).toEqual([
            "infra_pending_done",
            "infra_pending_reopened",
        ]);
    });

    it("answers 404 for a card that does not exist", async () => {
        const response = await mark(
            { eventId: reportId, index: 0, done: true },
            "operator",
            "missing"
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
    });

    it("answers 404 for an index past the list and for an unknown event", async () => {
        for (const body of [
            { eventId: reportId, index: 2, done: true },
            { eventId: "nope", index: 0, done: true },
        ]) {
            const response = await mark(body);

            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(response)).toBe(
                "CARD_INFRA_PENDING_NOT_FOUND"
            );
        }
        expect(actions()).toHaveLength(0);
    });

    it("answers 404 for an event that is not a report or belongs to another card", async () => {
        const otherCardReport = events.seed({
            ...stageEvent,
            cardId: `${BOARD_ID}__other`,
            type: "report",
            markdown: "### Other",
            outcome: "success",
            infraPending: ["Elsewhere."],
        });
        const update = events.seed({
            ...stageEvent,
            type: "update",
            markdown: "x",
        });
        for (const eventId of [otherCardReport, update]) {
            const response = await mark({ eventId, index: 0, done: true });

            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(response)).toBe(
                "CARD_INFRA_PENDING_NOT_FOUND"
            );
        }
        expect(actions()).toHaveLength(0);
    });

    it("answers 400 for an invalid body", async () => {
        const response = await mark({
            eventId: reportId,
            index: 10,
            done: true,
        });

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });

    it("refuses a viewer", async () => {
        const response = await mark(
            { eventId: reportId, index: 0, done: true },
            "reader"
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("BOARD_ROLE_INSUFFICIENT");
    });
});

const PICTURE_ID = "3f0c9e1a-1b2c-4d5e-8f90-123456789abc";
const pictureBy = (person: Person) => ({
    path: `uploads/${PEOPLE[person].id}/${PICTURE_ID}.png`,
    name: "print.png",
});
const post = (body: unknown, as: Person = "owner") =>
    COMMENT(request(as, { method: "POST", body }), ctxOf());

describe("comments with pictures", () => {
    beforeEach(() => {
        storageState.on = true;
    });

    it("publishes a comment that is only a picture, with a signed link", async () => {
        const response = await post({ attachments: [pictureBy("owner")] });
        const data = await dataOf<CardEventViewDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(data).toMatchObject({
            markdown: "",
            attachments: [{ id: PICTURE_ID, previewUrl: "https://signed" }],
        });
    });

    it("refuses a picture from a viewer and keeps the text-only comment open", async () => {
        const refused = await post(
            { markdown: "olha", attachments: [pictureBy("reader")] },
            "reader"
        );
        expect(refused.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(refused)).toBe("BOARD_ROLE_INSUFFICIENT");

        const plain = await post({ markdown: "olha" }, "reader");
        expect(plain.status).toBe(HTTP_STATUS.CREATED);
    });

    it("refuses a file that is not a picture", async () => {
        storageState.object = { contentType: "application/pdf", size: 10 };

        const response = await post({ attachments: [pictureBy("owner")] });

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe(
            "CARD_COMMENT_ATTACHMENT_INVALID"
        );
    });

    it("lets the text be emptied only when the comment has a picture", async () => {
        const withPicture = await dataOf<CardEventViewDTO>(
            await post({
                markdown: "antes",
                attachments: [pictureBy("owner")],
            })
        );
        const plain = await dataOf<CardEventViewDTO>(
            await post({ markdown: "antes" })
        );

        expect((await edit(withPicture.id, "")).status).toBe(HTTP_STATUS.OK);
        expect((await edit(plain.id, "  ")).status).toBe(
            HTTP_STATUS.BAD_REQUEST
        );
    });

    it("answers 204 when the bucket fails to delete the pictures", async () => {
        const created = await dataOf<CardEventViewDTO>(
            await post({ attachments: [pictureBy("owner")] })
        );
        storageState.failDeletes = true;

        expect((await remove(created.id)).status).toBe(NO_CONTENT);
    });
});
