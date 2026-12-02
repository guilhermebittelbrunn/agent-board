"use client";

import { usePathname } from "next/navigation";
import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { DetailOverlay } from "./DetailOverlay";
import {
    DetailOverlayContext,
    type DetailOverlayState,
    type DetailTarget,
    isSameDetailPath,
} from "./detailOverlayContext";

type BoardDetailOverlayProviderProps = {
    boardId: string;
    children: ReactNode;
};

/**
 * Keeps the open detail in client state and mirrors it in the history: the URL is the real
 * detail page, so a reload renders it full page, and Back closes the overlay.
 */
export function BoardDetailOverlayProvider({
    boardId,
    children,
}: BoardDetailOverlayProviderProps) {
    const [overlay, setOverlay] = useState<DetailOverlayState | null>(null);
    const overlayRef = useRef<DetailOverlayState | null>(null);
    const pathname = usePathname();

    const update = useCallback((next: DetailOverlayState | null) => {
        overlayRef.current = next;
        setOverlay(next);
    }, []);

    const open = useCallback(
        (target: DetailTarget, href: string) => {
            // Next.js only syncs usePathname for entries without its own `__NA` flag, so
            // spreading the current state would leave the router on the previous URL.
            const state = { boardDetail: { target, href } };
            if (overlayRef.current) {
                window.history.replaceState(state, "", href);
            } else {
                window.history.pushState(state, "", href);
            }
            update({ target, href });
        },
        [update]
    );

    const close = useCallback(() => {
        if (overlayRef.current) {
            window.history.back();
        }
    }, []);

    useEffect(() => {
        const onPopState = (event: PopStateEvent) =>
            update(event.state?.boardDetail ?? null);
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
    }, [update]);

    useEffect(() => {
        if (overlay && !isSameDetailPath(overlay.href, pathname)) {
            update(null);
        }
    }, [overlay, pathname, update]);

    const value = useMemo(
        () => ({ overlay, open, close }),
        [overlay, open, close]
    );

    return (
        <DetailOverlayContext.Provider value={value}>
            {children}
            <DetailOverlay
                boardId={boardId}
                onClose={close}
                overlay={overlay}
            />
        </DetailOverlayContext.Provider>
    );
}
