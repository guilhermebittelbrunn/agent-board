import { parseDocument } from "yaml";

export type SpecFrontmatter = {
    id: string;
    title: string | null;
    status: string;
    dependsOn: string[];
    contendsOn: string[];
};

export const MAX_SPEC_CONTENDS_ON = 20;

export const SPEC_FRONTMATTER_ERROR_CODES = [
    "yaml_invalid",
    "not_a_mapping",
    "id_missing",
    "status_missing",
] as const;
export type SpecFrontmatterErrorCode =
    (typeof SPEC_FRONTMATTER_ERROR_CODES)[number];

export const SPEC_FRONTMATTER_MESSAGE_MAX = 200;

/** `line` counts from the first line of the file; `message` is the YAML parser's, capped. */
export type SpecFrontmatterError = {
    code: SpecFrontmatterErrorCode;
    message: string | null;
    line: number | null;
};

/**
 * `null`: the file does not open with a frontmatter block, so it is not a spec (a README,
 * a doc the index links to). `{ ok: false }`: the block exists but is not readable or
 * misses `id` or `status`.
 */
export type SpecFrontmatterResult =
    | null
    | { ok: false; error: SpecFrontmatterError }
    | { ok: true; spec: SpecFrontmatter };

const OPENING = /^﻿?---[ \t]*\r?\n/;
const CLOSING = /^---[ \t]*$/m;
const HEADING = /^#[ \t]+(.+?)[ \t#]*$/m;

const textOf = (value: unknown): string | null =>
    typeof value === "string" && value.trim().length > 0 ? value.trim() : null;

const failure = (code: SpecFrontmatterErrorCode): SpecFrontmatterResult => ({
    ok: false,
    error: { code, message: null, line: null },
});

const cappedMessage = (message: string): string | null => {
    const first = message.trim();
    return first.length === 0
        ? null
        : first.slice(0, SPEC_FRONTMATTER_MESSAGE_MAX);
};

const OPENING_LINES = 1;

function lineOf(block: string, offset: number | undefined): number | null {
    if (offset === undefined) {
        return null;
    }
    let breaks = 0;
    for (let index = 0; index < offset && index < block.length; index++) {
        if (block[index] === "\n") {
            breaks++;
        }
    }
    return 1 + OPENING_LINES + breaks;
}

function textListOf(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.every((item) => textOf(item) !== null)
        ? value.map((item) => textOf(item) as string)
        : [];
}

/** Trims, drops a leading `./`, a trailing `/` and repeated slashes; `""` when nothing is left. */
export function normalizeContendedPath(path: string): string {
    let normalized = path.trim().replace(/\/{2,}/g, "/");
    while (normalized.startsWith("./")) {
        normalized = normalized.slice(2);
    }
    return normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
}

function contendsOnOf(value: unknown): string[] {
    const paths = textListOf(value)
        .map(normalizeContendedPath)
        .filter((path) => path.length > 0);
    return [...new Set(paths)].slice(0, MAX_SPEC_CONTENDS_ON);
}

function splitFrontmatter(
    text: string
): { block: string; body: string } | null {
    const opening = OPENING.exec(text);
    if (!opening) {
        return null;
    }
    const rest = text.slice(opening[0].length);
    const closing = CLOSING.exec(rest);
    if (!closing) {
        return { block: rest, body: "" };
    }
    return {
        block: rest.slice(0, closing.index),
        body: rest.slice(closing.index + closing[0].length),
    };
}

/**
 * Reads the frontmatter of a spec as data only: unknown tags (only a warning for the
 * `yaml` package) and duplicated keys are refused, and the alias budget of the package
 * stops a block that expands into a huge object.
 */
export function parseSpecFrontmatter(text: string): SpecFrontmatterResult {
    const parts = splitFrontmatter(text);
    if (!parts) {
        return null;
    }

    const document = parseDocument(parts.block, {
        prettyErrors: false,
        uniqueKeys: true,
    });
    const problem = document.errors[0] ?? document.warnings[0];
    if (problem) {
        return {
            ok: false,
            error: {
                code: "yaml_invalid",
                message: cappedMessage(problem.message),
                line: lineOf(parts.block, problem.pos[0]),
            },
        };
    }

    let raw: unknown;
    try {
        raw = document.toJS();
    } catch (error) {
        return {
            ok: false,
            error: {
                code: "yaml_invalid",
                message: cappedMessage(
                    error instanceof Error ? error.message : ""
                ),
                line: null,
            },
        };
    }
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
        return failure("not_a_mapping");
    }

    const record = raw as Record<string, unknown>;
    const id = textOf(record.id);
    if (!id) {
        return failure("id_missing");
    }
    const status = textOf(record.status);
    if (!status) {
        return failure("status_missing");
    }
    return {
        ok: true,
        spec: {
            id,
            title: textOf(record.title),
            status,
            dependsOn: textListOf(record.depends_on),
            contendsOn: contendsOnOf(record.contends_on),
        },
    };
}

/** The text of the first `# ` heading after the frontmatter, the fallback for a spec title. */
export function firstHeading(text: string): string | null {
    const body = splitFrontmatter(text)?.body ?? text;
    return textOf(HEADING.exec(body)?.[1]);
}

/** The markdown after the frontmatter block, or the whole text when the file has none. */
export function specBody(text: string): string {
    return splitFrontmatter(text)?.body ?? text;
}
