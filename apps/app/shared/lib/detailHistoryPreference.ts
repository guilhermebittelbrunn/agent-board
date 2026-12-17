"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "agent-board:detail-history-collapsed";
const CHANGE_EVENT = "agent-board:detail-history-change";

export function readDetailHistoryCollapsed(): boolean {
    try {
        return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
        return false;
    }
}

export function storeDetailHistoryCollapsed(collapsed: boolean): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
        // Storage can be blocked (private mode); the history then starts expanded each time.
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

export function useDetailHistoryCollapsed(): boolean {
    return useSyncExternalStore(
        subscribe,
        readDetailHistoryCollapsed,
        () => false
    );
}
