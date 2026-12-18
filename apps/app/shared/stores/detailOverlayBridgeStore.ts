import { create } from "zustand";
import type { DetailTarget } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";

type DetailOverlayBridge = {
    boardId: string | null;
    open: ((target: DetailTarget, href: string) => void) | null;
    register: (
        boardId: string,
        open: (target: DetailTarget, href: string) => void
    ) => void;
    clear: () => void;
};

/**
 * The navbar sits above the board layout, so its notification bell cannot read the board's
 * detail overlay context; the overlay provider publishes how to open it here while a board is open.
 */
export const useDetailOverlayBridgeStore = create<DetailOverlayBridge>(
    (set) => ({
        boardId: null,
        open: null,
        register: (boardId, open) => set({ boardId, open }),
        clear: () => set({ boardId: null, open: null }),
    })
);
