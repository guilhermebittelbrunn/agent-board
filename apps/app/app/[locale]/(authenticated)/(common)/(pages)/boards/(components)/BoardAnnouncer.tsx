"use client";

import { useBoardAnnouncerStore } from "../(stores)/boardAnnouncerStore";

/** Reads out what a move, reorder, trigger or stop did, without re-rendering the board. */
export function BoardAnnouncer() {
    const message = useBoardAnnouncerStore((state) => state.message);
    return (
        <p aria-live="polite" className="sr-only">
            {message}
        </p>
    );
}
