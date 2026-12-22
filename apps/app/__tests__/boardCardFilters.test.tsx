import { globalTranslations } from "@repo/internationalization/translations/global";
import { EMPTY_CARD_FILTER } from "@repo/kanban-contract";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardCardFilters } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardFilters";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const draw = (
    overrides: Partial<Parameters<typeof BoardCardFilters>[0]> = {}
) => {
    const onChange = vi.fn();
    render(
        <BoardCardFilters
            boardsDictionary={boardsDictionary}
            cycles={[]}
            filter={EMPTY_CARD_FILTER}
            matched={12}
            onChange={onChange}
            total={40}
            {...overrides}
        />
    );
    return { onChange };
};

const openMenu = async (name: string) => {
    fireEvent.pointerDown(screen.getByRole("button", { name }), {
        button: 0,
        ctrlKey: false,
    });
    return await screen.findByRole("menu");
};

afterEach(cleanup);

describe("BoardCardFilters", () => {
    it("reports the checked status as a filter", async () => {
        const { onChange } = draw();
        const menu = await openMenu("Estado");

        fireEvent.click(within(menu).getByText("Falhou"));

        expect(onChange).toHaveBeenCalledWith({
            ...EMPTY_CARD_FILTER,
            statuses: ["failed"],
        });
    });

    it("adds a second value in contract order and removes a checked one", async () => {
        const { onChange } = draw({
            filter: { ...EMPTY_CARD_FILTER, statuses: ["failed"] },
        });
        const menu = await openMenu("Estado, 1 selecionado");

        fireEvent.click(within(menu).getByText("PR aberta"));
        expect(onChange).toHaveBeenLastCalledWith({
            ...EMPTY_CARD_FILTER,
            statuses: ["failed", "pull_request_open"],
        });

        fireEvent.click(within(menu).getByText("Falhou"));
        expect(onChange).toHaveBeenLastCalledWith(EMPTY_CARD_FILTER);
    });

    it("shows nothing but the menus without a filter", () => {
        draw();

        expect(
            screen.queryByRole("button", { name: "Limpar filtros" })
        ).toBeNull();
        expect(screen.queryByText("12 de 40 cards")).toBeNull();
        expect(screen.queryByRole("button", { name: "Ciclo" })).toBeNull();
    });

    it("counts the result and clears the filter", () => {
        const { onChange } = draw({
            filter: { ...EMPTY_CARD_FILTER, turns: ["you"] },
        });

        expect(screen.getByRole("status").textContent).toBe("12 de 40 cards");
        fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
        expect(onChange).toHaveBeenCalledWith(EMPTY_CARD_FILTER);
    });

    it("says when no card matches", () => {
        draw({
            filter: { ...EMPTY_CARD_FILTER, turns: ["you"] },
            matched: 0,
        });

        expect(screen.getByRole("status").textContent).toBe(
            "Nenhum card corresponde aos filtros."
        );
    });

    it("offers a cycle that only the URL carries as ended", async () => {
        draw({
            cycles: [
                { id: "gone", startedAt: null, createdAt: null, known: false },
            ],
            filter: { ...EMPTY_CARD_FILTER, cycleIds: ["gone"] },
        });
        const menu = await openMenu("Ciclo, 1 selecionado");

        const item = within(menu).getByRole("menuitemcheckbox", {
            name: "Ciclo encerrado",
        });
        expect(item.getAttribute("aria-checked")).toBe("true");
    });

    it("moves focus to the first menu before the clear button leaves the bar", () => {
        draw({ filter: { ...EMPTY_CARD_FILTER, turns: ["you"] } });
        const clear = screen.getByRole("button", { name: "Limpar filtros" });
        clear.focus();

        fireEvent.click(clear);

        expect(document.activeElement).toBe(
            screen.getByRole("button", { name: "Vez, 1 selecionado" })
        );
    });

    it("labels a known cycle by its start date", async () => {
        draw({
            cycles: [
                {
                    id: "c1",
                    startedAt: "2026-12-20T14:00:00.000Z",
                    createdAt: null,
                    known: true,
                },
            ],
        });
        const menu = await openMenu("Ciclo");

        const [item] = within(menu).getAllByRole("menuitemcheckbox");
        expect(item?.textContent?.startsWith("Ciclo de ")).toBe(true);
    });
});
