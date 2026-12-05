"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { createStore, useStore } from "zustand";

type BoardSearchState = {
    open: boolean;
    isApplePlatform: boolean;
    setOpen: (open: boolean) => void;
    openSearch: () => void;
    toggle: () => void;
};

const createBoardSearchStore = (isApplePlatform: boolean) =>
    createStore<BoardSearchState>()((set) => ({
        open: false,
        isApplePlatform,
        setOpen: (open) => set({ open }),
        openSearch: () => set({ open: true }),
        toggle: () => set((state) => ({ open: !state.open })),
    }));

type BoardSearchStore = ReturnType<typeof createBoardSearchStore>;

const BoardSearchStoreContext = createContext<BoardSearchStore | null>(null);

// Hooks cannot be called conditionally, so outside the provider the hook subscribes to this
// store and discards what it reads. Nothing writes to it.
const detachedStore = createBoardSearchStore(false);

export function BoardSearchStoreProvider({
    isApplePlatform,
    children,
}: {
    isApplePlatform: boolean;
    children: ReactNode;
}) {
    const [store] = useState(() => createBoardSearchStore(isApplePlatform));
    return (
        <BoardSearchStoreContext.Provider value={store}>
            {children}
        </BoardSearchStoreContext.Provider>
    );
}

/** `null` outside the board layout, where the search does not exist. */
export function useBoardSearchStore<T>(
    selector: (state: BoardSearchState) => T
): T | null {
    const store = useContext(BoardSearchStoreContext);
    const selected = useStore(store ?? detachedStore, selector);
    return store ? selected : null;
}
