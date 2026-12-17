import { COLUMN_COLORS } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    cardColumnId,
    columnColorClass,
    columnColorOf,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/columnColor";

describe("columnColorClass", () => {
    it("maps every palette color to its lane token pair", () => {
        for (const color of COLUMN_COLORS) {
            expect(columnColorClass(color)).toBe(
                `bg-lane-${color} text-lane-${color}-foreground`
            );
        }
    });

    it("adds no class for a column without color", () => {
        expect(columnColorClass(null)).toBe("");
    });
});

describe("columnColorOf", () => {
    it("reads the resolved color and gives null to an unknown column", () => {
        expect(columnColorOf("drafts", { drafts: "amber" })).toBe("amber");
        expect(columnColorOf("stage:gone", { drafts: "amber" })).toBeNull();
    });
});

describe("cardColumnId", () => {
    it("points a card at the column that holds it", () => {
        expect(
            cardColumnId({ lane: "stage", ready: true, stageKey: "develop" })
        ).toBe("stage:develop");
        expect(
            cardColumnId({ lane: "drafts", ready: false, stageKey: null })
        ).toBe("drafts");
        expect(
            cardColumnId({ lane: "tasks", ready: true, stageKey: null })
        ).toBe("tasks");
        expect(
            cardColumnId({ lane: "tasks", ready: false, stageKey: null })
        ).toBeNull();
    });
});
