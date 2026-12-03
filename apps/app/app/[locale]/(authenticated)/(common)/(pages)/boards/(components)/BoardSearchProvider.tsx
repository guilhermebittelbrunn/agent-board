"use client";

import { type ReactNode, useEffect } from "react";
import {
    BoardSearchStoreProvider,
    useBoardSearchStore,
} from "../(stores)/boardSearchStore";
import { BoardSearchDialog } from "./BoardSearchDialog";

type BoardSearchProviderProps = {
    boardId: string;
    isApplePlatform: boolean;
    children: ReactNode;
};

function BoardSearchShortcut() {
    const isApplePlatform = useBoardSearchStore(
        (state) => state.isApplePlatform
    );
    const toggle = useBoardSearchStore((state) => state.toggle);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const modifier = isApplePlatform ? event.metaKey : event.ctrlKey;
            if (
                !modifier ||
                event.altKey ||
                event.shiftKey ||
                event.isComposing ||
                event.repeat ||
                event.key.toLowerCase() !== "k"
            ) {
                return;
            }
            event.preventDefault();
            toggle?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isApplePlatform, toggle]);

    return null;
}

export function BoardSearchProvider({
    boardId,
    isApplePlatform,
    children,
}: BoardSearchProviderProps) {
    return (
        <BoardSearchStoreProvider isApplePlatform={isApplePlatform}>
            {children}
            <BoardSearchShortcut />
            <BoardSearchDialog boardId={boardId} />
        </BoardSearchStoreProvider>
    );
}
