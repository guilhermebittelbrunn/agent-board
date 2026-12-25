import { createHash } from "node:crypto";
import {
    DELIVERY_REVERT_REASON_MAX,
    parseBoardConfig,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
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
    recordBacklogSyncMock,
    memberStore,
    cardStore,
    boardSync,
} = vi.hoisted(() => ({
    boardSync: {
        current: { revision: null, activeRunCount: null } as {
            revision: number | null;
            activeRunCount: number | null;
        },
    },
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    findBoardMock: vi.fn(),
    recordBacklogSyncMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
    cardStore: { current: null as FakeCardRepository | null },
}));

vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: vi.fn(() => Promise.resolve()),
}));
// Not `importActual`: the real module reaches Firebase Admin through `server-only`.
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => false,
    signReadUrl: vi.fn(),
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

vi.mock("@/env", () => ({ env: {} }));

// Not `importActual`: the real module reads `@/env`, which validates every variable.
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => getGithubClientMock(),
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findById: (...args: unknown[]) => findBoardMock(...args),
        findWithSync: async (...args: unknown[]) => {
            const board = await findBoardMock(...args);
            return board ? { board, sync: boardSync.current } : null;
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
    cardEventRepository: { appendAgentEvent: vi.fn() },
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: () => Promise.resolve({ ok: true }),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: vi.fn(),
    settlePullRequest: vi.fn(),
}));

import { pullRequestDocument } from "@/(shared)/mappers/card.mapper";

const { POST: SYNC } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/sync/route"
);
const { POST: READY } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/ready/route"
);
const { POST: UPDATE_BRANCH } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/update-branch/route"
);
const { POST: MERGE } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/merge/route"
);
const { POST: RESOLVE } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/resolve-conflicts/route"
);

const { POST: REVERT } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/revert/route"
);
const { POST: REVERT_MERGE } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/revert/merge/route"
);
const { POST: REVERT_SYNC } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/pull-request/revert/sync/route"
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

const cardContext = (slug: string) => ({ params: { id: BOARD_ID, slug } });

async function dataOf<T>(response: Response): Promise<T> {
    const body = (await response.json()) as { data: T };
    return body.data;
}

async function errorCode(response: Response): Promise<string> {
    const body = (await response.json()) as { error: { code: string } };
    return body.error.code;
}

let members: FakeBoardMemberRepository;
let cards: FakeCardRepository;
let client: GithubClient;

beforeEach(() => {
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        getGithubClientMock,
        findBoardMock,
        recordBacklogSyncMock,
    ]) {
        mock.mockReset();
    }
    client = createGithubFakeClient(createGithubPermissionCache());
    getGithubClientMock.mockImplementation(() => client);
    findBoardMock.mockResolvedValue(boardWith());
    boardSync.current = { revision: null, activeRunCount: null };
    recordBacklogSyncMock.mockImplementation(
        (_id: string, meta: { syncedAt: Date }) =>
            Promise.resolve({ ...meta, syncedAt: meta.syncedAt.toISOString() })
    );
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
});

const SLUG = "search-cards";
const OPEN_ACTIONS = [
    ["ready", READY],
    ["update-branch", UPDATE_BRANCH],
    ["merge", MERGE],
    ["resolve-conflicts", RESOLVE],
] as const;

const MAX_FAKE_NUMBER = 9999;
const HASH_PREFIX_LENGTH = 8;
const SHA_LENGTH = 40;
const reservedNumber = (head: string): number =>
    (Number.parseInt(
        createHash("sha1")
            .update(head)
            .digest("hex")
            .slice(0, HASH_PREFIX_LENGTH),
        16
    ) %
        MAX_FAKE_NUMBER) +
    1;

async function seedOpenPullRequest(head = `feat/${SLUG}`) {
    const repo = {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
    };
    const created =
        head === "feat/qa-pr-permission"
            ? await client.getPullRequest(repo, reservedNumber(head))
            : await client.createPullRequest(repo, {
                  head,
                  base: "main",
                  title: "Busca",
                  body: "",
                  draft: true,
              });
    cards.seed(BOARD_ID, SLUG, {
        lane: "stage",
        stageKey: "pr",
        state: "idle",
        branch: head,
        pullRequest: pullRequestDocument({
            number: created.number,
            url: created.url,
            title: created.title,
            draft: true,
            state: "open",
            headRef: head,
            baseRef: "main",
            headSha: created.headSha,
            commits: 3,
            openedAt: "2026-11-30T09:00:00.000Z",
            openedByBoard: true,
            dispatchAs: { userId: "p-owner", login: "octo" },
            closedAt: null,
            closedByLogin: null,
            nodeId: created.nodeId,
            mergeability: "unknown",
            behindBy: null,
            checks: [],
            reviews: [],
            commentRunsAt: [],
            unhandledCommentAt: null,
        }),
    });
    return created;
}

describe("POST …/pull-request/sync", () => {
    it("lets a viewer read the pull request and answers the card", async () => {
        await seedOpenPullRequest();

        const response = await SYNC(
            request("reader", { method: "POST" }),
            cardContext(SLUG)
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        const card = await dataOf<CardDTO>(response);
        expect(card.pullRequest).toMatchObject({
            mergeability: "clean",
            checksSummary: "success",
        });
        expect(card.pullRequestSyncedAt).not.toBeNull();
        expect(card.pullRequest).not.toHaveProperty("nodeId");
    });

    it("answers 404 for a card that does not exist", async () => {
        const response = await SYNC(
            request("owner", { method: "POST" }),
            cardContext("ghost")
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
    });

    it("answers GITHUB_APP_NOT_CONFIGURED without the App", async () => {
        await seedOpenPullRequest();
        getGithubClientMock.mockImplementation(() => null);

        const response = await SYNC(
            request("owner", { method: "POST" }),
            cardContext(SLUG)
        );

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("GITHUB_APP_NOT_CONFIGURED");
    });
});

describe.each(OPEN_ACTIONS)("POST …/pull-request/%s", (_name, route) => {
    const call = (as: Person, body: unknown) =>
        route(request(as, { method: "POST", body }), cardContext(SLUG));

    it("refuses a viewer with 403", async () => {
        const created = await seedOpenPullRequest();

        const response = await call("reader", {
            expectedHeadSha: created.headSha,
        });

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
    });

    it("refuses a body without the expected head with 400", async () => {
        await seedOpenPullRequest();

        const response = await call("owner", { expectedHeadSha: "abc" });

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });
});

describe("pull request actions through the routes", () => {
    it("lets an operator mark ready, then refuses the merge of a head that moved", async () => {
        const created = await seedOpenPullRequest();

        const ready = await READY(
            request("operator", {
                method: "POST",
                body: { expectedHeadSha: created.headSha },
            }),
            cardContext(SLUG)
        );
        expect(ready.status).toBe(HTTP_STATUS.OK);
        expect((await dataOf<CardDTO>(ready)).pullRequest?.draft).toBe(false);

        const stale = await MERGE(
            request("operator", {
                method: "POST",
                body: { expectedHeadSha: "f".repeat(SHA_LENGTH) },
            }),
            cardContext(SLUG)
        );
        expect(stale.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(stale)).toBe("PULL_REQUEST_HEAD_CHANGED");
    });

    it("merges for an operator once the pull request is ready", async () => {
        const created = await seedOpenPullRequest();
        const as = (body: unknown) =>
            request("operator", { method: "POST", body });
        await READY(
            as({ expectedHeadSha: created.headSha }),
            cardContext(SLUG)
        );

        const merged = await MERGE(
            as({ expectedHeadSha: created.headSha }),
            cardContext(SLUG)
        );

        expect(merged.status).toBe(HTTP_STATUS.OK);
        expect((await dataOf<CardDTO>(merged)).pullRequest?.state).toBe(
            "merged"
        );
    });

    it("refuses the merge of a draft with PULL_REQUEST_NOT_MERGEABLE", async () => {
        const created = await seedOpenPullRequest();

        const response = await MERGE(
            request("operator", {
                method: "POST",
                body: { expectedHeadSha: created.headSha },
            }),
            cardContext(SLUG)
        );

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("PULL_REQUEST_NOT_MERGEABLE");
    });

    it("refuses the merge with failing checks", async () => {
        const created = await seedOpenPullRequest("feat/qa-pr-checks-failing");
        const as = (body: unknown) =>
            request("operator", { method: "POST", body });
        await READY(
            as({ expectedHeadSha: created.headSha }),
            cardContext(SLUG)
        );

        const response = await MERGE(
            as({ expectedHeadSha: created.headSha }),
            cardContext(SLUG)
        );

        expect(await errorCode(response)).toBe(
            "PULL_REQUEST_CHECKS_NOT_PASSING"
        );
    });

    it("answers GITHUB_APP_PERMISSION_MISSING when the App cannot write", async () => {
        const created = await seedOpenPullRequest("feat/qa-pr-permission");

        const response = await MERGE(
            request("operator", {
                method: "POST",
                body: { expectedHeadSha: created.headSha },
            }),
            cardContext(SLUG)
        );

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("GITHUB_APP_PERMISSION_MISSING");
    });
});

describe("delivery revert through the routes", () => {
    const post = (as: Person, body?: unknown) =>
        request(as, { method: "POST", body });

    async function seedDelivered(head = `feat/${SLUG}`) {
        const created = await seedOpenPullRequest(head);
        const as = () => post("operator", { expectedHeadSha: created.headSha });
        await READY(as(), cardContext(SLUG));
        await MERGE(as(), cardContext(SLUG));
        const card = await cards.repository.findBySlug(BOARD_ID, SLUG);
        await cards.repository.move(card?.id ?? "", {
            lane: "done",
            movedByUserId: null,
        });
    }

    it("opens the revert once and merges it without taking the card out of Done", async () => {
        await seedDelivered();

        const opened = await REVERT(
            post("operator", { reason: " Quebrou o login. " }),
            cardContext(SLUG)
        );
        expect(opened.status).toBe(HTTP_STATUS.OK);
        const card = await dataOf<CardDTO>(opened);
        expect(card.deliveryRevert).toMatchObject({
            reason: "Quebrou o login.",
            requestedBy: { login: "qa-writer" },
            pullRequest: { state: "open", baseRef: "main", draft: false },
        });
        expect(card.deliveryRevert?.requestedBy).not.toHaveProperty("userId");
        expect(card.deliveryRevert?.pullRequest).not.toHaveProperty("nodeId");

        const again = await REVERT(post("operator", {}), cardContext(SLUG));
        expect((await dataOf<CardDTO>(again)).deliveryRevert).toMatchObject({
            pullRequest: {
                number: card.deliveryRevert?.pullRequest?.number,
            },
        });

        const merged = await REVERT_MERGE(
            post("operator", {
                expectedHeadSha: card.deliveryRevert?.pullRequest?.headSha,
            }),
            cardContext(SLUG)
        );
        expect(merged.status).toBe(HTTP_STATUS.OK);
        const after = await dataOf<CardDTO>(merged);
        expect(after.lane).toBe("done");
        expect(after.deliveryRevert?.pullRequest?.state).toBe("merged");
        expect(after.pullRequest?.state).toBe("merged");

        const reverted = await REVERT(post("operator", {}), cardContext(SLUG));
        expect(await errorCode(reverted)).toBe("DELIVERY_ALREADY_REVERTED");
    });

    it.each([
        [
            "feat/qa-pr-revert-conflict",
            "DELIVERY_REVERT_REJECTED",
            HTTP_STATUS.UNPROCESSABLE_ENTITY,
        ],
        [
            "feat/qa-pr-revert-denied",
            "DELIVERY_REVERT_PERMISSION_MISSING",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
        ],
    ])(
        "keeps the refusal of %s on the card and lets the person try again",
        async (head, code, status) => {
            await seedDelivered(head);

            for (const _attempt of [1, 2]) {
                const response = await REVERT(
                    post("operator", {}),
                    cardContext(SLUG)
                );
                expect(response.status).toBe(status);
                expect(await errorCode(response)).toBe(code);
            }
            const card = await cards.repository.findBySlug(BOARD_ID, SLUG);
            expect(card?.deliveryRevert?.error?.code).toBe(code);
        }
    );

    it("refuses a card that was not delivered by a merge", async () => {
        await seedOpenPullRequest();

        const response = await REVERT(post("operator", {}), cardContext(SLUG));

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("DELIVERY_NOT_REVERTIBLE");
    });

    it("refuses a viewer on revert and merge, and lets them sync", async () => {
        await seedDelivered();

        for (const route of [REVERT, REVERT_MERGE]) {
            const response = await route(post("reader", {}), cardContext(SLUG));
            expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
            expect(await errorCode(response)).toBe("BOARD_ROLE_INSUFFICIENT");
        }
        const sync = await REVERT_SYNC(post("reader"), cardContext(SLUG));
        expect(sync.status).toBe(HTTP_STATUS.OK);
    });

    async function seedReverting() {
        await seedDelivered();
        const opened = await REVERT(post("operator", {}), cardContext(SLUG));
        const revert = (await dataOf<CardDTO>(opened)).deliveryRevert;
        return revert?.pullRequest?.headSha as string;
    }

    const mergeRevert = (expectedHeadSha: string) =>
        REVERT_MERGE(post("operator", { expectedHeadSha }), cardContext(SLUG));

    const revertState = async () =>
        (await cards.repository.findBySlug(BOARD_ID, SLUG))?.deliveryRevert
            ?.pullRequest?.state;

    it("refuses to merge a head other than the one the person saw", async () => {
        await seedReverting();

        const response = await mergeRevert("b".repeat(SHA_LENGTH));

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("PULL_REQUEST_HEAD_CHANGED");
        expect(await revertState()).toBe("open");
    });

    it("refuses to merge a revert with a failing check", async () => {
        const headSha = await seedReverting();
        vi.spyOn(client, "listCheckSuites").mockResolvedValue([
            {
                id: 1,
                app: "fake-ci",
                name: "Fake CI",
                conclusion: "failure",
                headSha,
                at: new Date().toISOString(),
            },
        ]);

        const response = await mergeRevert(headSha);

        expect(await errorCode(response)).toBe(
            "PULL_REQUEST_CHECKS_NOT_PASSING"
        );
        expect(await revertState()).toBe("open");
    });

    it("answers not mergeable when GitHub refuses the merge", async () => {
        const headSha = await seedReverting();
        vi.spyOn(client, "mergePullRequest").mockRejectedValue(
            new GithubApiError("unprocessable")
        );

        const response = await mergeRevert(headSha);

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("PULL_REQUEST_NOT_MERGEABLE");
        expect(await revertState()).toBe("open");
    });

    it("refuses to merge when there is no open revert", async () => {
        await seedDelivered();

        const response = await mergeRevert("b".repeat(SHA_LENGTH));

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("PULL_REQUEST_NOT_OPEN");
    });

    it("answers not found for a slug of another board and for a stranger", async () => {
        await seedDelivered();
        cards.seed("another--board", "only-there", { lane: "done" });

        for (const route of [REVERT, REVERT_MERGE, REVERT_SYNC]) {
            const other = await route(
                post("operator", { expectedHeadSha: "b".repeat(SHA_LENGTH) }),
                cardContext("only-there")
            );
            expect(other.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(other)).toBe("CARD_NOT_FOUND");

            const stranger = await route(
                post("stranger", {}),
                cardContext(SLUG)
            );
            expect(stranger.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(stranger)).toBe("BOARD_NOT_FOUND");
        }
    });

    it("refuses a reason above the limit", async () => {
        await seedDelivered();

        const response = await REVERT(
            post("operator", {
                reason: "a".repeat(DELIVERY_REVERT_REASON_MAX + 1),
            }),
            cardContext(SLUG)
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });
});
