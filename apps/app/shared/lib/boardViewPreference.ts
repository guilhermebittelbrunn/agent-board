"use client";

import { setCookie } from "@repo/shared/utils";
import { BOARD_VIEW_COOKIE, type BoardViewMode } from "./boardViewMode";
import { PREFERENCE_COOKIE_TTL_SECONDS } from "./themePreference";

/** One cookie for every board: the server reads it to render the chosen mode on the first paint. */
export function storeBoardViewMode(mode: BoardViewMode): void {
    if (typeof window === "undefined") {
        return;
    }
    setCookie(BOARD_VIEW_COOKIE, mode, PREFERENCE_COOKIE_TTL_SECONDS);
}
