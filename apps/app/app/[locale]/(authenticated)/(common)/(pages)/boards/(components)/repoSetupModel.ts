import type { PresetManifest, SetupPlanItem } from "@repo/kanban-contract";
import { readSetupFormDefaults } from "@repo/kanban-contract/board-config-yaml";
import type { RepoSetupDetectionDTO } from "@repo/sdk/src/types";
import type { RepoSetupFormValues } from "../(validations)/repoSetupFormSchema";

const BOARD_YML = ".kanban/board.yml";
const SETUP_SCRIPT = ".kanban/setup.sh";
const BOARD_MODE_RULE = ".claude/rules/board-mode.md";
const BACKLOG_INDEX = "specs/BACKLOG.md";

export type DetectionState = "found" | "partial" | "missing";

export type DetectionRowKey =
    | "boardYml"
    | "setupScript"
    | "boardModeRule"
    | "commands"
    | "agents"
    | "skills"
    | "docs"
    | "backlog";

export type DetectionRow = {
    key: DetectionRowKey;
    label: string;
    state: DetectionState;
    /** Which dictionary line explains the row. */
    note:
        | "default"
        | "commandsWithSection"
        | "commandsWithoutSection"
        | "count";
    found: number;
    total: number;
};

const destinations = (manifest: PresetManifest, prefix: string) =>
    manifest.files
        .filter((file) => file.mode !== "lock" && file.to.startsWith(prefix))
        .map((file) => file.to);

function stateOf(found: number, total: number): DetectionState {
    if (total > 0 && found === total) {
        return "found";
    }
    return found === 0 ? "missing" : "partial";
}

function folderRow(
    key: DetectionRowKey,
    label: string,
    paths: string[],
    existing: Set<string>
): DetectionRow {
    const found = paths.filter((path) => existing.has(path)).length;
    return {
        key,
        label,
        state: stateOf(found, paths.length),
        note: "default",
        found,
        total: paths.length,
    };
}

const single = (
    key: DetectionRowKey,
    path: string,
    existing: Set<string>
): DetectionRow => ({
    key,
    label: path,
    state: existing.has(path) ? "found" : "missing",
    note: "default",
    found: existing.has(path) ? 1 : 0,
    total: 1,
});

/** One row per thing the pipeline needs, read from what the preset would write and what the repository already holds. */
export function detectionRows(
    detection: RepoSetupDetectionDTO
): DetectionRow[] {
    const { manifest, lock, facts } = detection;
    const existing = new Set(facts.existing);

    const commands = folderRow(
        "commands",
        ".claude/commands",
        destinations(manifest, ".claude/commands/"),
        existing
    );
    const commandSections = Object.values(facts.commandSections);
    if (commands.state !== "missing") {
        const allMarked =
            commandSections.length > 0 &&
            commandSections.every((section) => section === "marked");
        commands.note = allMarked
            ? "commandsWithSection"
            : "commandsWithoutSection";
        if (!allMarked && commands.state === "found") {
            commands.state = "partial";
        }
    }

    const skillNames = new Set([
        ...manifest.skills.own.map((skill) => skill.name),
        ...Object.keys(lock.skills),
    ]);
    const skillsFound = [...skillNames].filter((name) =>
        facts.skills.includes(name)
    ).length;
    const agents = folderRow(
        "agents",
        ".claude/agents",
        destinations(manifest, ".claude/agents/"),
        existing
    );
    agents.note = "count";
    const docs = folderRow(
        "docs",
        "docs",
        destinations(manifest, "docs/"),
        existing
    );

    return [
        single("boardYml", BOARD_YML, existing),
        single("setupScript", SETUP_SCRIPT, existing),
        single("boardModeRule", BOARD_MODE_RULE, existing),
        commands,
        agents,
        {
            key: "skills",
            label: ".claude/skills",
            state: stateOf(skillsFound, skillNames.size),
            note: "count",
            found: skillsFound,
            total: skillNames.size,
        } satisfies DetectionRow,
        docs,
        single("backlog", BACKLOG_INDEX, existing),
    ];
}

/** Existing files the person can keep or replace: not the ones that only gain a section. */
export function choosablePaths(detection: RepoSetupDetectionDTO): string[] {
    const existing = new Set(detection.facts.existing);
    return detection.manifest.files
        .filter(
            (file) =>
                existing.has(file.to) &&
                (file.mode === "create" ||
                    (file.mode === "adapt" &&
                        !file.to.startsWith(".claude/commands/")))
        )
        .map((file) => file.to);
}

/** `null` when the preset's `board.yml` model cannot seed a form. */
export function initialFormValues(
    detection: RepoSetupDetectionDTO
): { values: RepoSetupFormValues; stageLabels: Map<string, string> } | null {
    const defaults = readSetupFormDefaults(detection.boardTemplate, {
        name: detection.repository.name,
        baseBranch: detection.repository.defaultBranch,
        install: detection.suggestedInstall,
        adapt: !detection.stackMatchesAgentBoard,
    });
    if (!defaults) {
        return null;
    }
    const { options } = defaults;
    return {
        values: {
            ...options,
            install: options.install ?? "",
            maxReworkLoops: String(options.maxReworkLoops),
            fileChoices: choosablePaths(detection).map((path) => ({
                path,
                choice: "keep",
            })),
        },
        stageLabels: new Map(
            defaults.stages.map((stage) => [
                stage.key,
                `${stage.column} · ${stage.command}`,
            ])
        ),
    };
}

export function planCounts(plan: SetupPlanItem[]) {
    let created = 0;
    let sections = 0;
    let kept = 0;
    for (const item of plan) {
        const status = item.status;
        if (status === "section") {
            sections += 1;
        } else if (status === "existing" || status === "divergent") {
            kept += 1;
        } else {
            created += 1;
        }
    }
    return { created, sections, kept };
}
