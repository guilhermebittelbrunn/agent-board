/** biome-ignore-all lint/style/noMagicNumbers: counts are the fixtures of these cases; naming each one would hide what the case proves. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerMemberWrite } from "@/(shared)/mappers/board-member.mapper";
import {
    createFakeBoardMemberRepository,
    type FakeBoardMemberRepository,
} from "./fakeBoardMemberRepository";

const { fake, boardStore, memberStore } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return {
        fake: createFakeFirestore(),
        boardStore: { boards: [] as unknown[] },
        memberStore: { current: null as unknown },
    };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        listByIds: (ids: string[]) =>
            Promise.resolve(
                (boardStore.boards as { id: string }[]).filter((board) =>
                    ids.includes(board.id)
                )
            ),
    },
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (
                    (memberStore.current as FakeBoardMemberRepository)
                        .repository as unknown as Record<string, unknown>
                )[property],
        }
    ),
}));

const { listWaitingOf } = await import("@/(shared)/lib/board-waiting");

const GITHUB = { id: "42", login: "octo", name: null, avatarUrl: null };
const PROFILE = { id: "p1", github: GITHUB } as never;
const AT = new Date("2026-12-14T10:00:00.000Z");
const WITH_PR = {
    id: "with-pr",
    config: {
        stages: [
            { key: "analyze", column: "Análise" },
            {
                key: "pr",
                column: "Aguardando PR",
                pullRequest: { base: "main" },
            },
        ],
    },
};
const WITHOUT_PR = {
    id: "without-pr",
    config: { stages: [{ key: "analyze", column: "Análise" }] },
};

let members: FakeBoardMemberRepository;

const seedMember = (boardId: string, githubRole: string | null) => {
    const write = ownerMemberWrite(
        boardId,
        { userId: "p1", github: GITHUB },
        "admin",
        AT
    );
    members.seed(write.id, { ...write.document, githubRole });
};

let cardCount = 0;
const seedCard = (boardId: string, fields: Record<string, unknown>) => {
    cardCount += 1;
    fake.seed(`card/${boardId}__c${cardCount}`, {
        boardId,
        deletedAt: null,
        lane: "stage",
        stageKey: "analyze",
        state: "idle",
        ...fields,
    });
};

beforeEach(() => {
    fake.reset();
    cardCount = 0;
    members = createFakeBoardMemberRepository();
    memberStore.current = members;
    boardStore.boards = [WITH_PR, WITHOUT_PR];
});

describe("listWaitingOf", () => {
    it("counts each card in one bucket only, by state", async () => {
        seedMember("with-pr", "admin");
        seedCard("with-pr", { state: "waiting_input" });
        seedCard("with-pr", { state: "waiting_input", stageKey: "pr" });
        seedCard("with-pr", { state: "failed", stageKey: "pr" });
        seedCard("with-pr", { state: "idle", stageKey: "pr" });
        seedCard("with-pr", { state: "running", stageKey: "pr" });
        seedCard("with-pr", { state: "queued", stageKey: "pr" });
        seedCard("with-pr", { state: "idle", stageKey: "analyze" });
        seedCard("with-pr", {
            state: "waiting_input",
            lane: "drafts",
            stageKey: null,
        });

        expect(await listWaitingOf(PROFILE)).toEqual([
            {
                boardId: "with-pr",
                waitingInput: 3,
                failed: 1,
                awaitingPullRequest: 1,
            },
        ]);
    });

    it("ignores deleted cards and cards of other boards", async () => {
        seedMember("with-pr", "admin");
        seedCard("with-pr", { state: "failed", deletedAt: AT });
        seedCard("other", { state: "failed" });

        expect(await listWaitingOf(PROFILE)).toEqual([
            {
                boardId: "with-pr",
                waitingInput: 0,
                failed: 0,
                awaitingPullRequest: 0,
            },
        ]);
    });

    it("skips the pull request count on a board without that stage", async () => {
        seedMember("without-pr", "admin");

        const result = await listWaitingOf(PROFILE);

        expect(result[0]?.awaitingPullRequest).toBe(0);
        expect(fake.reads.filter((read) => read === "card?count")).toHaveLength(
            2
        );
    });

    it("reads three counts per board with a pull request stage", async () => {
        seedMember("with-pr", "admin");

        await listWaitingOf(PROFILE);

        expect(fake.reads.filter((read) => read === "card?count")).toHaveLength(
            3
        );
    });

    it("leaves out members whose access was lost or never checked", async () => {
        seedMember("with-pr", "none");
        seedMember("without-pr", null);
        seedCard("with-pr", { state: "failed" });

        expect(await listWaitingOf(PROFILE)).toEqual([]);
    });

    it("leaves out boards that no longer exist", async () => {
        seedMember("gone", "admin");

        expect(await listWaitingOf(PROFILE)).toEqual([]);
    });

    it("answers empty without reading when the profile has no GitHub account", async () => {
        const result = await listWaitingOf({ id: "p1", github: null } as never);

        expect(result).toEqual([]);
        expect(fake.reads).toEqual([]);
    });
});
