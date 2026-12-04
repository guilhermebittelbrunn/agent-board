"use client";

import { type MouseEvent, useContext } from "react";
import { useDetailOpenMode } from "@/shared/lib/detailOpenPreference";
import {
    DetailOverlayContext,
    type DetailTarget,
} from "./detailOverlayContext";

const isModifiedClick = (event: MouseEvent) =>
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey;

export function useOpenDetail() {
    const mode = useDetailOpenMode();
    const context = useContext(DetailOverlayContext);
    const opensInOverlay = mode !== "page" && context !== null;

    const openDetail = (target: DetailTarget, href: string): boolean => {
        if (!opensInOverlay) {
            return false;
        }
        context.open(target, href);
        return true;
    };

    const onDetailClick =
        (target: DetailTarget, href: string) => (event: MouseEvent) => {
            if (!opensInOverlay || isModifiedClick(event)) {
                return;
            }
            event.preventDefault();
            context.open(target, href);
        };

    return { openDetail, onDetailClick };
}
