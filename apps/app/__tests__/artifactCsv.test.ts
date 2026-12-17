import { describe, expect, it } from "vitest";
import { parseCsvPreview } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/artifactCsv";

const CAP = 200;
const TOTAL = 250;

describe("parseCsvPreview", () => {
    it("reads the first record as the header", () => {
        expect(parseCsvPreview("id,name\n1,a\n2,b\n", CAP)).toEqual({
            header: ["id", "name"],
            rows: [
                ["1", "a"],
                ["2", "b"],
            ],
            totalRows: 2,
        });
    });

    it("keeps commas, escaped quotes and line breaks inside quotes in one cell", () => {
        const { rows } = parseCsvPreview(
            'a,b\n"x, y","say ""hi"""\n"line1\nline2",z\n',
            CAP
        );

        expect(rows).toEqual([
            ["x, y", 'say "hi"'],
            ["line1\nline2", "z"],
        ]);
    });

    it("reads CRLF records", () => {
        expect(parseCsvPreview("a,b\r\n1,2\r\n", CAP).rows).toEqual([
            ["1", "2"],
        ]);
    });

    it("cuts the rows at the cap and still counts them all", () => {
        const body = Array.from({ length: TOTAL }, (_, i) => `${i},x`).join(
            "\n"
        );

        const preview = parseCsvPreview(`n,v\n${body}\n`, CAP);

        expect(preview.rows).toHaveLength(CAP);
        expect(preview.totalRows).toBe(TOTAL);
    });

    it("answers an empty preview for an empty file", () => {
        expect(parseCsvPreview("", CAP)).toEqual({
            header: [],
            rows: [],
            totalRows: 0,
        });
    });
});
