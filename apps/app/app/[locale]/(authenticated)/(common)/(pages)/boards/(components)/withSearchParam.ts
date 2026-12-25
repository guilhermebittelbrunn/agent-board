/** Rewrites one query param, or drops it with `null`; every other param stays as it was. */
export function withSearchParam(
    pathname: string,
    params: Pick<URLSearchParams, "toString">,
    key: string,
    value: string | null
): string {
    const next = new URLSearchParams(params.toString());
    if (value === null) {
        next.delete(key);
    } else {
        next.set(key, value);
    }
    const query = next.toString();
    return query === "" ? pathname : `${pathname}?${query}`;
}
