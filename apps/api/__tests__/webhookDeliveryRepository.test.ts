import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const MS_PER_DAY = 86_400_000;
const RETENTION_DAYS = 7;
const ONE_SECOND_MS = 1000;
const UNAVAILABLE = 14;

const { fakeDb } = vi.hoisted(() => {
    // gRPC ALREADY_EXISTS, the status Firestore answers when `create()` hits a taken id.
    const ALREADY_EXISTS = 6;
    const store = new Map<string, Row>();
    const touched: string[] = [];

    const db = {
        collection: (table: string) => ({
            doc: (id: string) => {
                touched.push(`${table}/${id}`);
                return {
                    get: () =>
                        Promise.resolve({
                            id,
                            exists: store.has(id),
                            data: () => {
                                const row = store.get(id);
                                return row ? { ...row } : undefined;
                            },
                        }),
                    create: (data: Row) => {
                        if (store.has(id)) {
                            return Promise.reject(
                                Object.assign(new Error("exists"), {
                                    code: ALREADY_EXISTS,
                                })
                            );
                        }
                        store.set(id, { ...data });
                        return Promise.resolve();
                    },
                };
            },
        }),
        store,
        touched,
        reset() {
            store.clear();
            touched.length = 0;
        },
    };

    return { fakeDb: db };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fakeDb }));

const { webhookDeliveryRepository, WEBHOOK_DELIVERY_RETENTION_DAYS } =
    await import("@/(shared)/repositories/webhook-delivery.repository");

const NOW = new Date("2026-12-02T12:00:00.000Z");
const DELIVERY = "72d3162e-cc78-11e3-81ab-4c9367dc0958";

beforeEach(() => {
    fakeDb.reset();
});

describe("webhookDeliveryRepository.markProcessed", () => {
    it("writes the delivery with a 7-day expiry and matching stamps", async () => {
        const result = await webhookDeliveryRepository.markProcessed({
            id: DELIVERY,
            event: "issue_comment",
            now: NOW,
        });

        expect(result).toBe("created");
        expect(WEBHOOK_DELIVERY_RETENTION_DAYS).toBe(RETENTION_DAYS);
        expect(fakeDb.touched).toEqual([`webhookDelivery/${DELIVERY}`]);
        expect(fakeDb.store.get(DELIVERY)).toEqual({
            event: "issue_comment",
            expiresAt: new Date(NOW.getTime() + RETENTION_DAYS * MS_PER_DAY),
            createdAt: NOW,
            updatedAt: NOW,
            deletedAt: null,
        });
    });

    it("reports a second write of the same delivery as a duplicate", async () => {
        await webhookDeliveryRepository.markProcessed({
            id: DELIVERY,
            event: "issue_comment",
            now: NOW,
        });

        const second = await webhookDeliveryRepository.markProcessed({
            id: DELIVERY,
            event: "issue_comment",
            now: new Date(NOW.getTime() + ONE_SECOND_MS),
        });

        expect(second).toBe("duplicate");
        expect(fakeDb.store.get(DELIVERY)?.createdAt).toEqual(NOW);
    });

    it.each(["a/b", "", "__reserved__"])(
        "skips the unusable id %j without writing",
        async (id) => {
            const result = await webhookDeliveryRepository.markProcessed({
                id,
                event: "issue_comment",
                now: NOW,
            });

            expect(result).toBe("skipped");
            expect(fakeDb.touched).toEqual([]);
            expect(fakeDb.store.size).toBe(0);
        }
    );

    it("rethrows any other Firestore error", async () => {
        const failure = Object.assign(new Error("unavailable"), {
            code: UNAVAILABLE,
        });
        const spy = vi
            .spyOn(fakeDb, "collection")
            .mockImplementationOnce(() => ({
                doc: () => ({
                    get: () => Promise.reject(failure),
                    create: () => Promise.reject(failure),
                }),
            }));

        await expect(
            webhookDeliveryRepository.markProcessed({
                id: DELIVERY,
                event: "issue_comment",
                now: NOW,
            })
        ).rejects.toBe(failure);
        spy.mockRestore();
    });
});

describe("webhookDeliveryRepository.isProcessed", () => {
    it("answers true only for a recorded delivery", async () => {
        expect(await webhookDeliveryRepository.isProcessed(DELIVERY)).toBe(
            false
        );

        await webhookDeliveryRepository.markProcessed({
            id: DELIVERY,
            event: "issue_comment",
            now: NOW,
        });

        expect(await webhookDeliveryRepository.isProcessed(DELIVERY)).toBe(
            true
        );
    });

    it("answers false for an unusable id without reading", async () => {
        expect(await webhookDeliveryRepository.isProcessed("a/b")).toBe(false);
        expect(fakeDb.touched).toEqual([]);
    });
});
