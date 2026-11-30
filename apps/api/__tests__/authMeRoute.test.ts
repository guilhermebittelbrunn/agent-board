import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const { resolveApiActorMock, getMergedUserByUidMock } = vi.hoisted(() => ({
    resolveApiActorMock: vi.fn(),
    getMergedUserByUidMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/resolve-api-actor", () => ({
    resolveApiActor: (...args: unknown[]) => resolveApiActorMock(...args),
}));

vi.mock("@/(shared)/lib/user-merge", () => ({
    getMergedUserByUid: (...args: unknown[]) => getMergedUserByUidMock(...args),
}));

const { GET } = await import("@/app/(routes)/auth/me/route");

const UID = "uid-me-1";
const USER = {
    uid: UID,
    email: "qa-api-error-codes@example.com",
    id: "profile-1",
    reference_id: UID,
    type: "common",
    createdAt: "2024-03-01T10:00:00.000Z",
    customClaims: { role: "admin" },
    tokensValidAfterTime: "Mon, 01 Jan 2024 00:00:00 GMT",
    providerData: [{ providerId: "password" }],
    metadata: { creationTime: "Mon, 01 Jan 2024 00:00:00 GMT" },
    preferences: { theme: "dark", locale: "pt-br" },
    someFieldAddedLater: "private",
};
const SESSION_USER = {
    uid: UID,
    email: USER.email,
    preferences: { theme: "dark", locale: "pt-br" },
};

function request(): NextRequest {
    return { headers: new Headers() } as unknown as NextRequest;
}

beforeEach(() => {
    resolveApiActorMock.mockReset();
    getMergedUserByUidMock.mockReset();
});

describe("GET /auth/me", () => {
    it("responde 401 AUTH_INVALID_TOKEN sem credencial ativa", async () => {
        resolveApiActorMock.mockResolvedValue(null);

        const response = await GET(request());

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        await expect(response.json()).resolves.toEqual({
            error: { code: "AUTH_INVALID_TOKEN" },
        });
        expect(getMergedUserByUidMock).not.toHaveBeenCalled();
    });

    it("responde 401 AUTH_INVALID_TOKEN quando a conta não existe mais no Auth", async () => {
        resolveApiActorMock.mockResolvedValue({ uid: UID });
        getMergedUserByUidMock.mockResolvedValue(null);

        const response = await GET(request());

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        await expect(response.json()).resolves.toEqual({
            error: { code: "AUTH_INVALID_TOKEN" },
        });
        expect(getMergedUserByUidMock).toHaveBeenCalledWith(UID);
    });

    it("devolve em data só os campos da allowlist do usuário mesclado", async () => {
        resolveApiActorMock.mockResolvedValue({ uid: UID });
        getMergedUserByUidMock.mockResolvedValue(USER);

        const response = await GET(request());

        expect(response.status).toBe(HTTP_STATUS.OK);
        await expect(response.json()).resolves.toEqual({ data: SESSION_USER });
    });
});

describe("GET /auth/me com a cota do Firestore esgotada", () => {
    it("responde 503 FIRESTORE_QUOTA_EXCEEDED em vez de um 500 vazio", async () => {
        resolveApiActorMock.mockResolvedValue({ uid: UID });
        getMergedUserByUidMock.mockRejectedValue(firestoreQuotaError());

        const response = await GET(request());

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        await expect(response.json()).resolves.toEqual({
            error: { code: "FIRESTORE_QUOTA_EXCEEDED" },
        });
    });
});
