const RUN_PARAM = "run";

type SearchSource = { get(name: string): string | null };

/** The run a card address asks to open, or `null` when it asks for none. */
export function linkedRunOf(params: SearchSource | null): string | null {
    return params?.get(RUN_PARAM) || null;
}

export function linkedRunHref(cardHref: string, runId: string): string {
    return `${cardHref}?${RUN_PARAM}=${encodeURIComponent(runId)}`;
}

export function clearLinkedRun(): void {
    const url = new URL(window.location.href);
    url.searchParams.delete(RUN_PARAM);
    // Carrying Next's own history state over would leave its router on the previous address.
    const boardDetail = window.history.state?.boardDetail;
    window.history.replaceState(
        boardDetail ? { boardDetail } : null,
        "",
        `${url.pathname}${url.search}`
    );
}
