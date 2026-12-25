"use client";

import { useIsMobile } from "@repo/design-system/hooks/useMediaQuery";
import { type MouseEvent, useContext } from "react";
import { useDetailOpenMode } from "@/shared/lib/detailOpenPreference";
import {
    DetailOverlayContext,
    type DetailTarget,
} from "./detailOverlayContext";

export const isModifiedClick = (event: MouseEvent) =>
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey;

export function useOpenDetail() {
    const mode = useDetailOpenMode();
    const isMobile = useIsMobile();
    const context = useContext(DetailOverlayContext);
    const opensInOverlay = mode !== "page" && !isMobile && context !== null;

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
