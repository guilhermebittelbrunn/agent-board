import { describe, expect, it } from "vitest";
import { parseBoardConfig } from "../src/boardConfig";
import {
    COLUMN_COLORS,
    columnColorsSchema,
    defaultColumnColor,
    diffColumnColors,
    resolveColumnColors,
} from "../src/columnColors";

const parsed = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [
        { key: "analyze", column: "Análise", command: "/analyze" },
        { key: "develop", column: "Executando", command: "/develop" },
    ],
});
if (!parsed.success) {
    throw parsed.error;
}
const config = parsed.data;

describe("defaultColumnColor", () => {
    it("cycles the palette by position", () => {
        expect(defaultColumnColor(0)).toBe(COLUMN_COLORS[0]);
        expect(defaultColumnColor(COLUMN_COLORS.length)).toBe(COLUMN_COLORS[0]);
        expect(defaultColumnColor(COLUMN_COLORS.length + 1)).toBe(
            COLUMN_COLORS[1]
        );
    });
});

describe("resolveColumnColors", () => {
    it("uses the stored color and falls back to the position color", () => {
        const resolved = resolveColumnColors(config, { drafts: "rose" });
        expect(resolved).toEqual({
            drafts: "rose",
            tasks: COLUMN_COLORS[1],
            "stage:analyze": COLUMN_COLORS[2],
            "stage:develop": COLUMN_COLORS[3],
            done: COLUMN_COLORS[4],
        });
    });
});

describe("columnColorsSchema", () => {
    it("accepts fixed lanes and stage columns", () => {
        expect(
            columnColorsSchema.safeParse({
                drafts: "amber",
                "stage:develop": "violet",
            }).success
        ).toBe(true);
    });

    it("refuses a color outside the palette", () => {
        expect(columnColorsSchema.safeParse({ drafts: "red" }).success).toBe(
            false
        );
    });

    it("refuses a malformed column id", () => {
        expect(
            columnColorsSchema.safeParse({ "stage:Bad Key": "blue" }).success
        ).toBe(false);
        expect(columnColorsSchema.safeParse({ other: "blue" }).success).toBe(
            false
        );
    });
});

describe("diffColumnColors", () => {
    it("reports automatic as null on either side", () => {
        expect(diffColumnColors({}, { drafts: "amber" })).toEqual([
            {
                columnId: "drafts",
                field: "color",
                before: null,
                after: "amber",
            },
        ]);
        expect(diffColumnColors({ drafts: "amber" }, {})).toEqual([
            {
                columnId: "drafts",
                field: "color",
                before: "amber",
                after: null,
            },
        ]);
    });

    it("ignores columns that did not change", () => {
        expect(diffColumnColors({ done: "blue" }, { done: "blue" })).toEqual(
            []
        );
    });
});
