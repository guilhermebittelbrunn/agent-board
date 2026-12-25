import type { StageConfig, StageVerify } from "./boardConfig";

export const STAGE_FIELDS = [
    "column",
    "command",
    "agent",
    "model",
    "effort",
    "runners",
    "approval",
    "onRework",
    "onPrComment",
    "onConflict",
    "onChecksFailed",
    "pullRequest",
    "verify",
] as const;

export type StageField = (typeof STAGE_FIELDS)[number];

export type BoardStageRef = { key: string; column: string };

export type BoardStagesDiff = {
    added: BoardStageRef[];
    removed: BoardStageRef[];
    changed: (BoardStageRef & { fields: StageField[] })[];
    moved: boolean;
};

function sameValue(left: unknown, right: unknown): boolean {
    if (Array.isArray(left) && Array.isArray(right)) {
        return (
            left.length === right.length &&
            left.every((item, index) => item === right[index])
        );
    }
    if (isPullRequestSettings(left) && isPullRequestSettings(right)) {
        return (
            left.draft === right.draft &&
            left.mergeMethod === right.mergeMethod &&
            left.autoResolveConflicts === right.autoResolveConflicts &&
            (left.requireChecks ?? true) === (right.requireChecks ?? true)
        );
    }
    if (isVerifySettings(left) && isVerifySettings(right)) {
        return (
            left.command === right.command &&
            left.timeoutMinutes === right.timeoutMinutes
        );
    }
    return left === right;
}

const isVerifySettings = (value: unknown): value is StageVerify =>
    value !== null && typeof value === "object" && "timeoutMinutes" in value;

const isPullRequestSettings = (
    value: unknown
): value is {
    draft: boolean;
    mergeMethod?: string;
    autoResolveConflicts?: boolean;
    requireChecks?: boolean;
} => value !== null && typeof value === "object" && "draft" in value;

export function isEmptyStagesDiff(diff: BoardStagesDiff): boolean {
    return (
        diff.added.length === 0 &&
        diff.removed.length === 0 &&
        diff.changed.length === 0 &&
        !diff.moved
    );
}

/**
 * Stages are matched by `key`, the identity a card keeps across reloads; the column title
 * is just one more field that can change. `moved` only compares the stages present on
 * both sides, so adding or removing a stage does not count as a reorder.
 */
export function diffBoardStages(
    previousStages: readonly StageConfig[],
    nextStages: readonly StageConfig[]
): BoardStagesDiff {
    const beforeByKey = new Map(
        previousStages.map((stage) => [stage.key, stage])
    );
    const afterKeys = new Set(nextStages.map((stage) => stage.key));

    const added = nextStages
        .filter((stage) => !beforeByKey.has(stage.key))
        .map(({ key, column }) => ({ key, column }));
    const removed = previousStages
        .filter((stage) => !afterKeys.has(stage.key))
        .map(({ key, column }) => ({ key, column }));

    const changed: BoardStagesDiff["changed"] = [];
    for (const stage of nextStages) {
        const previous = beforeByKey.get(stage.key);
        if (!previous) {
            continue;
        }
        const fields = STAGE_FIELDS.filter(
            (field) => !sameValue(previous[field], stage[field])
        );
        if (fields.length > 0) {
            changed.push({ key: stage.key, column: stage.column, fields });
        }
    }

    const keptBefore = previousStages
        .map((stage) => stage.key)
        .filter((key) => afterKeys.has(key));
    const keptAfter = nextStages
        .map((stage) => stage.key)
        .filter((key) => beforeByKey.has(key));
    const moved = keptBefore.some((key, index) => keptAfter[index] !== key);

    return { added, removed, changed, moved };
}
