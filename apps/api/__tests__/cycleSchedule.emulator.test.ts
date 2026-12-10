/** biome-ignore-all lint/style/noMagicNumbers: instants and days of the schedule are the fixtures of these cases. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { boardRepository } = await import(
    "@/(shared)/repositories/board.repository"
);

const RUN_ID = randomUUID();
const ON_ID = `emu-schedule-on-${RUN_ID}`;
const OFF_ID = `emu-schedule-off-${RUN_ID}`;
const OLD_ID = `emu-schedule-old-${RUN_ID}`;
const BROKEN_ID = `emu-schedule-broken-${RUN_ID}`;
const SLOT = new Date("2026-12-09T01:00:00.000Z");
const NOW = new Date("2026-12-09T01:05:00.000Z");

const db = () => getFirestoreAdmin();

const schedule = (enabled: boolean) => ({
    enabled,
    time: "22:00",
    days: [1, 2, 3, 4, 5],
    specCount: 3,
    timeZone: "America/Sao_Paulo",
    options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
    owner: { userId: "u1", login: "octo", githubId: "7" },
    armedAt: new Date("2026-12-07T12:00:00.000Z"),
    disabledReason: null,
    lastRun: null,
    updatedAt: new Date("2026-12-07T12:00:00.000Z"),
});

async function seed(id: string, enabled: boolean) {
    await db()
        .collection("board")
        .doc(id)
        .set({
            name: id,
            deletedAt: null,
            cycleSchedule: schedule(enabled),
        });
}

afterAll(async () => {
    await Promise.all(
        [ON_ID, OFF_ID, OLD_ID, BROKEN_ID].map((id) =>
            db().collection("board").doc(id).delete()
        )
    );
});

describe("cycle schedule against the Firestore emulator", () => {
    it("lets only one of two simultaneous claims take the slot", async () => {
        await seed(ON_ID, true);

        const claims = await Promise.all([
            boardRepository.claimCycleScheduleSlot(ON_ID, SLOT, NOW),
            boardRepository.claimCycleScheduleSlot(ON_ID, SLOT, NOW),
        ]);

        expect(claims.filter((claim) => claim !== null)).toHaveLength(1);
        const stored = (await db().collection("board").doc(ON_ID).get()).data();
        expect(stored?.cycleSchedule.lastRun).toMatchObject({
            outcome: "pending",
        });
    });

    it("refuses an older slot and records the result only for the claimed one", async () => {
        const older = new Date(SLOT.getTime() - 86_400_000);
        expect(
            await boardRepository.claimCycleScheduleSlot(ON_ID, older, NOW)
        ).toBeNull();

        await boardRepository.recordCycleScheduleRun(
            ON_ID,
            older,
            { outcome: "started" },
            NOW
        );
        let stored = (await db().collection("board").doc(ON_ID).get()).data();
        expect(stored?.cycleSchedule.lastRun.outcome).toBe("pending");

        await boardRepository.recordCycleScheduleRun(
            ON_ID,
            SLOT,
            { outcome: "started", cycleId: "c1" },
            NOW
        );
        stored = (await db().collection("board").doc(ON_ID).get()).data();
        expect(stored?.cycleSchedule.lastRun).toMatchObject({
            outcome: "started",
            cycleId: "c1",
        });
    });

    it("finds only the boards whose schedule is on, by the field of the map", async () => {
        await seed(OFF_ID, false);

        const ids = (await boardRepository.listWithCycleScheduleOn()).map(
            (board) => board.id
        );

        expect(ids).toContain(ON_ID);
        expect(ids).not.toContain(OFF_ID);
    });

    it("refuses a slot older than the last save", async () => {
        await seed(OLD_ID, true);
        const beforeSave = new Date("2026-12-07T01:00:00.000Z");

        expect(
            await boardRepository.claimCycleScheduleSlot(
                OLD_ID,
                beforeSave,
                NOW
            )
        ).toBeNull();
        const stored = (
            await db().collection("board").doc(OLD_ID).get()
        ).data();
        expect(stored?.cycleSchedule.lastRun).toBeNull();
    });

    it("refuses the claim when the stored schedule is malformed", async () => {
        await db()
            .collection("board")
            .doc(BROKEN_ID)
            .set({
                name: BROKEN_ID,
                deletedAt: null,
                cycleSchedule: { enabled: true, time: "not-a-time", days: [] },
            });

        expect(
            await boardRepository.claimCycleScheduleSlot(BROKEN_ID, SLOT, NOW)
        ).toBeNull();
    });
});
