"use client";

import { usePathname } from "next/navigation";
import { type MouseEvent, useContext } from "react";
import { DetailOverlayContext, pathOfHref } from "./detailOverlayContext";
import { isModifiedClick, useOpenDetail } from "./useOpenDetail";

/** Click of a link to a run's log: the card page only changes its address, the board opens the card. */
export function useOpenRunLog(slug: string, href: string) {
    const pathname = usePathname();
    const overlay = useContext(DetailOverlayContext)?.overlay ?? null;
    const { onDetailClick } = useOpenDetail();

    return (event: MouseEvent) => {
        // An open overlay also carries the card's path, so it is told apart by being open.
        if (overlay === null && pathname === pathOfHref(href)) {
            if (!isModifiedClick(event)) {
                event.preventDefault();
                window.history.replaceState(null, "", href);
            }
            return;
        }
        onDetailClick({ kind: "card", slug }, href)(event);
    };
}
