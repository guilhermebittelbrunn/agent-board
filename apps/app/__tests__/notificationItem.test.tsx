import { getDictionary } from "@repo/internationalization/client";
import type { NotificationDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { modeMock, mobileMock } = vi.hoisted(() => ({
    modeMock: vi.fn(),
    mobileMock: vi.fn(),
}));

vi.mock("@/shared/lib/detailOpenPreference", () => ({
    useDetailOpenMode: () => modeMock(),
}));
vi.mock("@repo/design-system/hooks/useMediaQuery", () => ({
    useIsMobile: () => mobileMock(),
}));

const { NotificationItem } = await import(
    "@/shared/components/notifications/NotificationItem"
);
const { useDetailOverlayBridgeStore } = await import(
    "@/shared/stores/detailOverlayBridgeStore"
);

const { dictionary } = getDictionary();
const copy = dictionary.apps.app.shared.notifications;

const notification = (
    overrides: Partial<NotificationDTO> = {}
): NotificationDTO =>
    ({
        id: "n1",
        type: "stage_failed",
        params: {
            boardId: "b1",
            boardName: "acme",
            cardSlug: "login",
            cardTitle: "Login",
            stageTitle: "Dev",
        },
        readAt: null,
        createdAt: "2026-12-18T10:00:00.000Z",
        ...overrides,
    }) as NotificationDTO;

const renderItem = (item = notification()) => {
    const onNavigate = vi.fn();
    render(
        <NotificationItem
            copy={copy}
            locale="pt-br"
            markPending={false}
            notification={item}
            onMarkRead={vi.fn()}
            onNavigate={onNavigate}
        />
    );
    return { onNavigate, link: screen.getByRole("link") };
};

const openMock = vi.fn();

beforeEach(() => {
    modeMock.mockReturnValue("modal");
    mobileMock.mockReturnValue(false);
    openMock.mockReset();
    useDetailOverlayBridgeStore.getState().register("b1", openMock);
});

afterEach(() => {
    cleanup();
    useDetailOverlayBridgeStore.getState().clear();
});

describe("NotificationItem opening", () => {
    it("opens the card over the board that is open when the mode is not page", () => {
        const { link, onNavigate } = renderItem();

        const proceeded = fireEvent.click(link);

        expect(proceeded).toBe(false);
        expect(openMock).toHaveBeenCalledWith(
            { kind: "card", slug: "login" },
            "/pt-br/boards/b1/cards/login"
        );
        expect(onNavigate).toHaveBeenCalled();
    });

    it.each([
        ["another board is open", { bridge: "b2" }],
        ["the mode is page", { mode: "page" }],
        ["the screen is mobile", { mobile: true }],
        ["the click has a modifier", { ctrlKey: true }],
    ])(
        "follows the link when %s",
        (_name, scenario: Record<string, unknown>) => {
            if (scenario.bridge) {
                useDetailOverlayBridgeStore
                    .getState()
                    .register(scenario.bridge as string, openMock);
            }
            modeMock.mockReturnValue(scenario.mode ?? "modal");
            mobileMock.mockReturnValue(scenario.mobile === true);
            const { link } = renderItem();

            const proceeded = fireEvent.click(link, {
                ctrlKey: scenario.ctrlKey === true,
            });

            expect(proceeded).toBe(true);
            expect(openMock).not.toHaveBeenCalled();
        }
    );

    it("follows the link when no board is open", () => {
        useDetailOverlayBridgeStore.getState().clear();
        expect(fireEvent.click(renderItem().link)).toBe(true);
    });
});

describe("NotificationItem icon", () => {
    it.each([
        ["runner_offline", "Runner, alerta", "text-warning"],
        ["stage_failed", "Tarefa, crítico", "text-destructive"],
        ["discovery_finished", "Descoberta, informação", "text-signal"],
    ])("labels %s as %s with the level color", (type, label, tone) => {
        renderItem(notification({ type } as Partial<NotificationDTO>));

        const icon = screen.getByRole("img", { name: label });
        expect(icon.getAttribute("class")).toContain(tone);
    });
});
