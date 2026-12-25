/** biome-ignore-all lint/style/noMagicNumbers: secret lengths and counts are the fixtures of these cases. */
import { FIRESTORE_QUOTA_EXCEEDED } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const { envState, sweepMock, uploadsMock, storageOnMock } = vi.hoisted(() => ({
    uploadsMock: vi.fn(),
    envState: { CRON_SECRET: undefined as string | undefined },
    sweepMock: vi.fn(),
    storageOnMock: vi.fn(),
}));

const SECRET = "s".repeat(32);

vi.mock("@/env", () => ({ env: envState }));
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => storageOnMock(),
}));
vi.mock("@/(shared)/lib/artifact-retention", () => ({
    expireArtifactImages: (...args: unknown[]) => sweepMock(...args),
}));
vi.mock("@/(shared)/lib/upload-cleanup", () => ({
    sweepPendingUploads: (...args: unknown[]) => uploadsMock(...args),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({ logEvent: vi.fn() }));

const route = await import("@/app/(routes)/cron/artifact-retention/route");

const get = (authorization?: string) =>
    new Request("http://localhost/cron/artifact-retention", {
        headers: authorization ? { authorization } : {},
    }) as unknown as NextRequest;

beforeEach(() => {
    envState.CRON_SECRET = SECRET;
    storageOnMock.mockReset().mockReturnValue(true);
    sweepMock
        .mockReset()
        .mockResolvedValue({ boards: 3, cards: 4, images: 17, failed: 0 });
    uploadsMock.mockReset().mockResolvedValue({ removed: 2, failed: 0 });
});

describe("GET /cron/artifact-retention", () => {
    it("answers 503 without a configured secret", async () => {
        envState.CRON_SECRET = undefined;

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: "CRON_NOT_CONFIGURED" },
        });
        expect(sweepMock).not.toHaveBeenCalled();
    });

    it.each([
        ["no header", undefined],
        ["a wrong secret", `Bearer ${"x".repeat(32)}`],
        ["a header of another length", "Bearer short"],
        ["the secret without the scheme", SECRET],
    ])("answers 401 with %s", async (_label, header) => {
        const response = await route.GET(get(header));

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(await response.json()).toEqual({
            error: { code: "CRON_UNAUTHORIZED" },
        });
        expect(sweepMock).not.toHaveBeenCalled();
    });

    it("answers 503 without a bucket and does not sweep", async () => {
        storageOnMock.mockReturnValue(false);

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: "STORAGE_NOT_CONFIGURED" },
        });
        expect(sweepMock).not.toHaveBeenCalled();
    });

    it("answers counts only", async () => {
        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: {
                boards: 3,
                cards: 4,
                images: 17,
                failed: 0,
                uploads: { removed: 2, failed: 0 },
            },
        });
    });

    it("answers the quota response when Firestore runs out", async () => {
        sweepMock.mockRejectedValue(firestoreQuotaError());

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: FIRESTORE_QUOTA_EXCEEDED },
        });
    });
});
