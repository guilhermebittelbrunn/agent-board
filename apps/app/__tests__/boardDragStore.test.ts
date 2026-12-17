import type { CardDTO } from "@repo/sdk/src/types";
import { beforeEach, describe, expect, it } from "vitest";
import { useBoardDragStore } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/boardDragStore";

const card = {
    id: "b__search",
    slug: "search",
    lane: "tasks",
    stageKey: null,
    title: "Busca",
} as unknown as CardDTO;

beforeEach(() => {
    useBoardDragStore.setState(useBoardDragStore.getInitialState(), true);
});

describe("boardDragStore", () => {
    it("keeps only the fields the drop rules read from the dragged card", () => {
        useBoardDragStore.getState().start(card);

        expect(useBoardDragStore.getState().dragging).toEqual({
            id: "b__search",
            slug: "search",
            lane: "tasks",
            stageKey: null,
        });
    });

    it("keeps the blocked columns until the drag ends", () => {
        const { start, end } = useBoardDragStore.getState();
        start(card, { develop: "Análise" });

        expect(useBoardDragStore.getState().blockedColumns).toEqual({
            develop: "Análise",
        });

        end();
        expect(useBoardDragStore.getState().blockedColumns).toEqual({});
    });

    it("clears the blocked columns on reset", () => {
        const { start, reset } = useBoardDragStore.getState();
        start(card, { develop: "Análise" });

        reset();

        expect(useBoardDragStore.getState().blockedColumns).toEqual({});
    });

    it("keeps the same state when the pointer stays over the same column", () => {
        const { over } = useBoardDragStore.getState();
        over("analyze");
        const before = useBoardDragStore.getState();

        over("analyze");

        expect(useBoardDragStore.getState()).toBe(before);
    });

    it("clears the target only when leaving the current column", () => {
        const { over, leave } = useBoardDragStore.getState();
        over("develop");

        leave("analyze");
        expect(useBoardDragStore.getState().dropColumnId).toBe("develop");

        leave("develop");
        expect(useBoardDragStore.getState().dropColumnId).toBeNull();
    });

    it("keeps the arrived card through the end of the drag and drops it on reset", () => {
        const { start, arrive, end, reset } = useBoardDragStore.getState();
        start(card);
        arrive("b__search", "analyze");
        end();
        expect(useBoardDragStore.getState().arrived).toEqual({
            cardId: "b__search",
            columnId: "analyze",
        });

        reset();
        expect(useBoardDragStore.getState().arrived).toBeNull();
    });

    it("goes back to the initial state on end and on reset", () => {
        const { start, over, end, reset } = useBoardDragStore.getState();
        start(card);
        over("analyze");
        end();
        expect(useBoardDragStore.getState()).toMatchObject({
            dragging: null,
            dropColumnId: null,
        });

        start(card);
        over("analyze");
        reset();
        expect(useBoardDragStore.getState()).toMatchObject({
            dragging: null,
            dropColumnId: null,
        });
    });
});
