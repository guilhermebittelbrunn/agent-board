import type { CycleInfraPendingDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RUN_CONFIG } from "./runCardFixtures";

const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);
const { CycleInfraPending } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleInfraPending"
);

const boardsDictionary = globalTranslations["pt-br"].apps.app.pages.common
    .boards as never;
const copy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.cycles.detail
        .infra;

const DONE_BY = /Feita por octo em/;

const cycle = {
    items: [
        { slug: "alpha", title: "Alpha" },
        { slug: "beta", title: "Beta" },
        { slug: "gamma", title: "Gamma" },
    ],
} as never;

const entry = (
    overrides: Partial<CycleInfraPendingDTO>
): CycleInfraPendingDTO => ({
    eventId: "e",
    slug: "alpha",
    stageKey: "develop",
    text: "Criar o bucket",
    at: "2026-11-27T22:00:00.000Z",
    index: 0,
    done: null,
    ...overrides,
});

const renderList = (
    infraPending: CycleInfraPendingDTO[],
    onToggle?: (item: CycleInfraPendingDTO) => void
) =>
    render(
        <CycleInfraPending
            boardsDictionary={boardsDictionary}
            config={RUN_CONFIG}
            cycle={cycle}
            infraPending={infraPending}
            onToggle={onToggle}
        />
    );

afterEach(cleanup);

describe("CycleInfraPending", () => {
    it("shows the empty state without pendencies", () => {
        renderList([]);

        expect(screen.getByText(copy.empty)).toBeTruthy();
    });

    it("groups the pendencies by spec in the order of the cycle and skips specs without any", () => {
        renderList([
            entry({ eventId: "1", slug: "beta", text: "Publicar a regra" }),
            entry({ eventId: "2", slug: "alpha", text: "Criar o bucket" }),
            entry({ eventId: "3", slug: "alpha", text: "Definir a variável" }),
        ]);

        const headings = screen
            .getAllByRole("heading", { level: 3 })
            .map((heading) => heading.textContent);
        expect(headings).toEqual(["Alpha", "Beta"]);
        expect(screen.getByText("Criar o bucket")).toBeTruthy();
        expect(screen.getByText("Definir a variável")).toBeTruthy();
        expect(screen.getByText("Publicar a regra")).toBeTruthy();
        expect(screen.queryByText("Gamma")).toBeNull();
    });

    it("renders the agent text as plain text", () => {
        renderList([entry({ text: "<b>negrito</b> [link](http://x)" })]);

        expect(
            screen.getByText("<b>negrito</b> [link](http://x)")
        ).toBeTruthy();
    });

    it("shows who marked an item as done and offers the toggle only with a handler", () => {
        const done = entry({
            done: { byLogin: "octo", at: "2026-11-28T10:00:00.000Z" },
        });
        const { unmount } = renderList([done]);

        expect(screen.getByText(DONE_BY)).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
        unmount();

        const onToggle = vi.fn();
        renderList([done, entry({ index: 1, text: "Outra" })], onToggle);
        fireEvent.click(screen.getByRole("button", { name: "Reabrir" }));
        fireEvent.click(
            screen.getByRole("button", { name: "Marcar como feita" })
        );

        expect(onToggle).toHaveBeenCalledTimes(2);
        expect(onToggle.mock.calls[0]?.[0]).toBe(done);
    });
});
