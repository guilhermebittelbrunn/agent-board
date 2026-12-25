/** biome-ignore-all lint/style/noMagicNumbers: orders and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";

const {
    checkMock,
    executorMock,
    triggerMock,
    emitMock,
    appendMock,
    cyclesMock,
    clearMock,
} = vi.hoisted(() => ({
    checkMock: vi.fn(),
    executorMock: vi.fn(),
    triggerMock: vi.fn(),
    emitMock: vi.fn(),
    appendMock: vi.fn(),
    cyclesMock: vi.fn(),
    clearMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/orchestrator/absent-trigger", () => ({
    checkAbsentTrigger: checkMock,
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: executorMock,
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: triggerMock,
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    emitBoardNotifications: emitMock,
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-events", () => ({
    appendBoardUpdate: appendMock,
}));
vi.mock("@/(shared)/lib/backlog-sync", () => ({ syncBacklog: vi.fn() }));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {},
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { clearStartOnRelease: clearMock },
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: { listByBoard: cyclesMock },
}));

const { releaseCards } = await import("@/(shared)/lib/orchestrator/release");

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (!config) {
    throw new Error("the sample board config must parse");
}
const board = {
    id: "b1",
    name: "Board",
    config,
} as unknown as Parameters<typeof releaseCards>[0]["board"];
const NOW = new Date("2026-12-24T12:00:00.000Z");
const MARK = {
    userId: "u1",
    login: "octo",
    githubId: "7",
    at: "2026-12-23T10:00:00.000Z",
};

const card = (slug: string, patch: Record<string, unknown> = {}) =>
    ({
        id: `b1__${slug}`,
        slug,
        title: slug,
        stageKey: null,
        lane: "tasks",
        orphan: false,
        ready: true,
        activeRunId: null,
        cycleId: null,
        blockers: [],
        order: 0,
        movedAt: null,
        spec: { dependsOn: ["a"] },
        startOnRelease: MARK,
        ...patch,
    }) as unknown as CardRecord;

const release = (cards: CardRecord[], released = cards, lastAttempt = false) =>
    releaseCards({
        board,
        cards,
        released,
        indexSha: "idx",
        lastAttempt,
        now: NOW,
    });

const drafts = () =>
    (emitMock.mock.calls[0]?.[1] ?? []).map(
        (draft: { dedupeKey: string; params: { outcome: string } }) => [
            draft.params.outcome,
            draft.dedupeKey,
        ]
    );

beforeEach(() => {
    for (const mock of [
        checkMock,
        executorMock,
        triggerMock,
        emitMock,
        appendMock,
        cyclesMock,
        clearMock,
    ]) {
        mock.mockReset();
    }
    cyclesMock.mockResolvedValue([]);
    checkMock.mockResolvedValue({ ok: true, login: "octo" });
    executorMock.mockResolvedValue({ ok: true });
    triggerMock.mockImplementation(({ slug }: { slug: string }) =>
        Promise.resolve({
            ok: true,
            card: card(slug, { lane: "stage", stageKey: "analyze" }),
        })
    );
});

describe("releaseCards", () => {
    it("starts a marked card in the first stage with the credential of who marked it", async () => {
        const result = await release([card("b")]);

        expect(result.started).toBe(1);
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "b",
                stageKey: "analyze",
                by: { userId: "u1", login: "octo" },
                trigger: "dependency",
            })
        );
        expect(appendMock.mock.calls[0]?.[1]).toBe(
            'Começou sozinho: a dependência `a` foi entregue. @octo tinha marcado "Começar quando liberar".'
        );
        expect(drafts()).toEqual([["started", "b1__b_idx"]]);
        expect(clearMock).not.toHaveBeenCalled();
    });

    it("follows the order of Tasks", async () => {
        await release([card("second", { order: 2 }), card("first")]);

        expect(triggerMock.mock.calls.map(([input]) => input.slug)).toEqual([
            "first",
            "second",
        ]);
    });

    it("tells a released card without a mark and one waiting for approval", async () => {
        await release([
            card("free", { startOnRelease: null }),
            card("proposed", { ready: false }),
        ]);

        expect(triggerMock).not.toHaveBeenCalled();
        expect(drafts()).toEqual([
            ["ready", "b1__free_idx"],
            ["approval", "b1__proposed_idx"],
        ]);
    });

    it.each([
        ["role_lost", () => checkMock.mockResolvedValue(lost)],
        [
            "no_executor",
            () => executorMock.mockResolvedValue({ ok: false, refusal: "x" }),
        ],
        [
            "refused",
            () =>
                triggerMock.mockResolvedValue({
                    ok: false,
                    code: "CARD_BRANCH_INVALID",
                }),
        ],
    ])(
        "notifies %s, writes why and clears the mark",
        async (outcome, arrange) => {
            arrange();

            await release([card("b")]);

            expect(drafts()).toEqual([[outcome, `b1__b_${MARK.at}`]]);
            expect(appendMock.mock.calls[0]?.[1]).toContain(
                "Foi liberada, mas não começou"
            );
            expect(clearMock).toHaveBeenCalledWith("b1__b", MARK.at);
        }
    );

    it("keeps the mark while GitHub is down, and gives up on the last attempt", async () => {
        checkMock.mockResolvedValue({
            ok: false,
            reason: "unavailable",
            code: "GITHUB_UNAVAILABLE",
        });

        const result = await release([card("b")]);

        expect(result.postponed.map(({ slug }) => slug)).toEqual(["b"]);
        expect(clearMock).not.toHaveBeenCalled();
        expect(drafts()).toEqual([["ready", "b1__b_idx"]]);

        emitMock.mockReset();
        await release([card("b")], [], true);

        expect(drafts()).toEqual([["refused", `b1__b_${MARK.at}`]]);
        expect(clearMock).toHaveBeenCalled();
    });

    it("ignores a card someone else changed meanwhile", async () => {
        triggerMock.mockResolvedValue({ ok: false, code: "CARD_RUN_ACTIVE" });

        await release([card("b")], []);

        expect(appendMock).not.toHaveBeenCalled();
        expect(clearMock).not.toHaveBeenCalled();
    });

    it("keeps the round going when one card fails, and leaves that one to be tried again", async () => {
        triggerMock.mockRejectedValueOnce(new Error("firestore down"));

        const result = await release([
            card("first"),
            card("second", { order: 2 }),
        ]);

        expect(result.started).toBe(1);
        expect(result.postponed.map((left) => left.slug)).toEqual(["first"]);
        expect(drafts()).toContainEqual(["started", "b1__second_idx"]);
        expect(clearMock).not.toHaveBeenCalled();
    });

    it("leaves the items of an active cycle alone", async () => {
        cyclesMock.mockResolvedValue([
            { status: "running", items: [{ slug: "b" }] },
        ]);

        await release([card("b")]);

        expect(triggerMock).not.toHaveBeenCalled();
        expect(drafts()).toEqual([]);
    });

    it("reads nothing when nothing was released nor marked", async () => {
        await release([card("b", { startOnRelease: null })], []);

        expect(cyclesMock).not.toHaveBeenCalled();
        expect(emitMock).not.toHaveBeenCalled();
    });
});

const lost = { ok: false, reason: "role_lost" };
