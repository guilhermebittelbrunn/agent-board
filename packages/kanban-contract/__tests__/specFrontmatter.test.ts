import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
    firstHeading,
    MAX_SPEC_CONTENDS_ON,
    parseSpecFrontmatter,
    SPEC_FRONTMATTER_MESSAGE_MAX,
    specBody,
} from "../src/specFrontmatter";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function repositorySpecFiles(): string[] {
    const backlog = readdirSync(`${REPO_ROOT}specs/features`)
        .filter((name) => name.endsWith(".md"))
        .map((name) => `specs/features/${name}`);
    const archived = readdirSync(`${REPO_ROOT}docs/features`)
        .map((slug) => `docs/features/${slug}/spec.md`)
        .filter((file) => existsSync(`${REPO_ROOT}${file}`));
    return [...backlog, ...archived, "specs/reference/TEMPLATE.md"];
}

const ERROR_LINE = 4;
const LONG_MESSAGE = 400;

describe("parseSpecFrontmatter on this repository", () => {
    it.each(repositorySpecFiles())("reads %s", (file) => {
        const text = readFileSync(`${REPO_ROOT}${file}`, "utf8");

        expect(parseSpecFrontmatter(text)).toMatchObject({ ok: true });
    });
});

describe("parseSpecFrontmatter", () => {
    it("reads id, title and status", () => {
        const text =
            "---\nid: search-cards\ntitle: Busca por texto\nstatus: approved\narea: [apps/app]\n---\n\n# Busca\n";

        expect(parseSpecFrontmatter(text)).toEqual({
            ok: true,
            spec: {
                id: "search-cards",
                title: "Busca por texto",
                status: "approved",
                dependsOn: [],
                contendsOn: [],
            },
        });
    });

    it("returns null for a file without frontmatter", () => {
        expect(parseSpecFrontmatter("# Specs\n\nSome text.\n")).toBeNull();
        expect(parseSpecFrontmatter("")).toBeNull();
    });

    it("refuses a block without id or status", () => {
        expect(parseSpecFrontmatter("---\nid: x\n---\n")).toEqual({
            ok: false,
            error: { code: "status_missing", message: null, line: null },
        });
        expect(parseSpecFrontmatter("---\nstatus: approved\n---\n")).toEqual({
            ok: false,
            error: { code: "id_missing", message: null, line: null },
        });
    });

    it("keeps title null when the block has none", () => {
        expect(
            parseSpecFrontmatter("---\nid: x\nstatus: proposed\n---\n# T\n")
        ).toEqual({
            ok: true,
            spec: {
                id: "x",
                title: null,
                status: "proposed",
                dependsOn: [],
                contendsOn: [],
            },
        });
    });

    it("refuses broken YAML and duplicated keys with the parser message", () => {
        for (const text of [
            "---\nid: [x\n---\n",
            "---\nid: a\nid: b\nstatus: approved\n---\n",
        ]) {
            expect(parseSpecFrontmatter(text)).toMatchObject({
                ok: false,
                error: { code: "yaml_invalid" },
            });
        }
    });

    it("refuses a block that is not a mapping", () => {
        expect(parseSpecFrontmatter("---\n- id: a\n---\n")).toEqual({
            ok: false,
            error: { code: "not_a_mapping", message: null, line: null },
        });
    });

    it("counts the line of a YAML error from the first line of the file", () => {
        const block = "id: x\nstatus: proposed\nid: y\n";
        for (const text of [
            `---\n${block}---\n`,
            `\uFEFF---\n${block}---\n`,
            `---\r\n${block.replaceAll("\n", "\r\n")}---\r\n`,
        ]) {
            const result = parseSpecFrontmatter(text);
            expect(result).toMatchObject({
                ok: false,
                error: { code: "yaml_invalid" },
            });
            if (result?.ok === false) {
                expect(result.error.line).toBe(ERROR_LINE);
                expect(result.error.message).toBeTruthy();
            }
        }
    });

    it("caps the parser message", () => {
        const result = parseSpecFrontmatter(
            `---\nid: [${"x".repeat(LONG_MESSAGE)}\n---\n`
        );
        if (result?.ok !== false) {
            throw new Error("expected a failure");
        }
        expect(result.error.message?.length).toBeLessThanOrEqual(
            SPEC_FRONTMATTER_MESSAGE_MAX
        );
    });

    it("reads depends_on as a list of ids and ignores other shapes", () => {
        const read = (value: string) => {
            const result = parseSpecFrontmatter(
                `---\nid: x\nstatus: proposed\n${value}---\n`
            );
            return result?.ok ? result.spec.dependsOn : "failed";
        };

        expect(read("depends_on: [a, b]\n")).toEqual(["a", "b"]);
        expect(read("")).toEqual([]);
        expect(read("depends_on: a\n")).toEqual([]);
        expect(read("depends_on: [a, 3]\n")).toEqual([]);
    });

    it("reads contends_on as normalized, unique paths capped at the limit", () => {
        const read = (value: string) => {
            const result = parseSpecFrontmatter(
                `---\nid: x\nstatus: proposed\n${value}---\n`
            );
            return result?.ok ? result.spec.contendsOn : "failed";
        };

        expect(read("")).toEqual([]);
        expect(read("contends_on: a/b.ts\n")).toEqual([]);
        expect(read("contends_on: [a/b.ts, 3]\n")).toEqual([]);
        expect(
            read(
                'contends_on: ["./a/b.ts", " a/b.ts ", "a//b.ts", "c/", "./"]\n'
            )
        ).toEqual(["a/b.ts", "c"]);
        const many = Array.from({ length: 30 }, (_, i) => `f${i}.ts`);
        expect(read(`contends_on: [${many.join(", ")}]\n`)).toHaveLength(
            MAX_SPEC_CONTENDS_ON
        );
    });

    it("refuses custom tags instead of running them", () => {
        expect(
            parseSpecFrontmatter(
                "---\nid: !!js/function 'function () {}'\nstatus: approved\n---\n"
            )
        ).toMatchObject({ ok: false, error: { code: "yaml_invalid" } });
    });

    it("refuses a block whose aliases expand into a huge object", () => {
        const lines = ["---", "a: &a [x, x, x, x, x, x, x, x, x, x]"];
        let previous = "a";
        for (const name of ["b", "c", "d", "e", "f", "g", "h"]) {
            lines.push(
                `${name}: &${name} [*${previous}, *${previous}, *${previous}, *${previous}, *${previous}, *${previous}, *${previous}, *${previous}, *${previous}, *${previous}]`
            );
            previous = name;
        }
        lines.push("id: x", "status: approved", "---");

        expect(parseSpecFrontmatter(lines.join("\n"))).toMatchObject({
            ok: false,
        });
    });

    it("accepts Windows line endings", () => {
        expect(
            parseSpecFrontmatter("---\r\nid: x\r\nstatus: approved\r\n---\r\n")
        ).toMatchObject({ ok: true, spec: { id: "x", status: "approved" } });
    });
});

describe("firstHeading", () => {
    it("reads the first level-one heading after the frontmatter", () => {
        expect(
            firstHeading("---\nid: x\nstatus: a\n---\n\n## Not this\n# Busca\n")
        ).toBe("Busca");
    });

    it("returns null when there is none", () => {
        expect(firstHeading("plain text")).toBeNull();
    });
});

describe("specBody", () => {
    it("drops the frontmatter block and keeps the markdown after it", () => {
        expect(
            specBody("---\nid: x\nstatus: a\n---\n\n# Busca\n\nTexto\n")
        ).toBe("\n\n# Busca\n\nTexto\n");
    });

    it("keeps a file without frontmatter as it is", () => {
        expect(specBody("# Busca\n\n---\n\nTexto")).toBe(
            "# Busca\n\n---\n\nTexto"
        );
    });
});
