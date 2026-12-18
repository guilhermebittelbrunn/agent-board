import { describe, expect, it } from "vitest";
import { checkSkillRefs } from "@/(shared)/lib/repo-setup/skill-refs";

const base = {
    pipelineSkills: new Set(["caveman", "ponytail"]),
    availableSkills: new Set(["caveman"]),
};

describe("checkSkillRefs", () => {
    it("passes when every cited skill exists", () => {
        const problems = checkSkillRefs({
            ...base,
            files: [
                {
                    path: ".claude/rules/a.md",
                    text: "Use `caveman` and /simplify",
                },
            ],
        });
        expect(problems).toEqual([]);
    });

    it("reports a cited pipeline skill that is missing", () => {
        const problems = checkSkillRefs({
            ...base,
            files: [{ path: "CLAUDE.md", text: "Run `ponytail` first" }],
        });
        expect(problems).toEqual([
            "CLAUDE.md: cites the skill `ponytail`, which does not exist",
        ]);
    });

    it("reports an explicit Skill call and an unclosed stack block", () => {
        const problems = checkSkillRefs({
            ...base,
            files: [
                {
                    path: ".claude/commands/x.md",
                    text: "Skill(ghost)\n<!-- stack:begin web -->",
                },
            ],
        });
        expect(problems).toHaveLength(2);
        expect(problems[1]).toContain("block web has no stack:end");
    });
});
