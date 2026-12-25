import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { notifyStageResult } = await import(
    "@/(shared)/lib/board-notifications"
);

const AT = new Date("2026-11-30T12:00:00.000Z");
const MEMBERS = ["u1", "u2"];
const PUSH_PRIVATE_KEY = "QhDGPjk6jtX0FKUg8KdGG_I9agSldQFdKcLNRUVm_sU";

const BOARD = {
    id: "b1",
    name: "agent-board",
    config: {
        stages: [
            { key: "develop", column: "Desenvolvimento" },
            { key: "review", column: "Revisão" },
        ],
    },
} as never;

function seedBoard() {
    fake.seed("card/b1__login", {
        boardId: "b1",
        slug: "login",
        title: "Login pelo GitHub",
        lane: "stage",
        stageKey: "review",
        state: "queued",
        lastRun: {
            id: "r1",
            stageKey: "develop",
            status: "finished",
            outcome: "success",
            endReason: "agent",
            stoppedByLogin: null,
            finishedAt: AT,
        },
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
    });
    for (const userId of MEMBERS) {
        fake.seed(`boardMember/b1__${userId}`, {
            boardId: "b1",
            role: "operator",
            status: "active",
            login: userId,
            userId,
            githubRole: "write",
            createdAt: AT,
            updatedAt: AT,
            deletedAt: null,
        });
        fake.seed(`user/${userId}`, {
            reference_id: `uid-${userId}`,
            preferences: {
                notifications: { stage_finished: true, card_moved: true },
            },
            createdAt: AT,
            updatedAt: AT,
            deletedAt: null,
        });
    }
}

const RESULT = {
    ignored: false,
    cardId: "b1__login",
    lane: "stage",
    retries: 0,
    nextRunId: null,
    next: null,
    cycle: null,
} as const;

const settleBackgroundWork = () =>
    new Promise<void>((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
    fake.reset();
    seedBoard();
    vi.stubEnv("WEB_PUSH_VAPID_PRIVATE_KEY", PUSH_PRIVATE_KEY);
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("notifyStageResult read budget", () => {
    it("reads the card, the members and each profile once, for every notice of the run", async () => {
        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "success",
            result: RESULT,
        });
        await settleBackgroundWork();

        expect(fake.reads).toEqual([
            "card/b1__login",
            "chatWebhook/b1",
            "boardMember?query",
            "user/u1",
            "user/u2",
        ]);
        const written = fake.writes
            .filter((write) => write.path.startsWith("notification/"))
            .map((write) => write.path)
            .sort();
        expect(written).toEqual([
            "notification/card_moved_r1_u1",
            "notification/card_moved_r1_u2",
            "notification/stage_finished_r1_u1",
            "notification/stage_finished_r1_u2",
        ]);
    });

    it("soma uma consulta de inscrições quando o aviso vai também para o celular", async () => {
        fake.seed("card/b1__login", {
            ...fake.documents.get("card/b1__login"),
            state: "waiting_input",
        });

        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "success",
            result: RESULT,
        });
        await settleBackgroundWork();

        expect(fake.reads).toEqual([
            "card/b1__login",
            "chatWebhook/b1",
            "boardMember?query",
            "user/u1",
            "user/u2",
            "pushSubscription?query",
        ]);
    });

    it("não lê inscrição nem cria token quando ninguém quer o push", async () => {
        for (const userId of MEMBERS) {
            fake.seed(`user/${userId}`, {
                ...fake.documents.get(`user/${userId}`),
                preferences: {
                    notifications: { push: { waiting_input: false } },
                },
            });
        }
        fake.seed("card/b1__login", {
            ...fake.documents.get("card/b1__login"),
            state: "waiting_input",
        });

        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "success",
            result: RESULT,
        });
        await settleBackgroundWork();

        expect(fake.reads).not.toContain("pushSubscription?query");
        expect(
            fake.writes.filter((write) =>
                write.path.startsWith("pushReplyToken/")
            )
        ).toEqual([]);
    });

    it("não lê inscrição nenhuma sem a chave VAPID", async () => {
        vi.stubEnv("WEB_PUSH_VAPID_PRIVATE_KEY", "");
        fake.seed("card/b1__login", {
            ...fake.documents.get("card/b1__login"),
            state: "waiting_input",
        });

        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "success",
            result: RESULT,
        });
        await settleBackgroundWork();

        expect(fake.reads).not.toContain("pushSubscription?query");
    });

    describe("the question of a waiting card", () => {
        const seedWaiting = (extra: Record<string, unknown>) => {
            fake.seed("card/b1__login", {
                ...fake.documents.get("card/b1__login"),
                state: "waiting_input",
                pendingAsk: { eventId: "q1", stageKey: "develop", count: 1 },
                ...extra,
            });
            fake.seed("cardEvent/q1", {
                cardId: "b1__login",
                type: "question",
                questions: [
                    {
                        question: "Qual?",
                        header: "H",
                        options: [{ label: "A" }, { label: "B" }],
                        recommended: 0,
                    },
                ],
                createdAt: AT,
                updatedAt: AT,
                deletedAt: null,
            });
        };
        const run = async () => {
            await notifyStageResult({
                board: BOARD,
                maxStageRetries: 2,
                runId: "r1",
                outcome: "success",
                result: RESULT,
            });
            await settleBackgroundWork();
        };

        it("adds one read, of the event, for a single question outside a cycle", async () => {
            seedWaiting({ cycleId: null });

            await run();

            expect(fake.reads).toEqual([
                "card/b1__login",
                "cardEvent/q1",
                "chatWebhook/b1",
                "boardMember?query",
                "user/u1",
                "user/u2",
                "pushSubscription?query",
            ]);
        });

        it.each([
            ["two questions", { pendingAsk: { eventId: "q1", count: 2 } }],
            ["a cycle", { cycleId: "c1" }],
        ])("reads no event for %s", async (_name, extra) => {
            seedWaiting(extra);

            await run();

            expect(fake.reads).not.toContain("cardEvent/q1");
        });
    });
});
