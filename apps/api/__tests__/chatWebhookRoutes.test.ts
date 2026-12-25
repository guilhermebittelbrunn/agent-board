import { parseBoardConfig } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    createFakeBoardMemberRepository,
    type FakeBoardMemberRepository,
} from "./fakeBoardMemberRepository";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});
const {
    recordBoardActivityMock,
    resolveApiActorMock,
    findByReferenceIdMock,
    getGithubClientMock,
    findBoardMock,
    memberStore,
    envStub,
} = vi.hoisted(() => ({
    recordBoardActivityMock: vi.fn(),
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    findBoardMock: vi.fn(),
    memberStore: { current: null as FakeBoardMemberRepository | null },
    envStub: {} as {
        CREDENTIALS_ENCRYPTION_KEY?: string;
        NEXT_PUBLIC_APP_URL?: string;
    },
}));

vi.mock("@/env", () => ({ env: envStub }));
vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("@/(shared)/lib/activity-log", () => ({
    recordBoardActivity: (...args: unknown[]) =>
        recordBoardActivityMock(...args),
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

const { GET, PUT, DELETE } = await import(
    "@/app/(routes)/boards/[id]/chat-webhook/route"
);
const { POST } = await import(
    "@/app/(routes)/boards/[id]/chat-webhook/test/route"
);

const BOARD_ID = "agent-board-demo--sample-app";
const KEY_BYTES = 32;
const ACCEPTED = 204;
const REFUSED = 404;
const KEY_BASE64 = Buffer.alloc(KEY_BYTES, "k").toString("base64");
const URL_WITH_TOKEN = "https://discord.com/api/webhooks/1/fake-token-WXYZ";
const EVENTS = ["waiting_input", "pr_opened"];
const AT = new Date("2026-11-25T10:00:00.000Z");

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
    config: parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data,
    configSource: { path: "", ref: "main", sha: "x", readAt: "" },
    createdAt: AT.toISOString(),
    updatedAt: AT.toISOString(),
    deletedAt: null,
};

// GitHub permissions come from the emulator client: octo is admin, qa-writer write,
// qa-reader read (an operator on the board, so a viewer in effect).
const PEOPLE = {
    owner: { id: "p-owner", githubId: "1", login: "octo", role: "owner" },
    maintainer: {
        id: "p-maintainer",
        githubId: "3",
        login: "qa-writer",
        role: "maintainer",
    },
    operator: {
        id: "p-operator",
        githubId: "3",
        login: "qa-writer",
        role: "operator",
    },
    viewer: {
        id: "p-viewer",
        githubId: "4",
        login: "qa-reader",
        role: "operator",
    },
} as const;
type Person = keyof typeof PEOPLE;

function request(as: Person, body?: unknown): NextRequest {
    return {
        method: body === undefined ? "GET" : "PUT",
        url: `http://localhost:3002/boards/${BOARD_ID}/chat-webhook`,
        headers: new Headers({
            "x-test-actor": `uid-${as}`,
            "content-type": "application/json",
        }),
        json: () => Promise.resolve(body),
    } as unknown as NextRequest;
}

const context = () => ({ params: { id: BOARD_ID } });
const get = (as: Person = "owner") => GET(request(as), context());
const put = (body: unknown, as: Person = "owner") =>
    PUT(request(as, body), context());
const remove = (as: Person = "owner") => DELETE(request(as), context());
const test = (as: Person = "owner") => POST(request(as), context());

async function errorCode(response: Response): Promise<string> {
    const body = (await response.json()) as { error: { code: string } };
    return body.error.code;
}

const fetchMock = vi.fn();
const answer = (status: number) =>
    fetchMock.mockImplementation(() =>
        Promise.resolve(new Response(null, { status }))
    );
const activity = () =>
    recordBoardActivityMock.mock.calls.map(([, detail]) => detail);
const storedKey = `chatWebhook/${BOARD_ID}`;

beforeEach(() => {
    fake.reset();
    vi.clearAllMocks();
    envStub.CREDENTIALS_ENCRYPTION_KEY = KEY_BASE64;
    envStub.NEXT_PUBLIC_APP_URL = "https://app.example.test";
    vi.stubGlobal("fetch", fetchMock);
    answer(ACCEPTED);
    getGithubClientMock.mockReturnValue(
        createGithubFakeClient(createGithubPermissionCache())
    );
    findBoardMock.mockResolvedValue(BOARD);
    resolveApiActorMock.mockImplementation((req: NextRequest) =>
        Promise.resolve({ uid: req.headers.get("x-test-actor") })
    );
    findByReferenceIdMock.mockImplementation((uid: string) => {
        const { id, githubId, login } =
            PEOPLE[uid.replace("uid-", "") as Person];
        return Promise.resolve({
            id,
            reference_id: uid,
            github: { id: githubId, login, name: null, avatarUrl: null },
        });
    });

    const members = createFakeBoardMemberRepository();
    memberStore.current = members;
    members.seedOwner(
        BOARD_ID,
        {
            userId: PEOPLE.owner.id,
            github: { id: "1", login: "octo", name: null, avatarUrl: null },
        },
        AT
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function invite(person: Exclude<Person, "owner">) {
    const { id, githubId, login, role } = PEOPLE[person];
    memberStore.current?.seedInvite(BOARD_ID, login, role, {
        status: "active",
        githubId,
        userId: id,
    });
}

describe("chat webhook routes, by role", () => {
    it.each(["maintainer", "operator", "viewer"] as const)(
        "refuses %s on the four of them",
        async (person) => {
            invite(person);

            for (const response of [
                await get(person),
                await put({ url: URL_WITH_TOKEN, events: EVENTS }, person),
                await remove(person),
                await test(person),
            ]) {
                expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
                expect(await errorCode(response)).toBe(
                    "BOARD_ROLE_INSUFFICIENT"
                );
            }
            expect(fake.documents.has(storedKey)).toBe(false);
        }
    );
});

describe("PUT and GET /boards/[id]/chat-webhook", () => {
    it("answers the five default events while nothing is saved", async () => {
        const body = await (await get()).json();

        expect(body.data).toEqual({
            encryptionEnabled: true,
            configured: false,
            events: [
                "waiting_input",
                "stage_failed",
                "pr_conflict",
                "pr_opened",
                "pr_merged",
            ],
            lastError: null,
        });
    });

    it("saves the URL and never answers any part of it", async () => {
        const saved = await (
            await put({ url: URL_WITH_TOKEN, events: EVENTS })
        ).text();
        const read = await (await get()).text();

        for (const text of [saved, read]) {
            expect(JSON.parse(text).data).toMatchObject({
                configured: true,
                events: EVENTS,
            });
            expect(text).not.toContain("fake-token");
            expect(text).not.toContain("discord.com");
            expect(text).not.toContain("sealed");
        }
        expect(activity()).toEqual([
            { kind: "chat_webhook_save", change: "created" },
        ]);
    });

    it("records each change and nothing when nothing changed", async () => {
        await put({ url: URL_WITH_TOKEN, events: EVENTS });
        await put({ events: EVENTS });
        await put({ events: ["pr_opened"] });
        await put({ url: URL_WITH_TOKEN, events: ["pr_opened"] });
        await remove();

        expect(activity()).toEqual([
            { kind: "chat_webhook_save", change: "created" },
            { kind: "chat_webhook_save", change: "events" },
            { kind: "chat_webhook_save", change: "replaced" },
            { kind: "chat_webhook_remove" },
        ]);
    });

    it.each([
        "https://exemplo.com/api/webhooks/1/abc",
        "http://discord.com/api/webhooks/1/abc",
        "https://discord.com.exemplo.com/api/webhooks/1/abc",
        "",
    ])("refuses the URL %s", async (url) => {
        const response = await put({ url, events: EVENTS });

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe("CHAT_WEBHOOK_URL_INVALID");
        expect(fake.writes).toEqual([]);
    });

    it.each([
        { url: URL_WITH_TOKEN, events: [] },
        { url: URL_WITH_TOKEN, events: ["runner_offline"] },
        { url: URL_WITH_TOKEN, events: ["unknown"] },
        { url: 1, events: EVENTS },
        { url: URL_WITH_TOKEN },
    ])("refuses the body %j", async (body) => {
        const response = await put(body);

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });

    it("asks for the URL when there is none to keep", async () => {
        const response = await put({ events: EVENTS });

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe("CHAT_WEBHOOK_URL_REQUIRED");
    });

    it("switches the URL off without the key", async () => {
        envStub.CREDENTIALS_ENCRYPTION_KEY = "invalid";

        const read = await (await get()).json();
        const saved = await put({ url: URL_WITH_TOKEN, events: EVENTS });

        expect(read.data.encryptionEnabled).toBe(false);
        expect(saved.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(saved)).toBe(
            "CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED"
        );
        expect(fake.writes).toEqual([]);
    });
});

describe("DELETE and test", () => {
    it("answers 404 without a webhook", async () => {
        for (const response of [await remove(), await test()]) {
            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await errorCode(response)).toBe("CHAT_WEBHOOK_NOT_FOUND");
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("removes the sealed URL, even without the key", async () => {
        await put({ url: URL_WITH_TOKEN, events: EVENTS });
        envStub.CREDENTIALS_ENCRYPTION_KEY = "invalid";

        const tested = await test();
        const removed = await remove();

        expect(tested.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(removed.status).toBe(ACCEPTED);
        expect(fake.documents.get(storedKey)?.sealed).toBeNull();
    });

    it("tests the saved webhook, keeping and then clearing the error", async () => {
        await put({ url: URL_WITH_TOKEN, events: EVENTS });
        recordBoardActivityMock.mockClear();
        answer(REFUSED);

        const refused = await (await test()).text();
        const afterRefusal = await (await get()).json();
        answer(ACCEPTED);
        const accepted = await (await test()).json();

        expect(JSON.parse(refused).data).toEqual({
            accepted: false,
            lastError: {
                at: expect.any(String),
                reason: "http",
                status: REFUSED,
            },
        });
        expect(refused).not.toContain("fake-token");
        expect(afterRefusal.data.lastError).toEqual(
            JSON.parse(refused).data.lastError
        );
        expect(accepted.data).toEqual({ accepted: true, lastError: null });
        expect(fake.documents.get(storedKey)?.lastError).toBeNull();
        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });
});
