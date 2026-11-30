"use client";

import { FIRESTORE_QUOTA_EXCEEDED } from "@repo/kanban-contract";
import { useEffect } from "react";
import { apiClient } from "@/shared/lib/client";

const UNAVAILABLE_SEGMENT = "unavailable";

const isOnUnavailablePage = (pathname: string) =>
    pathname.split("/")[2] === UNAVAILABLE_SEGMENT;

/** The locale is the first segment of every page path. */
export function unavailablePathFor(
    location: Pick<Location, "pathname" | "search">
) {
    const locale = location.pathname.split("/")[1] ?? "";
    const from = `${location.pathname}${location.search}`;
    return `/${locale}/${UNAVAILABLE_SEGMENT}?from=${encodeURIComponent(from)}`;
}

/**
 * Any API call answered with an exhausted Firestore quota takes the person to the page
 * that explains it, carrying where they were so "try again" brings them back.
 */
export function ServiceUnavailableRedirect() {
    useEffect(
        () =>
            apiClient.onErrorCode(FIRESTORE_QUOTA_EXCEEDED, () => {
                if (isOnUnavailablePage(window.location.pathname)) {
                    return;
                }
                window.location.assign(unavailablePathFor(window.location));
            }),
        []
    );

    return null;
}
