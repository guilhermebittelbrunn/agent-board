import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { cardIdFor } from "@/(shared)/mappers/card.mapper";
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

const { releaseMock } = vi.hoisted(() => ({ releaseMock: vi.fn() }));
vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: (...args: unknown[]) => releaseMock(...args),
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
    memberStore,
    cardStore,
} = vi.hoisted(() => ({
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    findBoardMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
    cardStore: { current: null as FakeCardRepository | null },
}));

vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => true,
    isAttachmentObjectPath: () => false,
    isOwnedBy: () => false,
    objectIdOf: (path: string) => path,
    readObjectMetadata: vi.fn(),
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

const { POST: APPROVE } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/spec/approve/route"
);
const BOARD_ID = "agent-board-demo--sample-app";
const CONFIG = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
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
    config: CONFIG,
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
};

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

const authHeaders = (as: Person) => ({
    "x-test-actor": `uid-${as}`,
});

function request(as: Person, body?: unknown): NextRequest {
    const text = JSON.stringify(body ?? {});
    return {
        method: "POST",
        url: `http://localhost:3002/boards/${BOARD_ID}`,
        headers: new Headers({
            ...authHeaders(as),
            "content-type": "application/json",
        }),
        body: new Blob([text]).stream(),
        json: () => Promise.resolve(body ?? {}),
        text: () => Promise.resolve(text),
    } as unknown as NextRequest;
}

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

beforeEach(() => {
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        getGithubClientMock,
        findBoardMock,
        recordCardActionMock,
        releaseMock,
    ]) {
        mock.mockReset();
    }
    client = createGithubFakeClient(createGithubPermissionCache());
    getGithubClientMock.mockImplementation(() => client);
    findBoardMock.mockResolvedValue(BOARD);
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

const PROPOSED = {
    spec: {
        path: "specs/features/slack-alerts.md",
        sha: "sha-slack",
        status: "proposed",
    },
    ready: false,
};

const approve = (slug = "slack-alerts", as: Person = "operator") =>
    APPROVE(request(as), cardContext(slug));

describe("POST /boards/[id]/cards/[slug]/spec/approve for a backlog card", () => {
    it("approves a proposed card, ready at the end of Tasks, without calling GitHub", async () => {
        cards.seed(BOARD_ID, "search-cards", { order: 0 });
        cards.seed(BOARD_ID, "dark-theme", { order: 1 });
        cards.seed(BOARD_ID, "slack-alerts", PROPOSED);
        const readFile = vi.spyOn(client, "readFile");

        const response = await approve();
        const data = await dataOf<CardDTO>(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data).toMatchObject({
            slug: "slack-alerts",
            lane: "tasks",
            ready: true,
            order: 2,
            spec: { status: "proposed", sha: "sha-slack" },
            specApproval: {
                userId: PEOPLE.operator.id,
                login: "qa-writer",
                sha: "sha-slack",
            },
        });
        expect(readFile).not.toHaveBeenCalled();
        expect(recordCardActionMock).toHaveBeenCalledWith(
            expect.objectContaining({
                member: expect.objectContaining({ login: "qa-writer" }),
            }),
            expect.objectContaining({ slug: "slack-alerts", lane: "tasks" }),
            "approve_spec"
        );
    });

    it("releases a marked card before answering with it", async () => {
        const id = cards.seed(BOARD_ID, "slack-alerts", {
            ...PROPOSED,
            startOnRelease: {
                userId: PEOPLE.operator.id,
                login: "qa-writer",
                githubId: "3",
                at: new Date(),
            },
        });
        releaseMock.mockImplementation(() => {
            cards.documents.set(id, {
                ...cards.documents.get(id),
                lane: "stage",
                stageKey: "analyze",
            });
            return Promise.resolve();
        });

        const data = await dataOf<CardDTO>(await approve());

        expect(releaseMock).toHaveBeenCalledWith(BOARD_ID);
        expect(data).toMatchObject({ lane: "stage", stageKey: "analyze" });
    });

    it("answers 409 with one code per reason", async () => {
        const dependency = {
            reason: "dependency_pending",
            slug: "x",
            status: "proposed",
        };
        const cases: [string, Record<string, unknown>, string][] = [
            [
                "stage",
                { lane: "stage", stageKey: "analyze" },
                "CARD_NOT_IN_TASKS",
            ],
            ["orphan", { orphan: true }, "CARD_SPEC_ORPHAN"],
            [
                "approved",
                {
                    specApproval: {
                        userId: "u",
                        login: "l",
                        at: new Date(),
                        sha: "s",
                    },
                },
                "CARD_SPEC_ALREADY_APPROVED",
            ],
            [
                "broken",
                {
                    blockers: [
                        {
                            reason: "frontmatter_invalid",
                            error: {
                                code: "id_missing",
                                message: null,
                                line: null,
                            },
                        },
                    ],
                },
                "CARD_SPEC_FRONTMATTER_INVALID",
            ],
            [
                "deferred",
                {
                    blockers: [
                        { reason: "status_blocked", status: "deferred" },
                    ],
                },
                "CARD_SPEC_STATUS_BLOCKED",
            ],
            [
                "waiting",
                { blockers: [dependency] },
                "CARD_SPEC_DEPENDENCY_PENDING",
            ],
            [
                "ghost",
                { blockers: [{ reason: "dependency_missing", slug: "g" }] },
                "CARD_SPEC_DEPENDENCY_MISSING",
            ],
            [
                "already-ready",
                { spec: { ...PROPOSED.spec, status: "approved" } },
                "CARD_SPEC_STATUS_NOT_APPROVABLE",
            ],
        ];

        for (const [slug, extra, code] of cases) {
            cards.seed(BOARD_ID, slug, { ...PROPOSED, ...extra });

            const response = await approve(slug);

            expect(response.status, slug).toBe(HTTP_STATUS.CONFLICT);
            expect(await errorCode(response), slug).toBe(code);
        }
    });

    it("refuses the second click without touching the order or the approval", async () => {
        cards.seed(BOARD_ID, "slack-alerts", PROPOSED);
        await approve();
        const stored = {
            ...cards.documents.get(cardIdFor(BOARD_ID, "slack-alerts")),
        };

        const second = await approve();

        expect(second.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(second)).toBe("CARD_SPEC_ALREADY_APPROVED");
        expect(recordCardActionMock).toHaveBeenCalledTimes(1);
        expect(
            cards.documents.get(cardIdFor(BOARD_ID, "slack-alerts"))
        ).toEqual(stored);
    });

    it("refuses a viewer and answers CARD_NOT_FOUND for a missing slug", async () => {
        cards.seed(BOARD_ID, "slack-alerts", PROPOSED);

        expect((await approve("slack-alerts", "reader")).status).toBe(
            HTTP_STATUS.FORBIDDEN
        );
        const missing = await approve("nope");
        expect(missing.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(missing)).toBe("CARD_NOT_FOUND");
    });

    it("answers CARD_NOT_FOUND for a card that belongs to another board", async () => {
        cards.seed("another-board", "slack-alerts", PROPOSED);

        const response = await approve();

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
        expect(
            cards.documents.get(cardIdFor("another-board", "slack-alerts"))
        ).not.toHaveProperty("specApproval.userId");
    });

    it("refuses a draft whose split was not decided, even with a finished round", async () => {
        cards.seed(BOARD_ID, "slack-alerts", {
            ...PROPOSED,
            lane: "drafts",
            stageKey: "spec",
            lastRun: {
                id: "r1",
                stageKey: "spec",
                status: "finished",
                outcome: "success",
            },
            split: {
                runId: "r1",
                parts: [
                    { slug: "a", title: "A", summary: "s", request: "r" },
                    { slug: "b", title: "B", summary: "s", request: "r" },
                ],
                decidedAt: null,
                decidedBy: null,
            },
        });

        const response = await approve();

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("CARD_SPEC_NOT_READY");
        expect(
            cards.documents.get(cardIdFor(BOARD_ID, "slack-alerts"))?.lane
        ).toBe("drafts");
    });

    it("lets the owner approve", async () => {
        cards.seed(BOARD_ID, "slack-alerts", PROPOSED);

        expect((await approve("slack-alerts", "owner")).status).toBe(
            HTTP_STATUS.OK
        );
    });
});
