import type { CardDTO } from "@repo/sdk/src/types";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useStageRunDialogStore } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/stageRunDialogStore";

const card = { id: "b__search", slug: "search", title: "Busca" } as CardDTO;

const store = () => useStageRunDialogStore.getState();

beforeEach(() => {
    useStageRunDialogStore.setState(
        useStageRunDialogStore.getInitialState(),
        true
    );
});
afterEach(() => {
    document.body.replaceChildren();
});

describe("stageRunDialogStore", () => {
    it("opens the trigger confirmation and remembers the focused control of the card", () => {
        const button = document.createElement("button");
        document.body.append(button);
        button.focus();

        store().requestTrigger({ card, stageKey: "analyze", kind: "drag" });

        expect(store().trigger).toEqual({
            card,
            stageKey: "analyze",
            kind: "drag",
        });
        expect(store().opener).toEqual({ cardId: card.id, element: button });
    });

    it("closes both run dialogs but keeps the opener for the focus return", () => {
        store().requestStop(card);
        expect(store().stopCard).toBe(card);

        store().close();

        expect(store().stopCard).toBeNull();
        expect(store().trigger).toBeNull();
        expect(store().opener?.cardId).toBe(card.id);
    });

    it("hands the opener over once", () => {
        store().requestStop(card);

        expect(store().takeOpener()?.cardId).toBe(card.id);
        expect(store().takeOpener()).toBeNull();
    });

    it("opens and closes the new spec dialog", () => {
        store().openNewSpec();
        expect(store().newSpecOpen).toBe(true);

        store().setNewSpecOpen(false);
        expect(store().newSpecOpen).toBe(false);
    });

    it("goes back to the initial state on reset", () => {
        store().requestTrigger({ card, stageKey: "analyze", kind: "rerun" });
        store().openNewSpec();

        store().reset();

        expect(store().trigger).toBeNull();
        expect(store().stopCard).toBeNull();
        expect(store().newSpecOpen).toBe(false);
        expect(store().opener).toBeNull();
    });
});
