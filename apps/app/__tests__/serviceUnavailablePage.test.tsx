import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ServiceUnavailableClient } from "@/app/[locale]/(service)/unavailable/ServiceUnavailableClient";
import {
    ServiceUnavailableRedirect,
    unavailablePathFor,
} from "@/shared/components/ServiceUnavailableRedirect";
import { DisplayTimeZoneProvider } from "@/shared/providers/DisplayTimeZoneProvider";

const { onErrorCodeMock } = vi.hoisted(() => ({ onErrorCodeMock: vi.fn() }));

vi.mock(
    "@repo/shared/utils/helpers/auth-request-headers",
    async (importOriginal) => ({
        ...(await importOriginal<
            typeof import("@repo/shared/utils/helpers/auth-request-headers")
        >()),
        resolveBrowserTimeZone: () => "America/Sao_Paulo",
    })
);

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        onErrorCode: (...args: unknown[]) => onErrorCodeMock(...args),
    },
}));

const unavailableCopy =
    globalTranslations["pt-br"].apps.app.pages.common.serviceUnavailable;
const RESET_AT = "2026-11-30T08:00:00.000Z";
const RESET_TEXT = /A cota zera em/;

const renderPage = (from: string | null, timeZone = "America/Sao_Paulo") =>
    render(
        <DisplayTimeZoneProvider initialTimeZone={timeZone}>
            <ServiceUnavailableClient from={from} resetAt={RESET_AT} />
        </DisplayTimeZoneProvider>
    );

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    onErrorCodeMock.mockReset();
});

describe("service unavailable page", () => {
    it("says what happened, when the quota resets, what it affects and what to do", () => {
        renderPage(null);

        expect(
            screen.getByRole("heading", { name: unavailableCopy.title })
        ).toBeTruthy();
        for (const text of [
            unavailableCopy.cause,
            unavailableCopy.resetLabel,
            unavailableCopy.effectLabel,
            unavailableCopy.effect,
            unavailableCopy.actionLabel,
            unavailableCopy.action,
        ]) {
            expect(screen.getByText(text)).toBeTruthy();
        }
        const reset = screen.getByText(RESET_TEXT).textContent ?? "";
        expect(reset).toContain("05:00");
        expect(reset).toContain("08:00 UTC");
        expect(reset).not.toContain("{local}");
    });

    it("tries again on the page the person came from", () => {
        const assign = vi.fn();
        vi.spyOn(window, "location", "get").mockReturnValue({
            ...window.location,
            assign,
        });
        renderPage("/pt-br/boards/b1");

        fireEvent.click(
            screen.getByRole("button", { name: unavailableCopy.retry })
        );

        expect(assign).toHaveBeenCalledWith("/pt-br/boards/b1");
    });

    it("falls back to the boards for an outside or malformed origin", () => {
        for (const from of [
            "https://evil.example",
            "//evil.example",
            "boards",
            null,
        ]) {
            const assign = vi.fn();
            vi.spyOn(window, "location", "get").mockReturnValue({
                ...window.location,
                assign,
            });
            renderPage(from);

            fireEvent.click(
                screen.getByRole("button", { name: unavailableCopy.retry })
            );

            expect(assign).toHaveBeenCalledWith("/pt-br/boards");
            cleanup();
        }
    });
});

describe("ServiceUnavailableRedirect", () => {
    it("builds the page path with where the person was", () => {
        expect(
            unavailablePathFor({
                pathname: "/pt-br/boards/b1",
                search: "?view=list",
            })
        ).toBe("/pt-br/unavailable?from=%2Fpt-br%2Fboards%2Fb1%3Fview%3Dlist");
    });

    it("navigates on FIRESTORE_QUOTA_EXCEEDED and unsubscribes on unmount", () => {
        const unsubscribe = vi.fn();
        onErrorCodeMock.mockReturnValue(unsubscribe);
        const assign = vi.fn();
        vi.spyOn(window, "location", "get").mockReturnValue({
            ...window.location,
            pathname: "/pt-br/boards/b1",
            search: "",
            assign,
        });

        const { unmount } = render(<ServiceUnavailableRedirect />);
        const [code, callback] = onErrorCodeMock.mock.calls[0] as [
            string,
            () => void,
        ];
        callback();

        expect(code).toBe("FIRESTORE_QUOTA_EXCEEDED");
        expect(assign).toHaveBeenCalledWith(
            "/pt-br/unavailable?from=%2Fpt-br%2Fboards%2Fb1"
        );
        unmount();
        expect(unsubscribe).toHaveBeenCalled();
    });

    it("does nothing while already on the page", () => {
        onErrorCodeMock.mockReturnValue(vi.fn());
        const assign = vi.fn();
        vi.spyOn(window, "location", "get").mockReturnValue({
            ...window.location,
            pathname: "/pt-br/unavailable",
            search: "",
            assign,
        });

        render(<ServiceUnavailableRedirect />);
        (onErrorCodeMock.mock.calls[0] as [string, () => void])[1]();

        expect(assign).not.toHaveBeenCalled();
    });
});
