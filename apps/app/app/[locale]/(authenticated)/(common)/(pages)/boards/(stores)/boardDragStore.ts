import type { CardDTO } from "@repo/sdk/src/types";
import { create } from "zustand";

export type DraggedCard = Pick<CardDTO, "id" | "slug" | "lane" | "stageKey">;

/** The card the person just moved to another column, so only that card plays the entrance. */
export type ArrivedCard = { cardId: string; columnId: string };

type BoardDragState = {
    dragging: DraggedCard | null;
    dropColumnId: string | null;
    arrived: ArrivedCard | null;
    start: (card: CardDTO) => void;
    over: (columnId: string) => void;
    leave: (columnId: string) => void;
    arrive: (cardId: string, columnId: string) => void;
    end: () => void;
    reset: () => void;
};

const initialState = { dragging: null, dropColumnId: null, arrived: null };

export const useBoardDragStore = create<BoardDragState>()((set) => ({
    ...initialState,
    start: (card) =>
        set({
            dragging: {
                id: card.id,
                slug: card.slug,
                lane: card.lane,
                stageKey: card.stageKey,
            },
        }),
    over: (columnId) =>
        set((state) =>
            state.dropColumnId === columnId ? state : { dropColumnId: columnId }
        ),
    leave: (columnId) =>
        set((state) =>
            state.dropColumnId === columnId ? { dropColumnId: null } : state
        ),
    arrive: (cardId, columnId) => set({ arrived: { cardId, columnId } }),
    end: () => set({ dragging: null, dropColumnId: null }),
    reset: () => set(initialState),
}));
