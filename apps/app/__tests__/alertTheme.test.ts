import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { toastMock } = vi.hoisted(() => ({
    toastMock: {
        success: vi.fn(),
        info: vi.fn(),
        warning: vi.fn(),
        error: vi.fn(),
    },
}));

vi.mock("sonner", () => ({
    toast: toastMock,
}));

const { useAlert } = await import("@repo/design-system/hooks/useAlert");

beforeEach(() => {
    for (const mock of Object.values(toastMock)) {
        mock.mockClear();
    }
});

describe("useAlert", () => {
    it.each([
        ["successAlert", "success"],
        ["infoAlert", "info"],
        ["warningAlert", "warning"],
        ["errorAlert", "error"],
    ] as const)("%s shows a %s toast with the message", (alert, variant) => {
        const { result } = renderHook(() => useAlert());

        result.current[alert]("mensagem");

        expect(toastMock[variant]).toHaveBeenCalledWith("mensagem");
    });
});
