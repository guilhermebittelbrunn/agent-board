import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { FIRESTORE_QUOTA_EXCEEDED } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { describe, expect, it, vi } from "vitest";
import {
    isFirestoreQuotaError,
    isIndexMissingError,
} from "@/(shared)/infra/firestore-errors";
import {
    firestoreIndexMissingError,
    firestoreQuotaError,
} from "./firestoreFixtures";

const { fake, logEventMock } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore(), logEventMock: vi.fn() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const { withFirestoreQuota } = await import("@/(shared)/lib/firestore-quota");
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);

const API_ERRORS_FILE = resolve(
    __dirname,
    "../../../packages/internationalization/translations/packages/shared/utils.ts"
);

describe("isFirestoreQuotaError", () => {
    it("recognizes the gRPC number and both spellings of the status", () => {
        expect(isFirestoreQuotaError(firestoreQuotaError())).toBe(true);
        expect(isFirestoreQuotaError({ code: "resource-exhausted" })).toBe(
            true
        );
        expect(isFirestoreQuotaError({ code: "RESOURCE_EXHAUSTED" })).toBe(
            true
        );
    });

    it("leaves any other failure alone", () => {
        expect(isFirestoreQuotaError(firestoreIndexMissingError())).toBe(false);
        expect(isFirestoreQuotaError(new Error("boom"))).toBe(false);
        expect(isFirestoreQuotaError(null)).toBe(false);
        expect(isFirestoreQuotaError({ code: 6 })).toBe(false);
    });
});

describe("isIndexMissingError", () => {
    it("recognizes FAILED_PRECONDITION only", () => {
        expect(isIndexMissingError(firestoreIndexMissingError())).toBe(true);
        expect(isIndexMissingError(firestoreQuotaError())).toBe(false);
    });
});

describe("withFirestoreQuota", () => {
    it("turns an exhausted quota into 503 with the code and nothing of the message", async () => {
        const handler = withFirestoreQuota(() =>
            Promise.reject(firestoreQuotaError())
        );

        const response = await handler();
        const body = await response.text();

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(JSON.parse(body)).toEqual({
            error: { code: FIRESTORE_QUOTA_EXCEEDED },
        });
        expect(body).not.toContain("Quota");
        expect(logEventMock).toHaveBeenCalledWith(
            "request",
            "firestore_quota_exhausted",
            {}
        );
    });

    it("rethrows any other error and passes a response through", async () => {
        await expect(
            withFirestoreQuota(() => Promise.reject(new Error("boom")))()
        ).rejects.toThrow("boom");

        const ok = await withFirestoreQuota(() =>
            Promise.resolve(Response.json({ data: 1 }))
        )();
        expect(ok.status).toBe(HTTP_STATUS.OK);
    });

    it("has pt-br copy in apiErrors, which the literal scan cannot see", () => {
        const source = readFileSync(API_ERRORS_FILE, "utf8");

        expect(source).toMatch(
            new RegExp(`^\\s+${FIRESTORE_QUOTA_EXCEEDED}:`, "m")
        );
    });
});

describe("cardRepository.listChangedSince", () => {
    it("answers null when the composite index is not deployed", async () => {
        fake.reset();
        fake.failQueries(firestoreIndexMissingError());

        expect(
            await cardRepository.listChangedSince("b1", new Date())
        ).toBeNull();
    });

    it("lets an exhausted quota through to the route", async () => {
        fake.reset();
        fake.failQueries(firestoreQuotaError());

        await expect(
            cardRepository.listChangedSince("b1", new Date())
        ).rejects.toMatchObject({ code: 8 });
    });

    it("splits the cards written after the instant into live and removed", async () => {
        fake.reset();
        const since = new Date("2026-11-29T20:00:00.000Z");
        const after = new Date(since.getTime() + 1);
        const base = { boardId: "b1", lane: "tasks", createdAt: since };
        fake.seed("card/b1__live", {
            ...base,
            slug: "live",
            updatedAt: after,
            deletedAt: null,
        });
        fake.seed("card/b1__gone", {
            ...base,
            slug: "gone",
            updatedAt: after,
            deletedAt: after,
        });
        fake.seed("card/b1__old", {
            ...base,
            slug: "old",
            updatedAt: since,
            deletedAt: null,
        });
        fake.seed("card/b2__other", {
            ...base,
            boardId: "b2",
            slug: "other",
            updatedAt: after,
            deletedAt: null,
        });

        const changes = await cardRepository.listChangedSince("b1", since);

        expect(changes?.live.map((card) => card.slug)).toEqual(["live"]);
        expect(changes?.removedSlugs).toEqual(["gone"]);
    });
});
