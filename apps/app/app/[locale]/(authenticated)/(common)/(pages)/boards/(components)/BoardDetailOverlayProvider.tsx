"use client";

import { usePathname, useRouter } from "next/navigation";
import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useDetailOverlayBridgeStore } from "@/shared/stores/detailOverlayBridgeStore";
import { DetailOverlay } from "./DetailOverlay";
import {
    DetailOverlayContext,
    type DetailOverlayState,
    type DetailTarget,
    isSameDetailPath,
    pathOfHref,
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
    const router = useRouter();
    const pendingRef = useRef<
        (DetailOverlayState & { basePath: string }) | null
    >(null);

    // popstate arrives after the click, so a double click would otherwise go back twice.
    const leavingRef = useRef(false);

    const update = useCallback((next: DetailOverlayState | null) => {
        overlayRef.current = next;
        leavingRef.current = false;
        setOverlay(next);
    }, []);

    const open = useCallback(
        (target: DetailTarget, href: string, from?: string) => {
            const basePath =
                from ??
                overlayRef.current?.basePath ??
                window.location.pathname;
            // Next.js only syncs usePathname for entries without its own `__NA` flag, so
            // spreading the current state would leave the router on the previous URL.
            const state = { boardDetail: { target, href, basePath } };
            if (overlayRef.current) {
                window.history.replaceState(state, "", href);
            } else {
                window.history.pushState(state, "", href);
            }
            update({ target, href, basePath });
        },
        [update]
    );

    const openOverPage = useCallback(
        (target: DetailTarget, href: string, baseHref: string) => {
            pendingRef.current = {
                target,
                href,
                basePath: pathOfHref(baseHref),
            };
            router.replace(baseHref);
        },
        [router]
    );

    const close = useCallback(() => {
        if (overlayRef.current && !leavingRef.current) {
            leavingRef.current = true;
            window.history.back();
        }
    }, []);

    const leaveTo = useCallback(
        (href: string) => {
            const current = overlayRef.current;
            if (!current || leavingRef.current) {
                return;
            }
            leavingRef.current = true;
            // Going back keeps the filters and scroll of the page under the detail; any other
            // page takes the detail's entry, so Back never reopens what was closed.
            if (current.basePath === pathOfHref(href)) {
                window.history.back();
                return;
            }
            router.replace(href);
        },
        [router]
    );

    useEffect(() => {
        const onPopState = (event: PopStateEvent) =>
            update(event.state?.boardDetail ?? null);
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
    }, [update]);

    const previousPathname = useRef(pathname);
    useEffect(() => {
        // The router updates the pathname in a transition after pushState, so the first commit
        // of a fresh overlay still sees the old path; only a real path change can close it.
        const pathnameChanged = previousPathname.current !== pathname;
        previousPathname.current = pathname;
        const pending = pendingRef.current;
        if (pending && pathnameChanged) {
            pendingRef.current = null;
            if (pending.basePath === pathname) {
                open(pending.target, pending.href, pending.basePath);
                return;
            }
        }
        const current = overlayRef.current;
        if (
            pathnameChanged &&
            current &&
            !isSameDetailPath(current.href, pathname)
        ) {
            update(null);
        }
    }, [open, pathname, update]);

    const registerBridge = useDetailOverlayBridgeStore(
        (state) => state.register
    );
    const clearBridge = useDetailOverlayBridgeStore((state) => state.clear);
    useEffect(() => {
        registerBridge(boardId, open);
        return clearBridge;
    }, [boardId, open, registerBridge, clearBridge]);

    const value = useMemo(
        () => ({ overlay, open, close, openOverPage }),
        [overlay, open, close, openOverPage]
    );

    return (
        <DetailOverlayContext.Provider value={value}>
            {children}
            <DetailOverlay
                boardId={boardId}
                onClose={close}
                onLeave={leaveTo}
                overlay={overlay}
            />
        </DetailOverlayContext.Provider>
    );
}
