import { parseBoardConfig } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { listHeadChecks } from "@/(shared)/lib/pull-request/pull-request-head-checks";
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
    claimBoardMock,
    claimClockMock,
    listByStageMock,
    listOpenRevertsMock,
    markCheckedMock,
    updatePullRequestMock,
    githubRef,
    memberStore,
} = vi.hoisted(() => ({
    claimBoardMock: vi.fn(),
    claimClockMock: vi.fn(),
    listByStageMock: vi.fn(),
    listOpenRevertsMock: vi.fn(),
    markCheckedMock: vi.fn(),
    updatePullRequestMock: vi.fn(),
    githubRef: { current: null as unknown },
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

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {},
}));
vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: vi.fn(),
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        findById: vi.fn(),
        listByBoard: vi.fn(),
        addProposal: vi.fn(),
        updateProposal: vi.fn(),
    },
}));

// Not `importActual`: the real module reaches Firebase Admin through `server-only`.
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => false,
    signReadUrl: vi.fn(),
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
    getGithubClient: () => githubRef.current,
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findWithSync: (...args: unknown[]) => findWithSyncMock(...args),
        claimPullRequestCheck: (...args: unknown[]) => claimBoardMock(...args),
        claimClock: (...args: unknown[]) => claimClockMock(...args),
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
        listByStage: (...args: unknown[]) => listByStageMock(...args),
        listOpenReverts: (...args: unknown[]) => listOpenRevertsMock(...args),
        markPullRequestChecked: (...args: unknown[]) =>
            markCheckedMock(...args),
        updatePullRequest: (...args: unknown[]) =>
            updatePullRequestMock(...args),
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
vi.mock("@/(shared)/lib/orchestrator/cycle-schedule", () => ({
    runDueCycleSchedule: vi.fn(),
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
    ownersWaitingForSlot: () => Promise.resolve(new Set()),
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
const HOUR_MS = 3_600_000;
const KNOWN_REVISION = 41;
const NEWER_REVISION = 42;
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
    dispatchPause: null,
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

function boardWith(
    sync: {
        revision: number | null;
        activeRunCount: number | null;
        pullRequestCheckedAt?: Date | null;
        clockMovedAt?: Date | null;
    },
    board: object = BOARD
) {
    findWithSyncMock.mockResolvedValue({
        board,
        sync: { pullRequestCheckedAt: null, clockMovedAt: null, ...sync },
    });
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
        dispatchPause?: unknown;
        liveActivity?: unknown;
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
        claimBoardMock,
        claimClockMock,
        listByStageMock,
        listOpenRevertsMock,
        markCheckedMock,
        updatePullRequestMock,
    ]) {
        mock.mockReset();
    }
    githubRef.current = createGithubFakeClient(createGithubPermissionCache());
    claimBoardMock.mockResolvedValue(true);
    claimClockMock.mockResolvedValue(true);
    listByStageMock.mockResolvedValue([]);
    listOpenRevertsMock.mockResolvedValue([]);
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

    it.each([
        ["unchanged", KNOWN_REVISION, `?revision=41&since=${SINCE}`],
        ["changes", NEWER_REVISION, `?revision=41&since=${SINCE}`],
        ["full", NEWER_REVISION, ""],
    ])(
        "answers the board's pause in the %s mode",
        async (mode, revision, query) => {
            const dispatchPause = {
                pausedAt: "2026-12-03T13:20:00.000Z",
                pausedBy: { userId: "p-owner", login: "octo" },
            };
            boardWith(
                { revision, activeRunCount: 0 },
                { ...BOARD, dispatchPause }
            );

            const paused = (await (await list(query)).json()) as ListBody;
            boardWith({ revision, activeRunCount: 0 });
            const running = (await (await list(query)).json()) as ListBody;

            expect(paused.meta.mode).toBe(mode);
            expect(paused.meta.dispatchPause).toEqual(dispatchPause);
            expect(running.meta.dispatchPause).toBeNull();
        }
    );

    it.each([
        ["unchanged", KNOWN_REVISION, `?revision=41&since=${SINCE}`],
        ["changes", NEWER_REVISION, `?revision=41&since=${SINCE}`],
        ["full", NEWER_REVISION, ""],
    ])(
        "answers the last action of each running card run in the %s mode",
        async (mode, revision, query) => {
            const lastAction = {
                name: "Bash",
                detail: "pnpm test",
                subagent: false,
                at: "2026-11-29T20:09:00.000Z",
            };
            const now = new Date();
            const claimed = {
                runnerId: "runnerA",
                deadlineAt: new Date(now.getTime() + HOUR_MS).toISOString(),
            };
            boardWith({ revision, activeRunCount: 2 });
            listActiveMock.mockResolvedValue([
                runFixture({
                    id: "live",
                    cardId: "c1",
                    lastAction,
                    ...claimed,
                }),
                runFixture({ id: "quiet", cardId: "c2", ...claimed }),
            ]);

            const body = (await (await list(query)).json()) as ListBody;
            expect(body.meta.mode).toBe(mode);
            expect(body.meta.liveActivity).toEqual([
                { ...lastAction, cardId: "c1", runId: "live" },
            ]);
            if (mode === "unchanged") {
                expect(cardReads()).toBe(0);
            }
        }
    );

    it("answers liveActivity null when the tick failed, and still 200", async () => {
        boardWith({ revision: 41, activeRunCount: 1 });
        listActiveMock.mockRejectedValue(firestoreIndexMissingError());

        const response = await list(`?revision=41&since=${SINCE}`);
        const body = (await response.json()) as ListBody;

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(body.meta.liveActivity).toBeNull();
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

    it("answers liveActivity inside the minute without closing an overdue run", async () => {
        boardWith({
            revision: 41,
            activeRunCount: 1,
            clockMovedAt: new Date(),
        });
        const lastAction = {
            name: "Bash",
            detail: "pnpm test",
            subagent: false,
            at: "2026-11-29T20:09:00.000Z",
        };
        listActiveMock.mockResolvedValue([
            runFixture({
                id: "overdue",
                cardId: "c1",
                runnerId: "runnerA",
                deadlineAt: new Date(Date.now() - HOUR_MS).toISOString(),
                lastAction,
            }),
        ]);

        const body = (await (
            await list(`?revision=41&since=${SINCE}`)
        ).json()) as ListBody;

        expect(body.meta.liveActivity).toEqual([
            { ...lastAction, cardId: "c1", runId: "overdue" },
        ]);
        expect(listActiveMock).toHaveBeenCalledTimes(1);
        expect(claimClockMock).not.toHaveBeenCalled();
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

describe("GET /boards/[id]/cards pull request check budget", () => {
    const PR_BOARD = {
        ...BOARD,
        config: parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data,
    };
    const NOW_MS = Date.parse("2026-11-30T10:00:00.000Z");
    const RECENT_CHECK_MS = 10_000;
    const STALE_CHECK_MS = 61_000;
    const repo = {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
    };

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(NOW_MS);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const prCard = async (overrides: Record<string, unknown> = {}) => {
        const client = githubRef.current as ReturnType<
            typeof createGithubFakeClient
        >;
        const created = await client.createPullRequest(repo, {
            head: "feat/a",
            base: "main",
            title: "a",
            body: "",
            draft: false,
        });
        const suites = await listHeadChecks(client, repo, created.headSha);
        return cardMapper.toDTO({
            id: `${BOARD_ID}__a`,
            boardId: BOARD_ID,
            slug: "a",
            title: "a",
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            order: 0,
            createdAt: AT,
            updatedAt: AT,
            deletedAt: null,
            pullRequest: {
                number: created.number,
                url: created.url,
                title: created.title,
                draft: false,
                state: "open",
                headRef: "feat/a",
                baseRef: "main",
                headSha: created.headSha,
                commits: 3,
                openedAt: AT,
                openedByBoard: true,
                dispatchAs: { userId: "p-owner", login: "octo" },
                nodeId: created.nodeId,
                mergeability: "clean",
                behindBy: 0,
                checks: suites,
                ...overrides,
            },
        });
    };

    it("stays at the single board read inside the interval of the last check", async () => {
        boardWith(
            {
                revision: 41,
                activeRunCount: 0,
                pullRequestCheckedAt: new Date(NOW_MS - RECENT_CHECK_MS),
            },
            PR_BOARD
        );

        const body = (await (
            await list(`?revision=41&since=${SINCE}`)
        ).json()) as ListBody;

        expect(body.meta.mode).toBe("unchanged");
        expect(claimBoardMock).not.toHaveBeenCalled();
        expect(listByStageMock).not.toHaveBeenCalled();
        expect(cardReads()).toBe(0);
    });

    it("adds the claim and the stage query once the interval passed, and writes no card when nothing changed", async () => {
        boardWith(
            {
                revision: 41,
                activeRunCount: 0,
                pullRequestCheckedAt: new Date(NOW_MS - STALE_CHECK_MS),
            },
            PR_BOARD
        );
        listByStageMock.mockResolvedValue([await prCard()]);

        const body = (await (
            await list(`?revision=41&since=${SINCE}`)
        ).json()) as ListBody;

        expect(body.meta.mode).toBe("unchanged");
        expect(claimBoardMock).toHaveBeenCalledTimes(1);
        expect(listByStageMock).toHaveBeenCalledTimes(1);
        expect(updatePullRequestMock).not.toHaveBeenCalled();
        expect(markCheckedMock).toHaveBeenCalledWith(
            [`${BOARD_ID}__a`],
            expect.any(Date)
        );
        expect(cardReads()).toBe(0);
    });

    it("writes the card through the revision-moving update when the pull request changed", async () => {
        boardWith({ revision: 41, activeRunCount: 0 }, PR_BOARD);
        listByStageMock.mockResolvedValue([
            await prCard({ mergeability: "unknown" }),
        ]);

        await list(`?revision=41&since=${SINCE}`);

        expect(updatePullRequestMock).toHaveBeenCalledTimes(1);
    });

    it("asks nothing of GitHub when the board has no pull request stage", async () => {
        boardWith({ revision: 41, activeRunCount: 0 });

        await list(`?revision=41&since=${SINCE}`);

        expect(claimBoardMock).not.toHaveBeenCalled();
    });

    it("answers 503 when the stage query runs out of quota", async () => {
        boardWith({ revision: 41, activeRunCount: 0 }, PR_BOARD);
        listByStageMock.mockRejectedValue(firestoreQuotaError());

        const response = await list(`?revision=41&since=${SINCE}`);

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    });

    it("answers 200 when GitHub fails during the check", async () => {
        boardWith({ revision: 41, activeRunCount: 0 }, PR_BOARD);
        listByStageMock.mockResolvedValue([await prCard()]);
        githubRef.current = {
            ...(githubRef.current as object),
            getPullRequest: () =>
                Promise.reject(new GithubApiError("unavailable")),
        };

        const response = await list(`?revision=41&since=${SINCE}`);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(updatePullRequestMock).not.toHaveBeenCalled();
    });
});
