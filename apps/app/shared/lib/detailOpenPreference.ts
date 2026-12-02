"use client";

import { useSyncExternalStore } from "react";

export type DetailOpenMode = "page" | "modal" | "panel";

export const DETAIL_OPEN_MODES: readonly DetailOpenMode[] = [
    "page",
    "modal",
    "panel",
];

const STORAGE_KEY = "agent-board:detail-open-mode";
const CHANGE_EVENT = "agent-board:detail-open-mode-change";
const DEFAULT_MODE: DetailOpenMode = "page";

export function readDetailOpenMode(): DetailOpenMode {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        return (
            DETAIL_OPEN_MODES.find((mode) => mode === stored) ?? DEFAULT_MODE
        );
    } catch {
        return DEFAULT_MODE;
    }
}

export function storeDetailOpenMode(mode: DetailOpenMode): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
        // Storage can be blocked; the mode then lasts only until the next change event.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
    window.addEventListener("storage", onChange);
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(CHANGE_EVENT, onChange);
    };
}

export function useDetailOpenMode(): DetailOpenMode {
    return useSyncExternalStore(
        subscribe,
        readDetailOpenMode,
        () => DEFAULT_MODE
    );
}
