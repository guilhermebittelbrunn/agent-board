import { useEffect, useRef, useState } from "react";
import type { GroupedColumn } from "./groupCardsByColumn";

/** Where the card moved by its menu should be once the board shows the move. */
export type FocusTarget = {
    cardId: string;
    columnId: string;
    index: number | null;
};

/**
 * The moved card is unmounted and mounted again in its new list, which drops the keyboard
 * focus on the body; it goes back to the card's menu once the card is there.
 */
export function useMovedCardMenuFocus(columns: GroupedColumn[]) {
    const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!focusTarget) {
            return;
        }
        const position =
            columns
                .find(({ column }) => column.id === focusTarget.columnId)
                ?.cards.findIndex((item) => item.id === focusTarget.cardId) ??
            -1;
        if (
            position === -1 ||
            (focusTarget.index !== null && position !== focusTarget.index)
        ) {
            return;
        }
        setFocusTarget(null);
        const menu = Array.from(
            containerRef.current?.querySelectorAll<HTMLElement>(
                "[data-card-menu]"
            ) ?? []
        ).find((element) => element.dataset.cardMenu === focusTarget.cardId);
        menu?.querySelector<HTMLElement>("button")?.focus();
    }, [focusTarget, columns]);

    return { containerRef, setFocusTarget };
}
