import type { RunnerDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, runFixture, runnerFixture } from "./runnerFixtures";

const {
    resolveApiActorMock,
    findByReferenceIdMock,
    listByUserMock,
    findRunsByIdsMock,
    listBoardsByIdsMock,
    revokeOwnedMock,
    createRegistrationMock,
} = vi.hoisted(() => ({
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    listByUserMock: vi.fn(),
    findRunsByIdsMock: vi.fn(),
    listBoardsByIdsMock: vi.fn(),
    revokeOwnedMock: vi.fn(),
    createRegistrationMock: vi.fn(),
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

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        listByIds: (...args: unknown[]) => listBoardsByIdsMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        listByUser: (...args: unknown[]) => listByUserMock(...args),
        findRunsByIds: (...args: unknown[]) => findRunsByIdsMock(...args),
        revokeOwned: (...args: unknown[]) => revokeOwnedMock(...args),
        createRegistration: (...args: unknown[]) =>
            createRegistrationMock(...args),
    },
}));

const { GET: LIST } = await import("@/app/(routes)/runners/route");
const { DELETE: REVOKE } = await import("@/app/(routes)/runners/[id]/route");
const { POST: REGISTRATION } = await import(
    "@/app/(routes)/runners/registrations/route"
);

type Person = "octo";

const NO_CONTENT = 204;
const CODE_TTL_MS = 600_000;
const DISPLAYED_CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;

const profileOf = (person: Person) => ({
    id: `p-${person}`,
    reference_id: `uid-${person}`,
    github: null,
});

function request(as: Person, method = "GET"): NextRequest {
    return {
        method,
        url: "http://localhost:3002/runners",
        headers: new Headers({
            "x-test-actor": `uid-${as}`,
        }),
        json: () => Promise.resolve({}),
        text: () => Promise.resolve("{}"),
    } as unknown as NextRequest;
}

beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        listByUserMock,
        findRunsByIdsMock,
        listBoardsByIdsMock,
        revokeOwnedMock,
        createRegistrationMock,
    ]) {
        mock.mockReset();
    }
    resolveApiActorMock.mockImplementation((req: NextRequest) =>
        Promise.resolve({ uid: req.headers.get("x-test-actor") })
    );
    findByReferenceIdMock.mockImplementation((uid: string) =>
        Promise.resolve(profileOf(uid.replace("uid-", "") as Person))
    );
    findRunsByIdsMock.mockResolvedValue(new Map());
    listBoardsByIdsMock.mockResolvedValue([]);
});

const LISTED_SLOTS = 3;

describe("GET /runners", () => {
    it("lists the person's runners without any secret or owner id", async () => {
        const busy = runnerFixture({
            id: "busy",
            slots: LISTED_SLOTS,
            currentRunIds: ["run1", "run2"],
        });
        listByUserMock.mockResolvedValue([runnerFixture(), busy]);
        findRunsByIdsMock.mockResolvedValue(
            new Map([
                ["run1", runFixture({ runnerId: "busy" })],
                [
                    "run2",
                    runFixture({
                        id: "run2",
                        runnerId: "busy",
                        slug: "other-card",
                        cardId: "agent-board-demo--sample-app__other-card",
                        stageKey: "develop",
                    }),
                ],
            ])
        );

        listBoardsByIdsMock.mockResolvedValue([
            { id: "agent-board-demo--sample-app", name: "demo/sample-app" },
        ]);

        const response = await LIST(request("octo"));
        const body = (await response.json()) as { data: RunnerDTO[] };
        const raw = JSON.stringify(body);

        expect(listByUserMock).toHaveBeenCalledWith("p-octo");
        expect(raw).not.toContain("tokenHash");
        expect(raw).not.toContain("userId");
        const listed = body.data.find((runner) => runner.id === "busy");
        expect(listed?.slots).toBe(LISTED_SLOTS);
        expect(listed?.currentRuns).toEqual([
            {
                kind: "card",
                boardId: "agent-board-demo--sample-app",
                boardName: "demo/sample-app",
                cardId: "agent-board-demo--sample-app__search-cards",
                slug: "search-cards",
                stageKey: "analyze",
            },
            {
                kind: "card",
                boardId: "agent-board-demo--sample-app",
                boardName: "demo/sample-app",
                cardId: "agent-board-demo--sample-app__other-card",
                slug: "other-card",
                stageKey: "develop",
            },
        ]);
        expect(body.data.every((runner) => runner.online)).toBe(true);
    });

    it("reads the boards of the active runs in one call and nulls a missing one", async () => {
        listByUserMock.mockResolvedValue([
            runnerFixture({ id: "busy", currentRunIds: ["a", "b", "c"] }),
        ]);
        findRunsByIdsMock.mockResolvedValue(
            new Map([
                ["a", runFixture({ id: "a", boardId: "b1" })],
                ["b", runFixture({ id: "b", boardId: "gone" })],
                ["c", runFixture({ id: "c", boardId: "stale", active: false })],
            ])
        );
        listBoardsByIdsMock.mockResolvedValue([{ id: "b1", name: "acme/app" }]);

        const response = await LIST(request("octo"));
        const body = (await response.json()) as { data: RunnerDTO[] };

        expect(listBoardsByIdsMock).toHaveBeenCalledTimes(1);
        expect(listBoardsByIdsMock).toHaveBeenCalledWith(["b1", "gone"]);
        expect(body.data[0]?.currentRuns.map((run) => run.boardName)).toEqual([
            "acme/app",
            null,
        ]);
    });

    it("returns the health a runner reported, and null for one that did not", async () => {
        const health = {
            claude: { installed: true, version: "2.1.321" },
            login: {
                status: "valid",
                kind: "interactive",
                expiresAt: "2026-12-11T07:15:31.364Z",
            },
            git: { installed: true, version: "git" },
            gh: { installed: true, authenticated: true },
            node: { version: "v22" },
        } as const;
        listByUserMock.mockResolvedValue([
            runnerFixture({ id: "reported", health }),
            runnerFixture({ id: "older" }),
        ]);

        const response = await LIST(request("octo"));
        const body = (await response.json()) as { data: RunnerDTO[] };

        expect(body.data.find((r) => r.id === "reported")?.health).toEqual(
            health
        );
        expect(body.data.find((r) => r.id === "older")?.health).toBeNull();
    });
});

describe("DELETE /runners/[id]", () => {
    it("answers 404 for a runner that is not the person's", async () => {
        revokeOwnedMock.mockResolvedValue(false);

        const response = await REVOKE(request("octo", "DELETE"), {
            params: Promise.resolve({ id: "someone-elses" }),
        });

        expect(revokeOwnedMock).toHaveBeenCalledWith(
            "someone-elses",
            "p-octo",
            NOW
        );
        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await response.json()).toEqual({
            error: { code: "RUNNER_NOT_FOUND" },
        });
    });

    it("revokes the person's own runner", async () => {
        revokeOwnedMock.mockResolvedValue(true);

        const response = await REVOKE(request("octo", "DELETE"), {
            params: Promise.resolve({ id: "runnerA" }),
        });

        expect(response.status).toBe(NO_CONTENT);
    });
});

describe("POST /runners/registrations", () => {
    it("returns a ten-minute code and stores only its hash", async () => {
        const response = await REGISTRATION(request("octo", "POST"));
        const body = (await response.json()) as {
            data: { code: string; expiresAt: string };
        };

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(body.data.code).toMatch(DISPLAYED_CODE);
        expect(body.data.expiresAt).toBe(
            new Date(NOW.getTime() + CODE_TTL_MS).toISOString()
        );
        const [stored] = createRegistrationMock.mock.calls[0] as [
            { userId: string; codeHash: string },
        ];
        expect(stored.userId).toBe("p-octo");
        expect(stored.codeHash).toMatch(SHA256_HEX);
        expect(JSON.stringify(stored)).not.toContain(
            body.data.code.replace("-", "")
        );
    });
});
