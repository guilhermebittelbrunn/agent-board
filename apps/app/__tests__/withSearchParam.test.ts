import { describe, expect, it } from "vitest";
import { withSearchParam } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/withSearchParam";

const params = new URLSearchParams("period=30&stalled=7");

describe("withSearchParam", () => {
    it("rewrites one param and keeps the others", () => {
        expect(withSearchParam("/m", params, "period", "7")).toBe(
            "/m?period=7&stalled=7"
        );
    });

    it("drops a param with null", () => {
        expect(withSearchParam("/m", params, "stalled", null)).toBe(
            "/m?period=30"
        );
    });

    it("answers the bare path when nothing is left", () => {
        expect(
            withSearchParam(
                "/m",
                new URLSearchParams("stalled=7"),
                "stalled",
                null
            )
        ).toBe("/m");
    });
});
