/** biome-ignore-all lint/style/noMagicNumbers: instants and counts are the fixtures of these cases. */
import { parseBoardConfig } from "@repo/kanban-contract";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { hashRunSecretForTest, RUN_SECRET } from "./agentRunFixtures";

const { fake, tasks, github } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return {
        fake: createFakeFirestore(),
        github: { client: null as object | null },
        tasks: [] as (() => Promise<void>)[],
    };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
    after: (task: () => Promise<void>) => tasks.push(task),
}));
vi.mock("@/env", () => ({ env: { FIREBASE_STORAGE_BUCKET: "" } }));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => github.client,
}));
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => false,
    signReadUrl: vi.fn(),
}));

const { POST: CLAIM } = await import("@/app/(routes)/runner/claim/route");

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
const HOUR_MS = 3_600_000;

function seedRunner(userId: string) {
    const at = new Date();
    fake.seed("runner/runnerA", {
        userId,
        name: "mac",
        tokenHash: hashRunSecretForTest(RUN_SECRET),
        tokenLast4: "abcd",
        lastSeenAt: at,
        currentRunIds: [],
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
    });
}

/** A board of the person with one run of someone else, so the claim itself finds nothing. */
function seedBusyBoard(userId: string) {
    const at = new Date();
    fake.seed("board/b1", {
        name: "sample-app",
        repository: { owner: "agent-board-demo", name: "sample-app" },
        config,
        activeRunCount: 1,
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
    });
    fake.seed("boardMember/m1", {
        boardId: "b1",
        userId,
        status: "active",
        role: "member",
        githubRole: "write",
        createdAt: at,
        updatedAt: at,
    });
    fake.seed("run/other", {
        kind: "card",
        boardId: "b1",
        cardId: "b1__a",
        slug: "a",
        stageKey: "develop",
        executor: "local",
        status: "running",
        active: true,
        runnerId: "runnerB",
        triggeredBy: { userId: "someone-else", login: "octo" },
        queuedAt: at,
        startedAt: at,
        claimedAt: at,
        deadlineAt: new Date(at.getTime() + HOUR_MS),
        createdAt: at,
        updatedAt: at,
    });
}

async function poll() {
    const response = await CLAIM({
        headers: new Headers({
            authorization: `Bearer kbl_runnerA_${RUN_SECRET}`,
        }),
        text: () => Promise.resolve("{}"),
        json: () => Promise.resolve({}),
        body: null,
    } as unknown as NextRequest);
    const beforeResponse = fake.reads.length;
    for (const task of tasks.splice(0)) {
        await task();
    }
    return { body: await response.json(), beforeResponse };
}

beforeEach(() => {
    fake.reset();
    tasks.length = 0;
    github.client = null;
});

describe("read budget of a runner poll", () => {
    it("costs three reads with nothing live, one of them after the response", async () => {
        seedRunner("u-idle");

        const { body, beforeResponse } = await poll();

        expect(body).toEqual({ data: { job: null } });
        expect(beforeResponse).toBe(2);
        expect(fake.reads).toEqual([
            "runner/runnerA",
            "run?query",
            "board?query",
        ]);
        expect(fake.writes).toEqual([]);
    });

    it("moves a live board of the person, and reads no board again in the same minute", async () => {
        seedRunner("u-busy");
        seedBusyBoard("u-busy");

        await poll();

        expect(fake.reads).toEqual([
            "runner/runnerA",
            "run?query",
            "board?query",
            "boardMember?query",
            "board/b1",
            "run?query",
        ]);
        expect(
            fake.writes.filter((write) => "clockMovedAt" in write.data)
        ).toHaveLength(1);

        fake.reads.length = 0;
        fake.writes.length = 0;
        await poll();

        expect(fake.reads).toEqual(["runner/runnerA", "run?query"]);
        expect(fake.writes).toEqual([]);
    });

    it("adds the pull request lock and two card queries on a board with that stage and no card on it", async () => {
        github.client = {};
        seedRunner("u-pr");
        seedBusyBoard("u-pr");

        await poll();

        expect(fake.reads).toEqual([
            "runner/runnerA",
            "run?query",
            "board?query",
            "boardMember?query",
            "board/b1",
            "run?query",
            "board/b1",
            "card?query",
            "card?query",
        ]);
        expect(fake.writes.map((write) => Object.keys(write.data))).toEqual([
            ["clockMovedAt"],
            ["pullRequestCheckedAt"],
        ]);
    });
});
