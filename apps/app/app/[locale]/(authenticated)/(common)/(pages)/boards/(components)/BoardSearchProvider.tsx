"use client";

import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";
import { BoardSearchDialog } from "./BoardSearchDialog";

type BoardSearchContextValue = {
    openSearch: () => void;
    isApplePlatform: boolean;
};

const BoardSearchContext = createContext<BoardSearchContextValue | null>(null);

export const useBoardSearch = () => useContext(BoardSearchContext);

type BoardSearchProviderProps = {
    boardId: string;
    isApplePlatform: boolean;
    children: ReactNode;
};

export function BoardSearchProvider({
    boardId,
    isApplePlatform,
    children,
}: BoardSearchProviderProps) {
    const [open, setOpen] = useState(false);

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
            setOpen((current) => !current);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isApplePlatform]);

    const value = useMemo(
        () => ({ openSearch: () => setOpen(true), isApplePlatform }),
        [isApplePlatform]
    );

    return (
        <BoardSearchContext.Provider value={value}>
            {children}
            <BoardSearchDialog
                boardId={boardId}
                onOpenChange={setOpen}
                open={open}
            />
        </BoardSearchContext.Provider>
    );
}
