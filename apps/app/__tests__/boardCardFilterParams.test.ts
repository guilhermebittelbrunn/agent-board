import { EMPTY_CARD_FILTER } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    boardCardFilterHref,
    parseBoardCardFilter,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardCardFilterParams";

const parse = (query: string) =>
    parseBoardCardFilter(new URLSearchParams(query));

describe("parseBoardCardFilter", () => {
    it("reads the turn and the status tokens", () => {
        expect(parse("vez=voce&estado=falhou")).toEqual({
            turns: ["you"],
            statuses: ["failed"],
            cycleIds: [],
        });
    });

    it("accepts commas and repeated keys, once per value", () => {
        expect(parse("estado=falhou,pr-aberta&estado=falhou")).toEqual({
            ...EMPTY_CARD_FILTER,
            statuses: ["failed", "pull_request_open"],
        });
    });

    it("ignores unknown tokens and empty params", () => {
        expect(parse("estado=xyz&vez=&ciclo=")).toEqual(EMPTY_CARD_FILTER);
    });

    it("reads cycle ids as they are", () => {
        expect(parse("ciclo=c1,c2").cycleIds).toEqual(["c1", "c2"]);
    });
});

describe("boardCardFilterHref", () => {
    it("rewrites only the filter params and drops the empty ones", () => {
        const href = boardCardFilterHref(
            "/boards/b",
            new URLSearchParams("artifact=x&vez=voce&estado=falhou"),
            { ...EMPTY_CARD_FILTER, statuses: ["running", "waiting"] }
        );

        expect(href).toBe("/boards/b?artifact=x&estado=rodando%2Caguardando");
    });

    it("returns the bare path when nothing is left", () => {
        expect(
            boardCardFilterHref(
                "/boards/b",
                new URLSearchParams("vez=voce"),
                EMPTY_CARD_FILTER
            )
        ).toBe("/boards/b");
    });

    it("round-trips through the parser", () => {
        const filter = {
            turns: ["you" as const, "runner" as const],
            statuses: ["pull_request_open" as const],
            cycleIds: ["c1"],
        };
        const href = boardCardFilterHref("/p", new URLSearchParams(), filter);

        expect(parse(href.split("?")[1] ?? "")).toEqual(filter);
    });
});
