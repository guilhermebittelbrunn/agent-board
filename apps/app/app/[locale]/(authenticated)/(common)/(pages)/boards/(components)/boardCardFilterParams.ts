import {
    type CardFilter,
    type CardFilterStatus,
    type CardFilterTurn,
    normalizeCardFilter,
} from "@repo/kanban-contract";

const TURN_PARAM = "vez";
const STATUS_PARAM = "estado";
const CYCLE_PARAM = "ciclo";

const TURN_TOKENS: Record<CardFilterTurn, string> = {
    you: "voce",
    runner: "runner",
};

const STATUS_TOKENS: Record<CardFilterStatus, string> = {
    running: "rodando",
    waiting: "aguardando",
    failed: "falhou",
    pull_request_open: "pr-aberta",
};

const valuesOf = (params: Pick<URLSearchParams, "getAll">, key: string) =>
    params
        .getAll(key)
        .flatMap((value) => value.split(","))
        .map((value) => value.trim())
        .filter((value) => value !== "");

const fromTokens = (
    tokens: Record<string, string>,
    values: string[]
): string[] =>
    values.flatMap((value) =>
        Object.entries(tokens)
            .filter(([, token]) => token === value)
            .map(([key]) => key)
    );

export function parseBoardCardFilter(
    params: Pick<URLSearchParams, "getAll">
): CardFilter {
    return normalizeCardFilter({
        turns: fromTokens(TURN_TOKENS, valuesOf(params, TURN_PARAM)),
        statuses: fromTokens(STATUS_TOKENS, valuesOf(params, STATUS_PARAM)),
        cycleIds: valuesOf(params, CYCLE_PARAM),
    });
}

/** Rewrites only the filter params; every other param stays as it was. */
export function boardCardFilterHref(
    pathname: string,
    params: Pick<URLSearchParams, "toString">,
    filter: CardFilter
): string {
    const next = new URLSearchParams(params.toString());
    const fields: [string, string[]][] = [
        [TURN_PARAM, filter.turns.map((turn) => TURN_TOKENS[turn])],
        [STATUS_PARAM, filter.statuses.map((status) => STATUS_TOKENS[status])],
        [CYCLE_PARAM, filter.cycleIds],
    ];
    for (const [key, values] of fields) {
        next.delete(key);
        if (values.length > 0) {
            next.set(key, values.join(","));
        }
    }
    const query = next.toString();
    return query === "" ? pathname : `${pathname}?${query}`;
}
