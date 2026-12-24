import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardSplitDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SplitPartsPanel } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SplitPartsPanel";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const part = (slug: string, dependsOn: string[] = []) => ({
    slug,
    title: `Parte ${slug}`,
    summary: `**resumo** ${slug}`,
    request: `Pedido ${slug}`,
    dependsOn,
    status: "pending" as const,
    draftSlug: null,
});

const CREATE_LABEL = /^Criar/;
const DEPENDENCY_WARNING = "Parte b depende de Parte a, que não está marcada.";

const SPLIT: CardSplitDTO = {
    runId: "r1",
    parts: [part("a"), part("b", ["a"])],
    decidedAt: null,
    decidedBy: null,
};

const draw = (canCreate = true) => {
    const onCreate = vi.fn();
    render(
        <SplitPartsPanel
            boardsDictionary={boardsDictionary}
            canCreate={canCreate}
            isCreating={false}
            onCreate={onCreate}
            split={SPLIT}
        />
    );
    return { onCreate };
};

const boxOf = (slug: string) =>
    screen.getByRole("checkbox", { name: `Parte ${slug}` });
const createButton = () =>
    screen.getByRole("button", { name: CREATE_LABEL }) as HTMLButtonElement;

afterEach(cleanup);

describe("SplitPartsPanel", () => {
    it("starts with every part chosen and creates them in order", () => {
        const { onCreate } = draw();

        expect(screen.getByText("**resumo** a")).toBeTruthy();
        fireEvent.click(createButton());

        expect(createButton().textContent).toContain("Criar 2 rascunhos");
        expect(onCreate).toHaveBeenCalledWith(["a", "b"]);
    });

    it("warns about a dependency left out and stops at none chosen", () => {
        draw();

        fireEvent.click(boxOf("a"));
        expect(
            screen.getByText(DEPENDENCY_WARNING).closest("[aria-live]")
        ).toBeTruthy();
        expect(createButton().textContent).toContain("Criar 1 rascunho");

        fireEvent.click(boxOf("b"));
        expect(screen.queryByText(DEPENDENCY_WARNING)).toBeNull();
        expect(createButton().disabled).toBe(true);
    });

    it("shows the parts without boxes or button to who cannot create", () => {
        draw(false);

        expect(screen.getByText("Parte a")).toBeTruthy();
        expect(screen.queryByRole("checkbox")).toBeNull();
        expect(screen.queryByRole("button", { name: CREATE_LABEL })).toBeNull();
    });
});
