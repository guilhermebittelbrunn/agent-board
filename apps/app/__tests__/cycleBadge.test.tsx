import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardCardItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem";
import type { CardCycleLink } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardCycleMark";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const draw = (cycleLink?: CardCycleLink | null) => {
    render(
        <BoardCardItem
            boardsDictionary={boardsDictionary}
            card={runCard("search", { lane: "tasks", stageKey: null })}
            config={RUN_CONFIG}
            cycleLink={cycleLink}
            draggable
            href="/boards/b/cards/search"
            isDragging={false}
            menu={null}
            onDragEnd={vi.fn()}
            onDragStart={vi.fn()}
            position={1}
            requireChecks
        />
    );
};

const CYCLE_BADGE = /^Ciclo/;

afterEach(cleanup);

describe("CycleBadge on a card", () => {
    it("links the card waiting in a cycle to that cycle", () => {
        draw({ href: "/boards/b/cycles/c1", pending: true, paused: false });

        const badge = screen.getByRole("link", { name: "Ciclo · na fila" });
        expect(badge.getAttribute("href")).toBe("/boards/b/cycles/c1");
        expect(badge.getAttribute("draggable")).toBe("false");
    });

    it("shows Ciclo for the card the cycle already runs", () => {
        draw({ href: "/boards/b/cycles/c1", pending: false, paused: false });

        expect(screen.getByRole("link", { name: "Ciclo" })).toBeTruthy();
    });

    it("says the cycle is paused, whether the card runs or waits in it", () => {
        draw({ href: "/boards/b/cycles/c1", pending: false, paused: true });
        expect(
            screen.getByRole("link", { name: "Ciclo pausado" })
        ).toBeTruthy();

        cleanup();
        draw({ href: "/boards/b/cycles/c1", pending: true, paused: true });
        expect(
            screen.getByRole("link", { name: "Ciclo pausado" })
        ).toBeTruthy();
    });

    it("shows nothing without a cycle link", () => {
        draw();
        expect(screen.queryByRole("link", { name: CYCLE_BADGE })).toBeNull();

        cleanup();
        draw(null);
        expect(screen.queryByRole("link", { name: CYCLE_BADGE })).toBeNull();
    });

    it("keeps the click on the badge from starting a drag", () => {
        draw({ href: "/boards/b/cycles/c1", pending: true, paused: false });

        const dragStart = fireEvent.dragStart(
            screen.getByRole("link", { name: "Ciclo · na fila" })
        );
        expect(dragStart).toBe(true);
    });
});
