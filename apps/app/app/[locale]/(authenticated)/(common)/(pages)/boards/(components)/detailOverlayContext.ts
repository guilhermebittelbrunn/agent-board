import { createContext } from "react";

export type DetailTarget =
    | { kind: "card"; slug: string }
    | { kind: "cycle"; cycleId: string }
    | { kind: "discovery"; discoveryId: string };

export type DetailOverlayState = {
    target: DetailTarget;
    href: string;
    /** Path of the page under the detail; absent on history entries written without it. */
    basePath?: string;
};

export type DetailOverlayContextValue = {
    overlay: DetailOverlayState | null;
    open: (target: DetailTarget, href: string) => void;
    close: () => void;
    openOverPage: (
        target: DetailTarget,
        href: string,
        baseHref: string
    ) => void;
};

export const DetailOverlayContext =
    createContext<DetailOverlayContextValue | null>(null);

const QUERY_OR_HASH = /[?#]/;

export const pathOfHref = (href: string): string =>
    href.split(QUERY_OR_HASH)[0];

export function isSameDetailPath(href: string, pathname: string): boolean {
    return pathOfHref(href) === pathname;
}

export function detailTargetOf(
    kind: DetailTarget["kind"],
    key: string
): DetailTarget {
    if (kind === "card") {
        return { kind, slug: key };
    }
    if (kind === "cycle") {
        return { kind, cycleId: key };
    }
    return { kind, discoveryId: key };
}
