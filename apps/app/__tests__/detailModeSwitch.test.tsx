import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DetailModeSwitch } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailModeSwitch";
import { DetailOverlayContext } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";
import { storeDetailOpenMode } from "@/shared/lib/detailOpenPreference";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const openOverPage = vi.fn();
const reopen = {
    target: { kind: "card", slug: "alpha" } as const,
    href: "/pt-br/boards/b/cards/alpha",
    baseHref: "/pt-br/boards/b",
};

const draw = (withReopen: boolean) =>
    render(
        <DetailOverlayContext.Provider
            value={{
                overlay: null,
                open: vi.fn(),
                close: vi.fn(),
                openOverPage,
            }}
        >
            <DetailModeSwitch
                boardsDictionary={boardsDictionary}
                reopen={withReopen ? reopen : undefined}
            />
        </DetailOverlayContext.Provider>
    );

describe("DetailModeSwitch", () => {
    beforeEach(() => {
        window.localStorage.clear();
        storeDetailOpenMode("page");
        openOverPage.mockClear();
    });
    afterEach(cleanup);

    it("stores the mode and reopens the detail over the board when an overlay mode is picked", () => {
        draw(true);
        fireEvent.click(screen.getByRole("radio", { name: "Janela" }));

        expect(window.localStorage.length).toBeGreaterThan(0);
        expect(openOverPage).toHaveBeenCalledWith(
            reopen.target,
            reopen.href,
            reopen.baseHref
        );
    });

    it("only stores the mode without a reopen target", () => {
        draw(false);
        fireEvent.click(screen.getByRole("radio", { name: "Painel lateral" }));

        expect(openOverPage).not.toHaveBeenCalled();
    });

    it("does not reopen when the full page is picked", () => {
        storeDetailOpenMode("modal");
        draw(true);
        fireEvent.click(screen.getByRole("radio", { name: "Página inteira" }));

        expect(openOverPage).not.toHaveBeenCalled();
    });

    it("reopens the detail when the already selected overlay mode is clicked on the full page", () => {
        storeDetailOpenMode("modal");
        draw(true);
        fireEvent.click(screen.getByRole("radio", { name: "Janela" }));

        expect(openOverPage).toHaveBeenCalledWith(
            reopen.target,
            reopen.href,
            reopen.baseHref
        );
    });

    it("does nothing when the already selected mode is clicked without a reopen target", () => {
        storeDetailOpenMode("modal");
        draw(false);
        fireEvent.click(screen.getByRole("radio", { name: "Janela" }));

        expect(openOverPage).not.toHaveBeenCalled();
    });
});
