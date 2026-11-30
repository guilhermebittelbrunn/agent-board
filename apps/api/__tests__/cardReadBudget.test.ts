import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { cardMapper } from "@/(shared)/mappers/card.mapper";
import {
    createFakeBoardMemberRepository,
    type FakeBoardMemberRepository,
} from "./fakeBoardMemberRepository";
import {
    firestoreIndexMissingError,
    firestoreQuotaError,
} from "./firestoreFixtures";
import { runFixture } from "./runnerFixtures";

const {
    findByReferenceIdMock,
    findWithSyncMock,
    listByBoardMock,
    listChangedSinceMock,
    findBySlugMock,
    listActiveMock,
    reconcileMock,
    logEventMock,
    memberStore,
} = vi.hoisted(() => ({
    findByReferenceIdMock: vi.fn(),
    findWithSyncMock: vi.fn(),
    listByBoardMock: vi.fn(),
    listChangedSinceMock: vi.fn(),
    findBySlugMock: vi.fn(),
    listActiveMock: vi.fn(),
    reconcileMock: vi.fn(),
    logEventMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
}));

vi.mock("@/(shared)/lib/resolve-api-actor", () => ({
    resolveApiActor: () => Promise.resolve({ uid: "uid-owner" }),
}));
vi.mock("@/(shared)/repositories/user.repository", () => ({
    userRepository: {
        findByReferenceId: (...args: unknown[]) =>
            findByReferenceIdMock(...args),
    },
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () =>
        createGithubFakeClient(createGithubPermissionCache()),
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findWithSync: (...args: unknown[]) => findWithSyncMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (
                    memberStore.current?.repository as unknown as Record<
                        string,
                        unknown
                    >
                )[property],
        }
    ),
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        listByBoard: (...args: unknown[]) => listByBoardMock(...args),
        listChangedSince: (...args: unknown[]) => listChangedSinceMock(...args),
        findBySlug: (...args: unknown[]) => findBySlugMock(...args),
        findById: () => Promise.resolve(null),
    },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listActiveByBoard: (...args: unknown[]) => listActiveMock(...args),
        reconcileActiveCount: (...args: unknown[]) => reconcileMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: { appendAgentEvent: vi.fn() },
}));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    onCycleItemSettled: vi.fn(),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: () => null,
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: vi.fn(),
    chooseExecutorFor: vi.fn(),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const { GET: LIST } = await import("@/app/(routes)/boards/[id]/cards/route");
const { GET: DETAIL } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/route"
);

const BOARD_ID = "agent-board-demo--sample-app";
const OVERLAP_MS = 60_000;
const SINCE = "2026-11-29T20:10:00.000Z";
const AT = new Date("2026-11-26T10:00:00.000Z");
const BOARD = {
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
    config: {},
    stageSettings: {},
};
const OWNER_PROFILE = {
    id: "p-owner",
    reference_id: "uid-owner",
    github: { id: "1", login: "octo", name: null, avatarUrl: null },
};

const card = (slug: string) =>
    cardMapper.toDTO({
        id: `${BOARD_ID}__${slug}`,
        boardId: BOARD_ID,
        slug,
        title: slug,
        lane: "tasks",
        state: "idle",
        order: 0,
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
    });

function boardWith(sync: {
    revision: number | null;
    activeRunCount: number | null;
}) {
    findWithSyncMock.mockResolvedValue({ board: BOARD, sync });
}

const list = (query = "") =>
    LIST(
        {
            method: "GET",
            url: `http://localhost:3002/boards/${BOARD_ID}/cards${query}`,
            headers: new Headers(),
        } as unknown as NextRequest,
        { params: { id: BOARD_ID } }
    );

const detail = (slug: string, query = "") =>
    DETAIL(
        {
            method: "GET",
            url: `http://localhost:3002/boards/${BOARD_ID}/cards/${slug}${query}`,
            headers: new Headers(),
        } as unknown as NextRequest,
        { params: { id: BOARD_ID, slug } }
    );

type ListBody = {
    data: { slug: string }[];
    meta: {
        revision: number | null;
        at: string;
        mode: string;
        removedSlugs: string[];
    };
};

const cardReads = () =>
    listByBoardMock.mock.calls.length +
    listChangedSinceMock.mock.calls.length +
    findBySlugMock.mock.calls.length;

beforeEach(() => {
    for (const mock of [
        findByReferenceIdMock,
        findWithSyncMock,
        listByBoardMock,
        listChangedSinceMock,
        findBySlugMock,
        listActiveMock,
        reconcileMock,
        logEventMock,
    ]) {
        mock.mockReset();
    }
    findByReferenceIdMock.mockResolvedValue(OWNER_PROFILE);
    listByBoardMock.mockResolvedValue([card("a"), card("b")]);
    listChangedSinceMock.mockResolvedValue({
        live: [card("a")],
        removedSlugs: ["old-draft"],
    });
    findBySlugMock.mockResolvedValue(card("a"));
    listActiveMock.mockResolvedValue([]);
    const members = createFakeBoardMemberRepository();
    members.seedOwner(
        BOARD_ID,
        {
            userId: "p-owner",
            github: { id: "1", login: "octo", name: null, avatarUrl: null },
        },
        AT
    );
    memberStore.current = members;
});

describe("GET /boards/[id]/cards read budget", () => {
    it("answers unchanged with only the board read once the guard cache is warm", async () => {
        boardWith({ revision: 41, activeRunCount: 0 });
        await list("?revision=41&since=2026-11-29T20:10:00.000Z");
        findByReferenceIdMock.mockClear();
        findWithSyncMock.mockClear();
        const findActive = vi.spyOn(
            memberStore.current?.repository as never,
            "findActive"
        );

        const response = await list(`?revision=41&since=${SINCE}`);
        const body = (await response.json()) as ListBody;

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(body.data).toEqual([]);
        expect(body.meta).toMatchObject({
            revision: 41,
            mode: "unchanged",
            removedSlugs: [],
        });
        expect(findWithSyncMock).toHaveBeenCalledTimes(1);
        expect(findByReferenceIdMock).not.toHaveBeenCalled();
        expect(findActive).not.toHaveBeenCalled();
        expect(listActiveMock).not.toHaveBeenCalled();
        expect(cardReads()).toBe(0);
    });

    it("adds only the live run query when the board has a live run", async () => {
        boardWith({ revision: 41, activeRunCount: 1 });
        listActiveMock.mockResolvedValue([
            runFixture({ id: "live", runnerId: "runnerA" }),
        ]);

        await list(`?revision=41&since=${SINCE}`);

        expect(listActiveMock).toHaveBeenCalledTimes(1);
        expect(reconcileMock).not.toHaveBeenCalled();
        expect(cardReads()).toBe(0);
    });

    it("reads only the cards changed since a minute before the cursor", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });

        const response = await list(`?revision=41&since=${SINCE}`);
        const body = (await response.json()) as ListBody;

        expect(body.meta).toMatchObject({
            revision: 42,
            mode: "changes",
            removedSlugs: ["old-draft"],
        });
        expect(body.data.map((item) => item.slug)).toEqual(["a"]);
        expect(listChangedSinceMock).toHaveBeenCalledWith(
            BOARD_ID,
            new Date(Date.parse(SINCE) - OVERLAP_MS)
        );
        expect(listByBoardMock).not.toHaveBeenCalled();
    });

    it("reads every live card without a cursor, answering the revision", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });

        const body = (await (await list()).json()) as ListBody;

        expect(body.meta).toMatchObject({ revision: 42, mode: "full" });
        expect(body.data).toHaveLength(2);
        expect(Number.isNaN(Date.parse(body.meta.at))).toBe(false);
        expect(listChangedSinceMock).not.toHaveBeenCalled();
    });

    it("reads every card of a board without a revision yet, and counts its runs", async () => {
        boardWith({ revision: null, activeRunCount: null });

        const body = (await (
            await list(`?revision=41&since=${SINCE}`)
        ).json()) as ListBody;

        expect(body.meta).toMatchObject({ revision: null, mode: "full" });
        expect(listChangedSinceMock).not.toHaveBeenCalled();
        expect(listActiveMock).toHaveBeenCalledTimes(1);
        expect(reconcileMock).toHaveBeenCalledWith(BOARD_ID);
    });

    it("reads every card when the cursor has a revision but no instant", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });

        const body = (await (await list("?revision=41")).json()) as ListBody;

        expect(body.meta.mode).toBe("full");
    });

    it("refuses an invalid cursor with VALIDATION_FAILED, before reading cards", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });

        for (const query of [
            "?revision=41&since=yesterday",
            "?revision=-1",
            "?revision=abc",
            "?revision=",
        ]) {
            const response = await list(query);
            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            expect(await response.json()).toEqual({
                error: { code: "VALIDATION_FAILED" },
            });
        }
        expect(cardReads()).toBe(0);
    });

    it("falls back to the whole list and logs it when the composite index is missing", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });
        listChangedSinceMock.mockResolvedValue(null);

        const response = await list(`?revision=41&since=${SINCE}`);
        const body = (await response.json()) as ListBody;

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(body.meta.mode).toBe("full");
        expect(body.data).toHaveLength(2);
        expect(logEventMock).toHaveBeenCalledWith(
            "request",
            "card_changes_index_missing",
            { boardId: BOARD_ID }
        );
    });

    it("answers 503 FIRESTORE_QUOTA_EXCEEDED when the board read runs out of quota", async () => {
        findWithSyncMock.mockRejectedValue(firestoreQuotaError());

        const response = await list();

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: "FIRESTORE_QUOTA_EXCEEDED" },
        });
    });

    it("answers 503 when the run query of the tick runs out of quota", async () => {
        boardWith({ revision: 42, activeRunCount: 1 });
        listActiveMock.mockRejectedValue(firestoreQuotaError());

        const response = await list();

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    });

    it("answers the instant taken before the tick, so a slow tick does not eat the overlap", async () => {
        const beforeTick = new Date("2026-11-29T20:20:00.000Z");
        const afterSlowTick = new Date("2026-11-29T20:20:45.000Z");
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(beforeTick);
        try {
            boardWith({ revision: 42, activeRunCount: 1 });
            listActiveMock.mockImplementation(() => {
                vi.setSystemTime(afterSlowTick);
                return Promise.resolve([]);
            });

            const body = (await (await list()).json()) as ListBody;

            expect(listActiveMock).toHaveBeenCalledTimes(1);
            expect(body.meta.at).toBe(beforeTick.toISOString());
        } finally {
            vi.useRealTimers();
        }
    });

    it("keeps a non-quota failure of the tick away from the board read", async () => {
        boardWith({ revision: 42, activeRunCount: 1 });
        listActiveMock.mockRejectedValue(firestoreIndexMissingError());

        const response = await list();

        expect(response.status).toBe(HTTP_STATUS.OK);
    });
});

describe("GET /boards/[id]/cards/[slug] read budget", () => {
    it("answers unchanged without reading the card", async () => {
        boardWith({ revision: 41, activeRunCount: 0 });

        const response = await detail("a", "?revision=41");

        expect(await response.json()).toEqual({
            data: null,
            meta: { revision: 41, unchanged: true },
        });
        expect(findBySlugMock).not.toHaveBeenCalled();
    });

    it("answers the card with the revision when it changed or no revision is sent", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });

        for (const query of ["?revision=41", ""]) {
            const body = (await (await detail("a", query)).json()) as {
                data: { slug: string };
                meta: { revision: number; unchanged: boolean };
            };
            expect(body.data.slug).toBe("a");
            expect(body.meta).toEqual({ revision: 42, unchanged: false });
        }
    });

    it("keeps CARD_NOT_FOUND for a slug without a card", async () => {
        boardWith({ revision: 42, activeRunCount: 0 });
        findBySlugMock.mockResolvedValue(null);

        const response = await detail("nope", "?revision=41");

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await response.json()).toEqual({
            error: { code: "CARD_NOT_FOUND" },
        });
    });
});
