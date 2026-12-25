import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { newRunDocument } = await import("@/(shared)/mappers/run.mapper");
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);

const SUFFIX_LENGTH = 8;
const SUFFIX = randomUUID().slice(0, SUFFIX_LENGTH);
const BOARD_ID = `emu-steering-${SUFFIX}`;
const RUNNER = { id: `emu-steering-runner-${SUFFIX}`, name: "mac" };
const AT = new Date("2026-12-23T10:00:00.000Z");
const PERSON = { userId: "p1", login: "octo" };
const ROUNDS = 5;
const used: [string, string][] = [];

const db = () => getFirestoreAdmin();

async function seedRunningCard(slug: string) {
    const cardId = `${BOARD_ID}__${slug}`;
    const runId = `emu-steering-${SUFFIX}-${slug}`;
    used.push(["card", cardId], ["run", runId]);
    await db()
        .collection("run")
        .doc(runId)
        .set({
            ...newRunDocument(
                {
                    kind: "card",
                    discoveryId: null,
                    auditId: null,
                    boardId: BOARD_ID,
                    cardId,
                    slug,
                    stageKey: "develop",
                    command: "/develop",
                    agent: null,
                    model: "opus",
                    effort: "high",
                    maxTurns: 100,
                    branch: `feat/${slug}`,
                    trigger: "drag",
                    triggeredBy: PERSON,
                    cycleId: null,
                    requestedExecutor: "auto",
                    modelOverride: null,
                    verify: null,
                },
                AT
            ),
            executor: "local",
            status: "running",
            runnerId: RUNNER.id,
            acceptsMessages: true,
        });
    await db().collection("card").doc(cardId).set({
        boardId: BOARD_ID,
        slug,
        lane: "stage",
        stageKey: "develop",
        state: "running",
        activeRunId: runId,
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
    });
    const card = await cardRepository.findById(cardId);
    if (card === null) {
        throw new Error("card was not seeded");
    }
    return { card, cardId, runId };
}

async function send(seeded: Awaited<ReturnType<typeof seedRunningCard>>) {
    const sent = await cardEventRepository.appendLiveComment({
        card: seeded.card,
        author: { kind: "person", ...PERSON },
        markdown: "oi",
        attachments: [],
        runId: seeded.runId,
        now: AT,
    });
    if (!sent.ok) {
        throw new Error(sent.code);
    }
    used.push(["cardEvent", sent.event.id]);
    return sent.event.id;
}

const deliveryOf = async (eventId: string) =>
    (await db().collection("cardEvent").doc(eventId).get()).data()?.delivery;

afterAll(async () => {
    await Promise.all(
        used.map(([collection, id]) =>
            db().collection(collection).doc(id).delete()
        )
    );
    await db().collection("board").doc(BOARD_ID).delete();
});

describe("a comment sent while the run closes", () => {
    it("never stays waiting on a closed run", async () => {
        for (let round = 0; round < ROUNDS; round++) {
            const seeded = await seedRunningCard(`race-${round}`);

            const [eventId] = await Promise.all([
                send(seeded),
                runRepository.stopOnCard(seeded.cardId, PERSON, AT),
            ]);

            expect(await deliveryOf(eventId)).toMatchObject({
                status: "undelivered",
            });
        }
    });

    it("reads as delivered when the confirmation arrives after the close", async () => {
        const seeded = await seedRunningCard("late");
        const eventId = await send(seeded);
        await runRepository.stopOnCard(seeded.cardId, PERSON, AT);

        await runnerRepository.recordTurns(
            RUNNER,
            seeded.runId,
            { turns: 1, delivered: [eventId] },
            AT
        );

        expect(await deliveryOf(eventId)).toMatchObject({
            status: "delivered",
        });
    });
});
