import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardColumnNav } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardColumnNav";
import { DetailOverlayContext } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";
import { storeDetailOpenMode } from "@/shared/lib/detailOpenPreference";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const { cardsMock } = vi.hoisted(() => ({ cardsMock: vi.fn() }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({ data: { config: RUN_CONFIG } }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardCardBySlug",
    () => ({
        useFindBoardCardBySlug: (_: string, slug: string) => ({
            data: cardsMock().find(
                (card: { slug: string }) => card.slug === slug
            ),
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards",
    () => ({
        useListBoardCards: () => ({ data: cardsMock() }),
    })
);
vi.mock("@repo/design-system/hooks/useMediaQuery", () => ({
    useIsMobile: () => false,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const PREVIOUS = { name: "Card anterior nesta coluna" };
const NEXT = { name: "Próximo card nesta coluna" };
const CARD_A_HREF = /\/cards\/a$/;
const CARD_C_HREF = /\/cards\/c$/;
const open = vi.fn();

const column = () => [
    runCard("a", { movedAt: "2026-11-26T10:00:00.000Z" }),
    runCard("b", { movedAt: "2026-11-26T11:00:00.000Z" }),
    runCard("c", { movedAt: "2026-11-26T12:00:00.000Z" }),
];

const draw = (slug: string, embedded = false) =>
    render(
        <DetailOverlayContext.Provider
            value={{
                overlay: null,
                open,
                close: vi.fn(),
                openOverPage: vi.fn(),
            }}
        >
            <CardColumnNav
                boardId="b"
                boardsDictionary={boardsDictionary}
                embedded={embedded}
                slug={slug}
            />
        </DetailOverlayContext.Provider>
    );

describe("CardColumnNav", () => {
    beforeEach(() => {
        window.localStorage.clear();
        open.mockClear();
        cardsMock.mockReturnValue(column());
    });
    afterEach(cleanup);

    it("links to the neighbors above and below", () => {
        draw("b");
        const [previous, next] = [
            screen.getByRole("link", PREVIOUS),
            screen.getByRole("link", NEXT),
        ];
        expect(previous.getAttribute("href")).toMatch(CARD_A_HREF);
        expect(next.getAttribute("href")).toMatch(CARD_C_HREF);
    });

    it("disables the arrow that has no neighbor", () => {
        draw("a");
        expect(screen.queryByRole("link", PREVIOUS)).toBeNull();
        expect(
            (screen.getByRole("button", PREVIOUS) as HTMLButtonElement).disabled
        ).toBe(true);
        expect(screen.getByRole("link", NEXT)).not.toBeNull();
    });

    it("disables both arrows while the list is empty", () => {
        cardsMock.mockReturnValue([]);
        draw("b");
        expect(screen.queryAllByRole("link")).toHaveLength(0);
        expect(screen.getAllByRole("button")).toHaveLength(2);
    });

    it("opens the neighbor in the overlay when embedded", () => {
        storeDetailOpenMode("modal");
        draw("b", true);
        const notPrevented = fireEvent.click(screen.getByRole("link", NEXT));
        expect(notPrevented).toBe(false);
        expect(open).toHaveBeenCalledWith(
            { kind: "card", slug: "c" },
            expect.stringMatching(CARD_C_HREF)
        );
    });

    it("leaves a Ctrl click to the browser", () => {
        storeDetailOpenMode("modal");
        draw("b", true);
        const notPrevented = fireEvent.click(screen.getByRole("link", NEXT), {
            ctrlKey: true,
        });
        expect(notPrevented).toBe(true);
        expect(open).not.toHaveBeenCalled();
    });
});
