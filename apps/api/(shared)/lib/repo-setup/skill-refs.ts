const MAX_PROBLEMS = 20;

const CLAUDE_CODE_SKILLS = [
    "code-review",
    "security-review",
    "verify",
    "simplify",
    "init",
    "loop",
    "schedule",
];

const EXPLICIT = [
    /Skill\(([a-z0-9-]+)/g,
    /[Ss]kills?\s+`([a-z0-9-]+)`/g,
    /`([a-z0-9-]+)`\s*\(?(?:skill|Skill)/g,
    /\.claude\/skills\/([a-z0-9-]+)/g,
];
const BACKTICK = /`\/?([a-z0-9-]+)`/g;
const STACK_BEGIN = /<!--\s*stack:begin\s+([a-z0-9-]+)\s*-->/g;
const STACK_END = /<!--\s*stack:end\s+([a-z0-9-]+)\s*-->/g;

export type SkillRefsInput = {
    /** Skills the pipeline names: the preset's own skills plus the locked ones. */
    pipelineSkills: ReadonlySet<string>;
    /** Skills present in the repository or locked by the preset. */
    availableSkills: ReadonlySet<string>;
    files: { path: string; text: string }[];
};

function citedSkills(text: string, pipelineSkills: ReadonlySet<string>) {
    const cited = new Set<string>();
    for (const pattern of EXPLICIT) {
        for (const match of text.matchAll(pattern)) {
            cited.add(match[1]);
        }
    }
    for (const match of text.matchAll(BACKTICK)) {
        if (pipelineSkills.has(match[1])) {
            cited.add(match[1]);
        }
    }
    cited.delete("name");
    return cited;
}

function markerProblems(text: string): string[] {
    const problems: string[] = [];
    const stack: string[] = [];
    for (const [index, line] of text.split("\n").entries()) {
        const number = index + 1;
        for (const [, block] of line.matchAll(STACK_BEGIN)) {
            if (stack.length > 0) {
                problems.push(
                    `line ${number}: block ${block} opens inside ${stack.at(-1)}`
                );
            }
            stack.push(block);
        }
        for (const [, block] of line.matchAll(STACK_END)) {
            if (stack.at(-1) === block) {
                stack.pop();
            } else {
                problems.push(
                    `line ${number}: stack:end ${block} without its stack:begin`
                );
            }
        }
    }
    return [
        ...problems,
        ...stack.map((block) => `block ${block} has no stack:end`),
    ];
}

/** Port of the preset's `check-skill-refs.py`: every skill the pipeline cites must exist and stack blocks must close. */
export function checkSkillRefs(input: SkillRefsInput): string[] {
    const available = new Set([
        ...input.availableSkills,
        ...CLAUDE_CODE_SKILLS,
    ]);
    const problems: string[] = [];
    for (const file of input.files) {
        for (const name of [
            ...citedSkills(file.text, input.pipelineSkills),
        ].sort()) {
            if (!available.has(name)) {
                problems.push(
                    `${file.path}: cites the skill \`${name}\`, which does not exist`
                );
            }
        }
        problems.push(
            ...markerProblems(file.text).map(
                (problem) => `${file.path}: ${problem}`
            )
        );
    }
    return problems.slice(0, MAX_PROBLEMS);
}
