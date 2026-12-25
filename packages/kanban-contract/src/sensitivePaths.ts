import type { BranchChangedFile } from "./branchChanges";

/** What the Claude Code CLI loads by itself and that decides what a session may run. */
export const AGENT_CONFIG_PATHS = [
    ".claude/settings.json",
    ".claude/settings.local.json",
    ".claude/hooks/",
    ".mcp.json",
] as const;

export const SENSITIVE_PATHS = [
    ...AGENT_CONFIG_PATHS,
    ".kanban/",
    ".github/workflows/",
] as const;

/** macOS opens `.Claude` and `.claude/ſettings.json` as the plain names, so both sides are folded first. */
const foldPath = (path: string) => path.normalize("NFKC").toLowerCase();

/** A changed file named like a parent folder (`.claude`) is a link or submodule in its place, so it counts. */
export function matchesPath(entries: readonly string[], path: string): boolean {
    const folded = foldPath(path);
    return entries.some(
        (entry) =>
            entry === folded ||
            entry.startsWith(`${folded}/`) ||
            (entry.endsWith("/") && folded.startsWith(entry))
    );
}

export function isSensitiveChange(
    file: Pick<BranchChangedFile, "path" | "previousPath">
): boolean {
    return [file.path, file.previousPath].some(
        (path) => path !== null && matchesPath(SENSITIVE_PATHS, path)
    );
}
