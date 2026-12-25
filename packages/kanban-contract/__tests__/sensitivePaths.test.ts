import { describe, expect, it } from "vitest";
import { isSensitiveChange, SENSITIVE_PATHS } from "../src/sensitivePaths";

const change = (path: string, previousPath: string | null = null) => ({
    path,
    previousPath,
});

describe("isSensitiveChange", () => {
    it.each([
        ...SENSITIVE_PATHS.map((entry) =>
            entry.endsWith("/") ? `${entry}file.yml` : entry
        ),
        ".claude",
        ".kanban",
        ".github",
        ".Claude/settings.json",
        ".claude/\u017fettings.json",
        ".claude/hoo\u212As/x.sh",
    ])("flags %s", (path) => {
        expect(isSensitiveChange(change(path))).toBe(true);
    });

    it.each([
        ".claude/commands/x.md",
        "CLAUDE.md",
        ".github/dependabot.yml",
        "src/.mcp.json",
    ])("leaves %s alone", (path) => {
        expect(isSensitiveChange(change(path))).toBe(false);
    });

    it("counts a rename by the path it came from", () => {
        expect(
            isSensitiveChange(
                change("scripts/check.sh", ".claude/hooks/check.sh")
            )
        ).toBe(true);
    });
});
