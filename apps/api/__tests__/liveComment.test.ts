/** biome-ignore-all lint/style/noMagicNumbers: counts are the fixtures of these cases; naming each one would hide what the case proves. */
import { RUN_PENDING_MESSAGES_MAX } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);
const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);

const NOW = new Date("2026-12-23T10:00:00.000Z");
const CARD = {
    id: "b1__search-cards",
    boardId: "b1",
    stageKey: "develop",
    lane: "stage",
} as Parameters<typeof cardEventRepository.appendLiveComment>[0]["card"];
const AUTHOR = { kind: "person" as const, userId: "u1", login: "octo" };
const RUNNER = { id: "runnerA", name: "mac" };

function seedRun(extra: Record<string, unknown> = {}) {
    fake.seed("run/r1", {
        kind: "card",
        boardId: "b1",
        cardId: CARD.id,
        stageKey: "develop",
        executor: "local",
        status: "running",
        active: true,
        runnerId: RUNNER.id,
        acceptsMessages: true,
        pendingMessages: [],
        runnerFinishedAt: null,
        queuedAt: NOW,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        ...extra,
    });
}

const PICTURE = {
    id: "f1",
    name: "tela.png",
    contentType: "image/png",
    size: 10,
} as const;

const send = (runId = "r1", attachments: (typeof PICTURE)[] = []) =>
    cardEventRepository.appendLiveComment({
        card: CARD,
        author: AUTHOR,
        markdown: "Rode só os testes do runner.",
        attachments,
        runId,
        now: NOW,
    });

async function sendPending(): Promise<string> {
    const sent = await send();
    if (!sent.ok) {
        throw new Error(sent.code);
    }
    return sent.event.id;
}

const deliveryOf = (eventId: string) =>
    fake.documents.get(`cardEvent/${eventId}`)?.delivery;

const pendingOf = () => fake.documents.get("run/r1")?.pendingMessages;

const beat = (delivered?: string[]) =>
    runnerRepository.recordTurns(RUNNER, "r1", { turns: 1, delivered }, NOW);

beforeEach(() => {
    fake.reset();
    fake.seed(`card/${CARD.id}`, { activeRunId: "r1", updatedAt: null });
});

describe("cardEventRepository.appendLiveComment", () => {
    it("files the comment as pending and lists it on the run", async () => {
        seedRun();

        const sent = await send();

        expect(sent).toMatchObject({
            ok: true,
            event: {
                type: "comment",
                runId: null,
                stageKey: "develop",
                delivery: { runId: "r1", status: "pending" },
            },
        });
        expect(pendingOf()).toEqual([sent.ok && sent.event.id]);
    });

    it.each([
        ["a run that does not exist", "nope", {}, "CARD_RUN_NOT_ACTIVE"],
        [
            "a run of another card",
            "r1",
            { cardId: "b1__other" },
            "CARD_RUN_NOT_ACTIVE",
        ],
        [
            "a run still waiting for a runner",
            "r1",
            { runnerId: null, acceptsMessages: false },
            "CARD_RUN_NOT_ACTIVE",
        ],
        [
            "a cloud run",
            "r1",
            { executor: "cloud", runnerId: null },
            "LIVE_COMMENT_CLOUD_RUN",
        ],
        [
            "a runner that predates live messages",
            "r1",
            { acceptsMessages: false },
            "LIVE_COMMENT_RUNNER_OUTDATED",
        ],
        [
            "an old runner whose run already ended",
            "r1",
            { acceptsMessages: false, active: false },
            "CARD_RUN_NOT_ACTIVE",
        ],
        [
            "a run already waiting on the maximum",
            "r1",
            {
                pendingMessages: Array.from(
                    { length: RUN_PENDING_MESSAGES_MAX },
                    (_, index) => `e${index}`
                ),
            },
            "LIVE_COMMENT_LIMIT_REACHED",
        ],
    ])("refuses %s and writes nothing", async (_case, runId, run, code) => {
        seedRun(run);

        await expect(send(runId)).resolves.toEqual({ ok: false, code });
        expect(fake.writes).toEqual([]);
    });

    it.each([
        ["the run closed", { active: false }],
        ["the runner finished", { runnerFinishedAt: NOW }],
    ])("files the comment as undelivered once %s", async (_case, run) => {
        seedRun(run);

        const sent = await send();

        expect(sent).toMatchObject({
            ok: true,
            event: { delivery: { status: "undelivered" } },
        });
        expect(pendingOf()).toEqual([]);
    });
});

describe("a comment with pictures sent to the session", () => {
    const seedUpload = (ownerId: string) =>
        fake.seed("pendingUpload/f1", {
            ownerId,
            boardId: "b1",
            removing: false,
        });

    it("links the pictures along with the delivery", async () => {
        seedRun();
        seedUpload("u1");

        const sent = await send("r1", [PICTURE]);

        expect(sent).toMatchObject({
            ok: true,
            event: {
                attachments: [PICTURE],
                delivery: { runId: "r1", status: "pending" },
            },
        });
        expect(fake.documents.has("pendingUpload/f1")).toBe(false);
        expect(fake.documents.get(`card/${CARD.id}`)?.attachmentEventId).toBe(
            sent.ok && sent.event.id
        );
    });

    it("refuses a picture of someone else and writes nothing", async () => {
        seedRun();
        seedUpload("u2");

        await expect(send("r1", [PICTURE])).resolves.toEqual({
            ok: false,
            code: "CARD_COMMENT_ATTACHMENT_INVALID",
        });
        expect(fake.writes).toEqual([]);
        expect(pendingOf()).toEqual([]);
    });
});

describe("delivery confirmation", () => {
    it("marks the comment delivered, drops it from the run and moves the card", async () => {
        seedRun();
        const eventId = await sendPending();

        const checked = await beat([eventId, "unknown"]);

        expect(checked).toMatchObject({
            ok: true,
            run: { pendingMessages: [] },
        });
        expect(deliveryOf(eventId)).toEqual({
            runId: "r1",
            status: "delivered",
            deliveredAt: NOW,
        });
        expect(pendingOf()).toEqual([]);
        expect(fake.documents.get(`card/${CARD.id}`)?.updatedAt).toEqual(NOW);
        expect(fake.documents.has("board/b1")).toBe(true);
    });

    it("costs no read of a comment on a beat that confirms nothing", async () => {
        seedRun();
        await sendPending();
        fake.reads.length = 0;

        await beat();

        expect(fake.reads).toEqual(["run/r1"]);
    });

    it("turns an undelivered comment into delivered when the confirmation is late", async () => {
        seedRun();
        const eventId = await sendPending();
        await runRepository.stopOnCard(
            CARD.id,
            { userId: "u1", login: "octo" },
            NOW
        );
        expect(deliveryOf(eventId)).toMatchObject({ status: "undelivered" });
        expect(pendingOf()).toEqual([eventId]);

        await beat([eventId]);

        expect(deliveryOf(eventId)).toMatchObject({ status: "delivered" });
        expect(pendingOf()).toEqual([]);
    });

    it("ignores a confirmation after the runner finished", async () => {
        seedRun({ runnerFinishedAt: NOW, pendingMessages: ["e1"] });

        await beat(["e1"]);

        expect(pendingOf()).toEqual(["e1"]);
    });

    it("takes the confirmations that come with the finish", async () => {
        seedRun();
        const eventId = await sendPending();

        await runnerRepository.finishRun(
            RUNNER,
            "r1",
            {
                turns: 2,
                sandboxed: null,
                sessionId: null,
                worktreeKept: false,
                delivered: [eventId],
            },
            NOW
        );

        expect(deliveryOf(eventId)).toMatchObject({ status: "delivered" });
        expect(pendingOf()).toEqual([]);
    });

    it("marks what is waiting as undelivered when the stage closes", async () => {
        seedRun();
        const eventId = await sendPending();
        fake.documents.delete(`card/${CARD.id}`);

        await runRepository.finishOnCard({
            runId: "r1",
            close: {
                status: "finished",
                outcome: "success",
                endReason: "agent",
                stoppedBy: null,
            },
            plan: () => {
                throw new Error("a card that is gone is not planned");
            },
            config: {} as never,
            now: NOW,
        });

        expect(deliveryOf(eventId)).toMatchObject({ status: "undelivered" });
    });
});

describe("cardEventRepository.listPendingComments", () => {
    it("returns only the comments of the run still waiting", async () => {
        seedRun();
        const first = await sendPending();
        const second = await sendPending();
        await beat([first]);

        const pending = await cardEventRepository.listPendingComments("r1", [
            first,
            second,
        ]);

        expect(pending.map((event) => event.id)).toEqual([second]);
    });
});
