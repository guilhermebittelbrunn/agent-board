import type { CardDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { groupNotReadyByStatus } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/notReadyGroups";

const card = (slug: string, status: string, overrides: Partial<CardDTO> = {}) =>
    ({
        id: `b__${slug}`,
        slug,
        orphan: false,
        spec: { status },
        ...overrides,
    }) as CardDTO;

describe("groupNotReadyByStatus", () => {
    it("orders the groups by the life of a spec", () => {
        const groups = groupNotReadyByStatus([
            card("a", "superseded"),
            card("b", "deferred"),
            card("c", "proposed"),
        ]);

        expect(groups.map((group) => group.key)).toEqual([
            "proposed",
            "deferred",
            "superseded",
        ]);
    });

    it("puts a removed spec in its own group whatever its status", () => {
        const groups = groupNotReadyByStatus([
            card("a", "proposed", { orphan: true }),
            card("b", "proposed"),
        ]);

        expect(
            groups.map((group) => [group.key, group.cards.map((c) => c.slug)])
        ).toEqual([
            ["proposed", ["b"]],
            ["orphan", ["a"]],
        ]);
    });

    it("gathers unknown statuses in other, before removed specs", () => {
        const groups = groupNotReadyByStatus([
            card("a", "weird", { orphan: false }),
            card("b", "approved", { orphan: true }),
            card("c", "rejected"),
        ]);

        expect(groups.map((group) => group.key)).toEqual([
            "rejected",
            "other",
            "orphan",
        ]);
    });

    it("leaves empty groups out and keeps the incoming order inside a group", () => {
        expect(groupNotReadyByStatus([])).toEqual([]);
        const [group] = groupNotReadyByStatus([
            card("b", "proposed"),
            card("a", "proposed"),
        ]);
        expect(group?.cards.map((c) => c.slug)).toEqual(["b", "a"]);
    });
});
