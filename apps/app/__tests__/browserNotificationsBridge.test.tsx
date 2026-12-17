import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { browserNotificationsMock, accountMock, unreadCountMock } = vi.hoisted(
    () => ({
        browserNotificationsMock: vi.fn(),
        accountMock: vi.fn(),
        unreadCountMock: vi.fn(),
    })
);

vi.mock("@/shared/hooks/useMyAccount", () => ({
    useMyAccount: () => accountMock(),
}));
vi.mock("@/shared/hooks/useBrowserNotifications", () => ({
    useBrowserNotifications: (options: unknown) =>
        browserNotificationsMock(options),
}));
vi.mock("@/shared/hooks/useUnreadNotificationsCount", () => ({
    useUnreadNotificationsCount: () => unreadCountMock(),
}));

const { BrowserNotificationsBridge } = await import(
    "@/shared/components/notifications/BrowserNotificationsBridge"
);

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("BrowserNotificationsBridge", () => {
    it("turns the browser notice on according to the account preference", () => {
        unreadCountMock.mockReturnValue({ count: 2, latestCount: 2 });
        accountMock.mockReturnValue({
            data: { preferences: { notifications: { browser: true } } },
        });

        render(<BrowserNotificationsBridge />);

        expect(browserNotificationsMock).toHaveBeenCalledWith({
            latestCount: 2,
            enabled: true,
        });
    });

    it("keeps it off while the account is loading", () => {
        unreadCountMock.mockReturnValue({ count: 0, latestCount: null });
        accountMock.mockReturnValue({ data: undefined });

        render(<BrowserNotificationsBridge />);

        expect(browserNotificationsMock).toHaveBeenCalledWith({
            latestCount: null,
            enabled: false,
        });
    });
});
