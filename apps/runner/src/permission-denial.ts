import path from "node:path";
import { redactHome } from "./report.ts";
import {
    maskSecrets,
    RUN_SESSION_DENIAL_RULE_MAX,
    RUN_SESSION_DENIAL_RULES_MAX,
} from "./secret-mask.ts";

type Json = Record<string, unknown>;

export type DenyRules = { runner: string[]; repository: string[] };
export type DenialContext = { worktreeDir: string; home: string };
export type DenialBlock = "runner" | "repository";

const READ_TOOLS = new Set(["Read", "Grep", "Glob"]);
const EDIT_TOOLS = new Set(["Edit", "Write", "NotebookEdit", "MultiEdit"]);
const SHELL_OPERATORS = ["&&", "||", ";", "|"];
const UNSUPPORTED_SHELL = /\$\(|`|<<|\n|\r/;
const RULE_FORM = /^([^(]+)\((.*)\)$/s;
const DOMAIN_PREFIX = "domain:";
// `*` is a wildcard inside a rule, and a backslash escape is something `splitShell` does not
// follow, so the part it yields may not be the subcommand Claude Code compares with the rule.
const INEXACT_RULE_PART = /[*\\]/;

const text = (value: unknown): string =>
    typeof value === "string" ? value : "";

/** What the call targeted, uncut: the Bash command, the file path, the URL. */
export function deniedTarget(name: string, input: Json): string {
    if (name === "Bash") {
        return text(input.command);
    }
    if (name === "WebFetch") {
        return text(input.url);
    }
    if (READ_TOOLS.has(name)) {
        return text(input.file_path) || text(input.path);
    }
    if (EDIT_TOOLS.has(name)) {
        return text(input.file_path) || text(input.notebook_path);
    }
    return "";
}

function nextQuote(open: string | null, char: string): string | null {
    if (open === null) {
        return char;
    }
    return open === char ? null : open;
}

const STOP_CHARS = new Set(["(", ")"]);

/** The operator that starts at `index`, or `null`; a lone `&` is background, which no rule describes. */
function operatorAt(command: string, index: number): string | null | undefined {
    const operator = SHELL_OPERATORS.find((candidate) =>
        command.startsWith(candidate, index)
    );
    if (operator !== undefined) {
        return operator;
    }
    const char = command[index];
    return STOP_CHARS.has(char) || char === "&" ? null : undefined;
}

/**
 * Splits a command at `&&`, `||`, `;` and `|`, outside quotes. Answers `null` for syntax a
 * rule per part would misrepresent: substitution, heredoc, line breaks, background, subshells,
 * open quotes or an empty part.
 */
export function splitShell(command: string): string[] | null {
    if (UNSUPPORTED_SHELL.test(command)) {
        return null;
    }
    const parts: string[] = [];
    let current = "";
    let quote: string | null = null;
    for (let index = 0; index < command.length; index++) {
        const char = command[index];
        if (quote !== null || char === '"' || char === "'") {
            quote = nextQuote(quote, char);
            current += char;
            continue;
        }
        const operator = operatorAt(command, index);
        if (operator === null) {
            return null;
        }
        if (operator === undefined) {
            current += char;
            continue;
        }
        parts.push(current.trim());
        current = "";
        index += operator.length - 1;
    }
    parts.push(current.trim());
    return quote !== null || parts.includes("") ? null : parts;
}

function absolutePath(target: string, ctx: DenialContext): string {
    return path.resolve(ctx.worktreeDir, target);
}

const within = (dir: string, target: string): boolean =>
    target === dir || target.startsWith(`${dir}${path.sep}`);

function pathRule(target: string, ctx: DenialContext): string {
    const absolute = absolutePath(target, ctx);
    if (within(ctx.worktreeDir, absolute)) {
        return `./${path.relative(ctx.worktreeDir, absolute)}`;
    }
    if (ctx.home !== "" && within(ctx.home, absolute)) {
        return `~/${path.relative(ctx.home, absolute)}`;
    }
    return `/${absolute}`;
}

function bashRules(command: string): string[] {
    const parts = splitShell(command);
    const blocked =
        parts === null ||
        parts.length > RUN_SESSION_DENIAL_RULES_MAX ||
        parts.some((part) => INEXACT_RULE_PART.test(part));
    return blocked ? [] : parts.map((part) => `Bash(${part})`);
}

function rawRules(name: string, input: Json, ctx: DenialContext): string[] {
    const target = deniedTarget(name, input);
    if (name === "Bash") {
        return bashRules(target);
    }
    if (READ_TOOLS.has(name) || EDIT_TOOLS.has(name)) {
        if (target === "" || target.includes("*")) {
            return [];
        }
        return [
            `${READ_TOOLS.has(name) ? "Read" : "Edit"}(${pathRule(target, ctx)})`,
        ];
    }
    if (name === "WebFetch") {
        try {
            return [`WebFetch(${DOMAIN_PREFIX}${new URL(target).hostname})`];
        } catch {
            return [];
        }
    }
    return [name];
}

/** The exact `allow` rules for the call, or `[]` when a rule would be wrong or wider than the call. */
export function suggestAllowRules(
    name: string,
    input: Json,
    ctx: DenialContext
): string[] {
    const rules = [...new Set(rawRules(name, input, ctx))];
    const safe = rules.every(
        (rule) =>
            maskSecrets(redactHome(rule, ctx.home)) === rule &&
            rule.length <= RUN_SESSION_DENIAL_RULE_MAX
    );
    return safe ? rules : [];
}

function ruleRegex(pattern: string): RegExp {
    const source = pattern
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*/g, "\u0000")
        .replace(/\*/g, "[^/]*")
        .replaceAll("\u0000", ".*");
    return new RegExp(`^${source}$`);
}

function ruleDir(argument: string, ctx: DenialContext): string {
    if (argument.startsWith("//")) {
        return argument.slice(1);
    }
    if (argument.startsWith("~/")) {
        return path.join(ctx.home, argument.slice(2));
    }
    return path.join(ctx.worktreeDir, argument);
}

function matchesPath(argument: string, target: string, ctx: DenialContext) {
    if (target === "") {
        return false;
    }
    const pattern = ruleDir(argument, ctx);
    const absolute = absolutePath(target, ctx);
    if (pattern.endsWith("/**")) {
        const dir = pattern.slice(0, -"/**".length);
        if (!dir.includes("*")) {
            return within(dir, absolute);
        }
    }
    return ruleRegex(pattern).test(absolute);
}

function prefixOf(argument: string): string | null {
    for (const suffix of [":*", " *"]) {
        if (argument.endsWith(suffix)) {
            return argument.slice(0, -suffix.length);
        }
    }
    return null;
}

function matchesBash(argument: string, command: string): boolean {
    const parts = splitShell(command) ?? [command.trim()];
    const prefix = prefixOf(argument);
    return parts.some((part) =>
        prefix === null
            ? part === argument
            : part === prefix || part.startsWith(`${prefix} `)
    );
}

function matchesRule(
    rule: string,
    name: string,
    input: Json,
    ctx: DenialContext
): boolean {
    const form = RULE_FORM.exec(rule);
    if (form === null) {
        return name === rule || name.startsWith(`${rule}__`);
    }
    const [, tool, argument] = form;
    const target = deniedTarget(name, input);
    if (tool === "Bash") {
        return name === "Bash" && matchesBash(argument, target);
    }
    if (tool === "Read") {
        return READ_TOOLS.has(name) && matchesPath(argument, target, ctx);
    }
    if (tool === "Edit") {
        return EDIT_TOOLS.has(name) && matchesPath(argument, target, ctx);
    }
    if (tool === "WebFetch" && argument.startsWith(DOMAIN_PREFIX)) {
        const wanted = argument.slice(DOMAIN_PREFIX.length);
        try {
            const host = new URL(target).hostname;
            return wanted.startsWith("*.")
                ? host.endsWith(wanted.slice(1))
                : host === wanted;
        } catch {
            return false;
        }
    }
    return false;
}

/** Which deny list refused the call, when one of its rules matches it. */
export function blockedBy(
    name: string,
    input: Json,
    rules: DenyRules,
    ctx: DenialContext
): DenialBlock | null {
    const hit = (list: string[]) =>
        list.some((rule) => matchesRule(rule, name, input, ctx));
    if (hit(rules.runner)) {
        return "runner";
    }
    return hit(rules.repository) ? "repository" : null;
}
