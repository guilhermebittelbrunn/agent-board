import type { CardDTO } from "@repo/sdk/src/types";
import { describe, expect, it, vi } from "vitest";
import { discardInOrder } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/discardCards";

const card = (slug: string) => ({ slug, title: slug }) as CardDTO;

const TOTAL = 3;

describe("discardInOrder", () => {
    it("goes in order, keeps going after a refusal and reports each one", async () => {
        const calls: string[] = [];
        const discardOne = vi.fn((target: CardDTO) => {
            calls.push(target.slug);
            return target.slug === "b"
                ? Promise.reject(new Error("refused"))
                : Promise.resolve(target);
        });

        const { stored, outcome } = await discardInOrder(
            [card("a"), card("b"), card("c")],
            discardOne,
            (error) => (error as Error).message
        );

        expect(calls).toEqual(["a", "b", "c"]);
        expect(stored.map((item) => item.slug)).toEqual(["a", "c"]);
        expect(outcome.discarded).toBe(stored.length);
        expect(outcome.total).toBe(TOTAL);
        expect(outcome.refused).toEqual([
            { card: card("b"), message: "refused" },
        ]);
    });
});
