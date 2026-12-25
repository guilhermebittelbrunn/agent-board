import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { unreadMock, pathnameState } = vi.hoisted(() => ({
    unreadMock: vi.fn(),
    pathnameState: { current: "/pt-br/boards/b1" },
}));

vi.mock("next/navigation", () => ({
    usePathname: () => pathnameState.current,
}));
vi.mock("@/shared/hooks/useUnreadNotificationsCount", () => ({
    useUnreadNotificationsCount: () => unreadMock(),
}));
vi.mock("@/shared/components/notifications/NotificationsBell", () => ({
    default: () => <span data-testid="bell" />,
}));
vi.mock("@/shared/components/runners/RunnersStatus", () => ({
    default: () => <span data-testid="runners" />,
}));
vi.mock("@/shared/components/ui/ProfileDropdown", () => ({
    default: () => <span data-testid="profile" />,
}));
vi.mock("@repo/design-system/components/ui/mode-toggle", () => ({
    ModeToggle: () => <span data-testid="mode" />,
}));

const { MobileNavMenu } = await import("@/shared/components/ui/MobileNavMenu");

const menuCopy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.nav.mobileMenu;
const homeLabel =
    globalTranslations["pt-br"].apps.app.pages.navbar.homeLinkLabel;
const navCopy = globalTranslations["pt-br"].apps.app.pages.common.boards.nav;

beforeEach(() => {
    unreadMock.mockReturnValue({ count: 0, latestCount: 0 });
    pathnameState.current = "/pt-br/boards/b1";
});
afterEach(cleanup);

describe("MobileNavMenu", () => {
    it("shows an unread dot on the floating button only when something is unread", () => {
        const { rerender } = render(<MobileNavMenu boardId="b1" />);
        expect(screen.queryByTestId("mobile-menu-unread-dot")).toBeNull();

        unreadMock.mockReturnValue({ count: 3, latestCount: 3 });
        rerender(<MobileNavMenu boardId="b1" />);

        expect(screen.getByTestId("mobile-menu-unread-dot")).toBeTruthy();
    });

    it("opens with the board sections and the user items inside a board", () => {
        render(<MobileNavMenu boardId="b1" />);
        fireEvent.click(screen.getByRole("button", { name: menuCopy.open }));

        expect(screen.getByRole("link", { name: navCopy.cycles })).toBeTruthy();
        expect(screen.getByTestId("bell")).toBeTruthy();
        expect(screen.getByTestId("runners")).toBeTruthy();
        expect(screen.getByTestId("mode")).toBeTruthy();
        expect(screen.getByTestId("profile")).toBeTruthy();
    });

    it("offers only the user items outside a board", () => {
        render(<MobileNavMenu boardId={null} />);
        fireEvent.click(screen.getByRole("button", { name: menuCopy.open }));

        expect(screen.queryByRole("link", { name: navCopy.cycles })).toBeNull();
        expect(screen.getByTestId("profile")).toBeTruthy();
    });

    it.each(["b1", null])(
        "offers the way to the boards list (%s)",
        (boardId) => {
            render(<MobileNavMenu boardId={boardId} />);
            fireEvent.click(
                screen.getByRole("button", { name: menuCopy.open })
            );

            const home = screen.getByRole("link", { name: homeLabel });
            expect(home.getAttribute("href")).toBe("/pt-br/boards");
            expect(home.getAttribute("aria-current")).toBeNull();
        }
    );

    it("marks home as current on the list and closes on it", () => {
        pathnameState.current = "/pt-br/boards";
        render(<MobileNavMenu boardId={null} />);
        fireEvent.click(screen.getByRole("button", { name: menuCopy.open }));

        const home = screen.getByRole("link", { name: homeLabel });
        expect(home.getAttribute("aria-current")).toBe("page");
        fireEvent.click(home);

        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("closes the panel when the route changes", () => {
        const { rerender } = render(<MobileNavMenu boardId="b1" />);
        fireEvent.click(screen.getByRole("button", { name: menuCopy.open }));
        expect(screen.getByRole("dialog")).toBeTruthy();

        pathnameState.current = "/pt-br/help";
        rerender(<MobileNavMenu boardId="b1" />);

        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("keeps the panel open when a re-render does not change the route", () => {
        const { rerender } = render(<MobileNavMenu boardId="b1" />);
        fireEvent.click(screen.getByRole("button", { name: menuCopy.open }));

        rerender(<MobileNavMenu boardId="b1" />);

        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("closes the panel from the close button at the top", () => {
        render(<MobileNavMenu boardId="b1" />);
        fireEvent.click(screen.getByRole("button", { name: menuCopy.open }));

        fireEvent.click(
            screen.getByRole("button", {
                name: globalTranslations["pt-br"].components.dialog.close,
            })
        );

        expect(screen.queryByRole("dialog")).toBeNull();
    });
});
