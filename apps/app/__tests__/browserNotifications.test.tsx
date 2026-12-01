import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchListMock, pushMock } = vi.hoisted(() => ({
    fetchListMock: vi.fn(),
    pushMock: vi.fn(),
}));

vi.mock("@/shared/hooks/useListNotifications", () => ({
    fetchNotificationsList: (query: unknown) => fetchListMock(query),
}));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: pushMock }),
}));

const { newUnreadSince, showBrowserNotification } = await import(
    "@/shared/lib/browserNotifications"
);
const { useBrowserNotifications } = await import(
    "@/shared/hooks/useBrowserNotifications"
);

type Shown = {
    title: string;
    options: NotificationOptions;
    notice: FakeNotice;
};

const shown: Shown[] = [];

class FakeNotice {
    static permission: NotificationPermission = "granted";
    onclick: (() => void) | null = null;
    close = vi.fn();
    constructor(title: string, options: NotificationOptions) {
        shown.push({ title, options, notice: this });
    }
}

const unread = (id: string) => ({
    id,
    userId: "p1",
    type: "stage_failed",
    params: { boardId: "b1", cardSlug: "login", cardTitle: "Login" },
    readAt: null,
    expiresAt: null,
    createdAt: "2026-11-30T12:00:00.000Z",
    updatedAt: "2026-11-30T12:00:00.000Z",
    deletedAt: null,
});

beforeEach(() => {
    vi.clearAllMocks();
    shown.length = 0;
    FakeNotice.permission = "granted";
    vi.stubGlobal("Notification", FakeNotice);
    vi.spyOn(window, "focus").mockReturnValue(undefined);
    fetchListMock.mockResolvedValue({
        items: [unread("n2"), unread("n1")],
        nextCursor: null,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("newUnreadSince", () => {
    it("toma a primeira leitura como base e conta só o que subiu", () => {
        const opened = 5;
        const later = 7;
        const afterReading = 3;
        expect(newUnreadSince(null, opened)).toBe(0);
        expect(newUnreadSince(opened, later)).toBe(later - opened);
        expect(newUnreadSince(later, afterReading)).toBe(0);
    });
});

describe("showBrowserNotification", () => {
    it("não mostra nada sem a permissão do navegador", () => {
        FakeNotice.permission = "default";

        showBrowserNotification({
            tag: "n1",
            title: "t",
            body: "b",
            onClick: vi.fn(),
        });

        expect(shown).toEqual([]);
    });

    it("foca a janela e segue o clique", () => {
        const onClick = vi.fn();
        showBrowserNotification({ tag: "n1", title: "t", body: "b", onClick });

        shown[0]?.notice.onclick?.();

        expect(window.focus).toHaveBeenCalled();
        expect(onClick).toHaveBeenCalled();
        expect(shown[0]?.notice.close).toHaveBeenCalled();
    });
});

describe("useBrowserNotifications", () => {
    it("não avisa o que já estava não lido quando a aba abriu", async () => {
        renderHook(() =>
            useBrowserNotifications({ latestCount: 4, enabled: true })
        );

        await Promise.resolve();
        expect(fetchListMock).not.toHaveBeenCalled();
    });

    it("avisa as que chegaram desde a última leitura e leva ao card no clique", async () => {
        const { rerender } = renderHook(
            ({ latestCount }) =>
                useBrowserNotifications({ latestCount, enabled: true }),
            { initialProps: { latestCount: 1 } }
        );

        rerender({ latestCount: 3 });

        await waitFor(() => expect(shown).toHaveLength(2));
        expect(fetchListMock).toHaveBeenCalledWith({ limit: 2 });
        expect(shown[0]?.options.tag).toBe("n2");
        shown[0]?.notice.onclick?.();
        expect(pushMock).toHaveBeenCalledWith("/pt-br/boards/b1/cards/login");
    });

    it("fica quieto com a preferência desligada", async () => {
        const { rerender } = renderHook(
            ({ latestCount }) =>
                useBrowserNotifications({ latestCount, enabled: false }),
            { initialProps: { latestCount: 1 } }
        );

        rerender({ latestCount: 3 });

        await Promise.resolve();
        expect(fetchListMock).not.toHaveBeenCalled();
    });
});
