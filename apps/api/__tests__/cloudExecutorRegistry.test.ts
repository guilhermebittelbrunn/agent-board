import { afterEach, describe, expect, it, vi } from "vitest";

const { envMock, keyMock } = vi.hoisted(() => ({
    envMock: { API_PUBLIC_URL: undefined as string | undefined },
    keyMock: vi.fn(),
}));

vi.mock("@/env", () => ({ env: envMock }));
vi.mock("@/(shared)/lib/credentials/credentials-key", () => ({
    credentialsKey: () => keyMock(),
}));
vi.mock("@/(shared)/infra/database", () => ({ default: {} }));
vi.mock("@/(shared)/lib/agent-contract/run-token", () => ({
    issueRunToken: vi.fn(),
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {},
}));
vi.mock("@/(shared)/repositories/credential.repository", () => ({
    credentialRepository: {},
}));
vi.mock("@repo/auth/emulator", () => ({ isEmulated: () => false }));

const { cloudSettings } = await import(
    "@/(shared)/lib/orchestrator/cloud-config"
);
const { getStageExecutor } = await import(
    "@/(shared)/lib/orchestrator/executor"
);

const KEY_BYTES = 32;
const KEY = Buffer.alloc(KEY_BYTES, 1);

afterEach(() => {
    envMock.API_PUBLIC_URL = undefined;
    keyMock.mockReset();
});

describe("cloudSettings", () => {
    it("is off without the encryption key", () => {
        envMock.API_PUBLIC_URL = "https://api.example.com";
        keyMock.mockReturnValue(null);

        expect(cloudSettings()).toBeNull();
    });

    it("is off without the public API address", () => {
        keyMock.mockReturnValue(KEY);

        expect(cloudSettings()).toBeNull();
    });

    it("returns the key and the address without trailing slashes", () => {
        envMock.API_PUBLIC_URL = "https://api.example.com//";
        keyMock.mockReturnValue(KEY);

        expect(cloudSettings()).toEqual({
            key: KEY,
            apiUrl: "https://api.example.com",
        });
    });
});

describe("getStageExecutor", () => {
    it("has no cloud executor while the cloud is off", () => {
        keyMock.mockReturnValue(KEY);

        expect(getStageExecutor("cloud")).toBeNull();
    });

    it("returns the same cloud executor once the cloud is on", () => {
        envMock.API_PUBLIC_URL = "https://api.example.com";
        keyMock.mockReturnValue(KEY);

        const executor = getStageExecutor("cloud");

        expect(executor).not.toBeNull();
        expect(getStageExecutor("cloud")).toBe(executor);
    });

    it("has no fake executor outside the emulator", () => {
        expect(getStageExecutor("fake")).toBeNull();
    });
});
