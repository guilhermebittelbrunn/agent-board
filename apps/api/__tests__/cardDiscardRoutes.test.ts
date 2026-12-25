import { DISCARD_REASON_MAX, parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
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
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const {
    resolveApiActorMock,
    findByReferenceIdMock,
    getGithubClientMock,
    findBoardMock,
    memberStore,
    cardStore,
    triggerStageMock,
    cycleSettledMock,
    appendEventMock,
} = vi.hoisted(() => ({
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    findBoardMock: vi.fn(),
    triggerStageMock: vi.fn(),
    cycleSettledMock: vi.fn(),
    appendEventMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
    cardStore: { current: null as FakeCardRepository | null },
}));

vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => false,
    readObject: vi.fn(),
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
    cardEventRepository: {
        appendAgentEvent: (...args: unknown[]) => appendEventMock(...args),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerStageMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    onCycleItemSettled: (...args: unknown[]) => cycleSettledMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: () => Promise.resolve(),
}));

const { POST: DISCARD } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/discard/route"
);
const { POST: REOPEN } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/reopen/route"
);

const BOARD_ID = "agent-board-demo--sample-app";
const SLUG = "search-cards";

const configWith = (discardBlock?: unknown) =>
    parseBoardConfig({
        ...(SAMPLE_BOARD_CONFIGS.valid as object),
        ...(discardBlock === undefined ? {} : { discard: discardBlock }),
    }).data;

const boardWith = (config: unknown) => ({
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

const PEOPLE = {
    owner: { id: "p-owner", githubId: "1", login: "octo" },
    operator: { id: "p-operator", githubId: "3", login: "qa-writer" },
    reader: { id: "p-reader", githubId: "4", login: "qa-reader" },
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

function request(as: Person, body: unknown = {}): NextRequest {
    return {
        method: "POST",
        url: `http://localhost:3002/boards/${BOARD_ID}/cards`,
        headers: new Headers({
            "x-test-actor": `uid-${as}`,
            "content-type": "application/json",
        }),
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
    } as unknown as NextRequest;
}

const context = (slug: string) => ({ params: { id: BOARD_ID, slug } });

async function errorCode(response: Response): Promise<string> {
    return ((await response.json()) as { error: { code: string } }).error.code;
}

const dataOf = async (response: Response) =>
    ((await response.json()) as { data: CardDTO }).data;

const discard = (body: unknown, as: Person = "operator", slug = SLUG) =>
    DISCARD(request(as, body), context(slug));
const reopen = (body: unknown = {}, as: Person = "operator") =>
    REOPEN(request(as, body), context(SLUG));

let members: FakeBoardMemberRepository;
let cards: FakeCardRepository;
let client: GithubClient;

const seedInStage = (extra: Record<string, unknown> = {}) =>
    cards.seed(BOARD_ID, SLUG, {
        lane: "stage",
        stageKey: "develop",
        state: "idle",
        activeRunId: null,
        ...extra,
    });

const storedDiscard = {
    reason: "Mercado pequeno.",
    stageKey: "develop",
    by: { kind: "person", userId: "p-operator", login: "qa-writer" },
    at: new Date("2026-11-26T10:00:00.000Z"),
    pending: false,
    recorded: null,
};

beforeEach(() => {
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        getGithubClientMock,
        findBoardMock,
        triggerStageMock,
        cycleSettledMock,
        appendEventMock,
    ]) {
        mock.mockReset();
    }
    client = createGithubFakeClient(createGithubPermissionCache());
    getGithubClientMock.mockImplementation(() => client);
    findBoardMock.mockResolvedValue(boardWith(configWith()));
    resolveApiActorMock.mockImplementation((req: NextRequest) =>
        Promise.resolve({ uid: req.headers.get("x-test-actor") })
    );
    findByReferenceIdMock.mockImplementation((uid: string) =>
        Promise.resolve(profileOf(uid.replace("uid-", "") as Person))
    );
    appendEventMock.mockResolvedValue({ ok: true });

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
});

describe("POST /boards/[id]/cards/[slug]/discard", () => {
    it("sends a stage card to Discarded with the reason and the stage it left", async () => {
        seedInStage();

        const response = await discard({ reason: "  Mercado pequeno.  " });

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await dataOf(response)).toMatchObject({
            lane: "discarded",
            stageKey: null,
            discard: {
                reason: "Mercado pequeno.",
                stageKey: "develop",
                by: { kind: "person", login: "qa-writer" },
                pending: false,
                recorded: null,
            },
        });
        expect(appendEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                type: "discarded",
                reason: "Mercado pequeno.",
                via: null,
            })
        );
    });

    it("records no origin stage for a card that left Tasks", async () => {
        cards.seed(BOARD_ID, SLUG);

        const response = await discard({ reason: "Fora do escopo." });

        expect((await dataOf(response)).discard?.stageKey).toBeNull();
    });

    it("runs the record stage with the discard trigger when the board has discard.via", async () => {
        findBoardMock.mockResolvedValue(
            boardWith(configWith({ via: "develop" }))
        );
        const id = seedInStage({ stageKey: "analyze" });
        triggerStageMock.mockImplementation(async () => ({
            ok: true,
            card: await cards.repository.findById(id),
            run: {},
        }));

        const response = await discard({ reason: "Reprovada." });

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(triggerStageMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: SLUG,
                stageKey: "develop",
                trigger: "discard",
                discard: expect.objectContaining({
                    reason: "Reprovada.",
                    stageKey: "analyze",
                    pending: true,
                }),
            })
        );
        expect(appendEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ type: "discarded", via: "develop" })
        );
    });

    it("answers the refusal of the orchestrator", async () => {
        findBoardMock.mockResolvedValue(
            boardWith(configWith({ via: "develop" }))
        );
        seedInStage();
        triggerStageMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        });

        const response = await discard({ reason: "Reprovada." });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_RUN_ACTIVE");
        expect(appendEventMock).not.toHaveBeenCalled();
    });

    it("closes the cycle item as stopped", async () => {
        seedInStage({ cycleId: "cycle-1" });

        await discard({ reason: "Fora do ciclo." });

        expect(cycleSettledMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                cycleId: "cycle-1",
                result: "stopped",
            })
        );
    });

    it("rejects an empty, blank or 301 character reason", async () => {
        seedInStage();

        for (const reason of ["", "   ", "a".repeat(DISCARD_REASON_MAX + 1)]) {
            const response = await discard({ reason });

            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        }
        expect(
            (await discard({ reason: "a".repeat(DISCARD_REASON_MAX) })).status
        ).toBe(HTTP_STATUS.OK);
    });

    it("answers 404 for an unknown slug", async () => {
        const response = await discard({ reason: "x" }, "operator", "ghost");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
    });

    it.each([
        [
            "drafts",
            { lane: "drafts", stageKey: "spec" },
            "CARD_NOT_DISCARDABLE",
        ],
        ["done", { lane: "done" }, "CARD_NOT_DISCARDABLE"],
        ["discarded", { lane: "discarded" }, "CARD_ALREADY_DISCARDED"],
        [
            "discarding",
            {
                lane: "stage",
                stageKey: "develop",
                discard: { ...storedDiscard, pending: true },
            },
            "CARD_ALREADY_DISCARDED",
        ],
        [
            "a live run",
            { lane: "stage", stageKey: "develop", activeRunId: "run-1" },
            "CARD_RUN_ACTIVE",
        ],
        [
            "an open pull request",
            {
                lane: "stage",
                stageKey: "develop",
                pullRequest: { state: "open", number: 1 },
            },
            "CARD_HAS_OPEN_PULL_REQUEST",
        ],
    ])("answers 409 for a card in %s", async (_name, extra, code) => {
        cards.seed(BOARD_ID, SLUG, extra);

        const response = await discard({ reason: "x" });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe(code);
    });

    it("refuses a viewer", async () => {
        seedInStage();

        const response = await discard({ reason: "x" }, "reader");

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect((await cards.repository.findBySlug(BOARD_ID, SLUG))?.lane).toBe(
            "stage"
        );
    });
});

describe("POST /boards/[id]/cards/[slug]/reopen", () => {
    const seedDiscarded = (extra: Record<string, unknown> = {}) =>
        cards.seed(BOARD_ID, SLUG, {
            lane: "discarded",
            stageKey: null,
            reworkLoops: 2,
            retries: 1,
            discard: storedDiscard,
            lastRun: { id: "r1", stageKey: "develop", status: "finished" },
            ...extra,
        });

    it("goes back to the stage the card left, idle, with counters and last run cleared", async () => {
        seedDiscarded();

        const response = await reopen();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await dataOf(response)).toMatchObject({
            lane: "stage",
            stageKey: "develop",
            state: "idle",
            reworkLoops: 0,
            retries: 0,
            discard: null,
            lastRun: null,
        });
        expect(appendEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ type: "reopened", target: "stage" })
        );
    });

    it("goes to the end of Tasks when asked", async () => {
        cards.seed(BOARD_ID, "other", { order: 4 });
        seedDiscarded();

        const response = await reopen({ target: "tasks" });

        expect(await dataOf(response)).toMatchObject({
            lane: "tasks",
            order: 5,
        });
        expect(appendEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ target: "tasks" })
        );
    });

    it("falls back to Tasks when the stage left the board", async () => {
        seedDiscarded({ discard: { ...storedDiscard, stageKey: "gone" } });

        const response = await reopen();

        expect((await dataOf(response)).lane).toBe("tasks");
    });

    it("reopens a card that is still discarding", async () => {
        seedInStage({ discard: { ...storedDiscard, pending: true } });

        const response = await reopen();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect((await dataOf(response)).discard).toBeNull();
    });

    it("answers 409 for a card that is not discarded, has a live run or a discarding open pull request", async () => {
        seedInStage();
        expect(await errorCode(await reopen())).toBe("CARD_NOT_DISCARDED");

        seedDiscarded({ activeRunId: "run-1" });
        expect(await errorCode(await reopen())).toBe("CARD_RUN_ACTIVE");

        seedInStage({
            discard: { ...storedDiscard, pending: true },
            pullRequest: { state: "open", number: 1 },
        });
        expect(await errorCode(await reopen())).toBe(
            "CARD_HAS_OPEN_PULL_REQUEST"
        );
    });

    it("rejects a target outside stage and tasks", async () => {
        seedDiscarded();

        const response = await reopen({ target: "done" });

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });

    it("does not reopen a card whose request was split into drafts", async () => {
        seedDiscarded({
            split: {
                runId: "r1",
                parts: [
                    {
                        slug: "a",
                        title: "A",
                        summary: "s",
                        request: "r",
                        status: "created",
                        draftSlug: "a",
                    },
                ],
                decidedAt: new Date("2026-11-26T10:00:00.000Z"),
                decidedBy: { userId: "p-operator", login: "qa-writer" },
            },
        });

        const response = await reopen();

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_SPLIT_NOT_REOPENABLE");
        expect(appendEventMock).not.toHaveBeenCalled();
    });

    it("refuses a viewer and answers 404 for an unknown card", async () => {
        seedDiscarded();

        expect((await reopen({}, "reader")).status).toBe(HTTP_STATUS.FORBIDDEN);
        cards.documents.clear();
        expect((await reopen()).status).toBe(HTTP_STATUS.NOT_FOUND);
    });
});
