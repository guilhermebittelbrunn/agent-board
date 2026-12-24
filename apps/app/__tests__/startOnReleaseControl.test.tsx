import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StartOnReleaseControl } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StartOnReleaseControl";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const UNDO = "Desfazer o início automático: Busca";
const MARK = "Começar quando liberar: Busca";
const startOnRelease = {
    userId: "u1",
    login: "octo",
    at: "2026-12-24T12:00:00.000Z",
};
const dependency = {
    reason: "dependency_pending" as const,
    slug: "a",
    status: "approved",
};

const card = (patch: Partial<CardDTO> = {}) =>
    ({
        slug: "b",
        title: "Busca",
        lane: "tasks",
        orphan: false,
        ready: false,
        blockers: [dependency],
        ...patch,
    }) as CardDTO;

const element = (
    current: CardDTO,
    onToggle?: (target: CardDTO, enabled: boolean) => void,
    isSaving = false
) => (
    <StartOnReleaseControl
        boardsDictionary={boardsDictionary}
        card={current}
        isSaving={isSaving}
        onToggle={onToggle}
        showHint
    />
);

afterEach(cleanup);

describe("StartOnReleaseControl", () => {
    it("shows nothing to who cannot trigger an unmarked card", () => {
        const { container } = render(element(card()));

        expect(container.innerHTML).toBe("");
    });

    it("shows nothing for an unmarked card that another blocker holds", () => {
        const { container } = render(
            element(
                card({
                    blockers: [
                        { reason: "status_blocked", status: "deferred" },
                    ],
                }),
                vi.fn()
            )
        );

        expect(container.innerHTML).toBe("");
    });

    it("says who marked, without a button for who cannot trigger", () => {
        render(element(card({ startOnRelease })));

        expect(screen.getByText("Começa quando liberar · @octo")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("says a released card waits for the approval, and undoes", () => {
        const onToggle = vi.fn();
        const released = card({ startOnRelease, blockers: [] });
        render(element(released, onToggle));

        expect(screen.getByText("Começa ao ser aprovada · @octo")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: UNDO }));

        expect(onToggle).toHaveBeenCalledWith(released, false);
    });

    it("keeps the same focused button through saving and marking", () => {
        const onToggle = vi.fn();
        const { rerender } = render(element(card(), onToggle));
        const button = screen.getByRole("button", { name: MARK });
        expect(screen.getByText("Usa a sua credencial.")).toBeTruthy();
        button.focus();

        rerender(element(card(), onToggle, true));
        fireEvent.click(button);
        expect(onToggle).not.toHaveBeenCalled();
        expect((button as HTMLButtonElement).disabled).toBe(false);

        rerender(element(card({ startOnRelease }), onToggle));

        expect(screen.getByRole("button", { name: UNDO })).toBe(button);
        expect(document.activeElement).toBe(button);
    });
});
