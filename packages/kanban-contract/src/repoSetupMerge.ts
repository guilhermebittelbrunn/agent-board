export const BOARD_MODE_START = "<!-- board-mode:start -->";
export const BOARD_MODE_END = "<!-- board-mode:end -->";
const UNMARKED_SECTION = /^## Modo board/m;

export type BoardModeSection =
    | "marked"
    | "unterminated"
    | "unmarked"
    | "absent";

/** `marked` has both markers; `unterminated` lost the end marker; `unmarked` is a hand-written section. */
export function locateBoardModeSection(command: string): BoardModeSection {
    const start = command.indexOf(BOARD_MODE_START);
    if (start === -1) {
        return UNMARKED_SECTION.test(command) ? "unmarked" : "absent";
    }
    return command.indexOf(BOARD_MODE_END, start) === -1
        ? "unterminated"
        : "marked";
}

/** The marker-to-marker block of a preset command, or `null` when it has none. */
export function extractBoardModeSection(command: string): string | null {
    const start = command.indexOf(BOARD_MODE_START);
    const end = command.indexOf(BOARD_MODE_END, start);
    if (start === -1 || end === -1) {
        return null;
    }
    return command.slice(start, end + BOARD_MODE_END.length);
}

/** Puts the section before the first `## ` heading, or at the end of a file without one. */
export function insertBoardModeSection(
    command: string,
    section: string
): string {
    const lines = command.split("\n");
    const firstHeading = lines.findIndex((line) => line.startsWith("## "));
    if (firstHeading === -1) {
        return `${command.trimEnd()}\n\n${section}\n`;
    }
    return [
        ...lines.slice(0, firstHeading),
        section,
        "",
        ...lines.slice(firstHeading),
    ].join("\n");
}

/** Appends the preset section once: a file that already carries the title is left alone. */
export function appendTitledSection(
    existing: string,
    section: string,
    title: string
): string {
    if (existing.includes(title)) {
        return existing;
    }
    return `${existing.trimEnd()}\n\n${section.trim()}\n`;
}

type HookEntry = { matcher?: string; hooks?: { command?: string }[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const unique = (items: unknown[]): unknown[] => [...new Set(items)];

const commandsOf = (entries: HookEntry[]): string[] =>
    entries.flatMap((entry) =>
        (entry.hooks ?? []).flatMap((hook) => hook.command ?? [])
    );

const asList = (value: unknown): unknown[] =>
    Array.isArray(value) ? value : [];

const asRecord = (value: unknown): Record<string, unknown> =>
    isRecord(value) ? value : {};

function mergePermissions(
    existing: Record<string, unknown>,
    preset: Record<string, unknown>
): Record<string, unknown> {
    const merged = { ...existing };
    for (const key of ["allow", "additionalDirectories"]) {
        const union = unique([
            ...asList(existing[key]),
            ...asList(preset[key]),
        ]);
        if (union.length > 0) {
            merged[key] = union;
        }
    }
    return merged;
}

function mergePreToolUse(
    existing: Record<string, unknown>,
    preset: Record<string, unknown>
): Record<string, unknown> {
    const current = asList(existing.PreToolUse) as HookEntry[];
    const known = new Set(commandsOf(current));
    const added = (asList(preset.PreToolUse) as HookEntry[]).filter(
        (entry) => !commandsOf([entry]).some((command) => known.has(command))
    );
    return added.length > 0
        ? { ...existing, PreToolUse: [...current, ...added] }
        : existing;
}

/**
 * Unions the allow list and the extra directories and adds the preset's PreToolUse hooks that
 * no existing hook already runs. Unreadable JSON on either side keeps the repository's file.
 */
export function mergeClaudeSettings(
    existingText: string,
    presetText: string
): { text: string; divergent: boolean } {
    let existing: unknown;
    let preset: unknown;
    try {
        existing = JSON.parse(existingText);
        preset = JSON.parse(presetText);
    } catch {
        return { text: existingText, divergent: true };
    }
    if (!(isRecord(existing) && isRecord(preset))) {
        return { text: existingText, divergent: true };
    }

    const merged = {
        ...existing,
        permissions: mergePermissions(
            asRecord(existing.permissions),
            asRecord(preset.permissions)
        ),
        hooks: mergePreToolUse(
            asRecord(existing.hooks),
            asRecord(preset.hooks)
        ),
    };
    if (Object.keys(merged.hooks).length === 0) {
        merged.hooks = undefined as never;
    }
    return { text: `${JSON.stringify(merged, null, 2)}\n`, divergent: false };
}
