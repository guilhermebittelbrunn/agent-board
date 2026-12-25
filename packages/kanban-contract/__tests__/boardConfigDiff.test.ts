/** biome-ignore-all lint/style/noMagicNumbers: limits are the fixtures of these cases. */
import { describe, expect, it } from "vitest";
import { type StageConfig, stageConfigSchema } from "../src/boardConfig";
import { diffBoardStages, isEmptyStagesDiff } from "../src/boardConfigDiff";

const stage = (key: string, extra: Partial<StageConfig> = {}): StageConfig =>
    stageConfigSchema.parse({
        key,
        column: key.toUpperCase(),
        command: `/${key}`,
        ...extra,
    });

const BEFORE = [stage("analyze"), stage("develop"), stage("review")];

describe("diffBoardStages", () => {
    it("reports nothing for the same stages", () => {
        const diff = diffBoardStages(
            BEFORE,
            BEFORE.map((s) => ({ ...s }))
        );

        expect(diff).toEqual({
            added: [],
            removed: [],
            changed: [],
            moved: false,
        });
        expect(isEmptyStagesDiff(diff)).toBe(true);
    });

    it("reports added and removed stages by key, without calling it a move", () => {
        const diff = diffBoardStages(BEFORE, [
            stage("analyze"),
            stage("review"),
            stage("deploy"),
        ]);

        expect(diff).toEqual({
            added: [{ key: "deploy", column: "DEPLOY" }],
            removed: [{ key: "develop", column: "DEVELOP" }],
            changed: [],
            moved: false,
        });
    });

    it("lists the fields that changed, arrays compared by value", () => {
        const diff = diffBoardStages(BEFORE, [
            stage("analyze"),
            stage("develop", { runners: ["local"] }),
            stage("review", {
                column: "Revisando",
                model: "opus",
                onRework: "develop",
            }),
        ]);

        expect(diff.changed).toEqual([
            { key: "develop", column: "DEVELOP", fields: ["runners"] },
            {
                key: "review",
                column: "Revisando",
                fields: ["column", "model", "onRework"],
            },
        ]);
        expect(diff.moved).toBe(false);
    });

    it("flags a reorder of the stages kept on both sides", () => {
        const diff = diffBoardStages(BEFORE, [
            stage("develop"),
            stage("analyze"),
            stage("review"),
        ]);

        expect(diff.moved).toBe(true);
        expect(isEmptyStagesDiff(diff)).toBe(false);
    });
});

describe("diffBoardStages with a pull request stage", () => {
    it("reports a changed draft setting", () => {
        const diff = diffBoardStages(
            [
                stage("pr", {
                    pullRequest: {
                        draft: true,
                        mergeMethod: "merge",
                        autoResolveConflicts: true,
                        requireChecks: true,
                    },
                }),
            ],
            [
                stage("pr", {
                    pullRequest: {
                        draft: false,
                        mergeMethod: "merge",
                        autoResolveConflicts: true,
                        requireChecks: true,
                    },
                }),
            ]
        );

        expect(diff.changed).toEqual([
            { key: "pr", column: "PR", fields: ["pullRequest"] },
        ]);
    });

    it("reports a changed automatic conflict resolution", () => {
        const diff = diffBoardStages(
            [
                stage("pr", {
                    pullRequest: {
                        draft: true,
                        mergeMethod: "merge",
                        autoResolveConflicts: true,
                        requireChecks: true,
                    },
                }),
            ],
            [
                stage("pr", {
                    pullRequest: {
                        draft: true,
                        mergeMethod: "merge",
                        autoResolveConflicts: false,
                        requireChecks: true,
                    },
                }),
            ]
        );

        expect(diff.changed).toEqual([
            { key: "pr", column: "PR", fields: ["pullRequest"] },
        ]);
    });

    it("reports a changed requireChecks", () => {
        const base = {
            draft: true,
            mergeMethod: "merge" as const,
            autoResolveConflicts: true,
        };
        const diff = diffBoardStages(
            [stage("pr", { pullRequest: { ...base, requireChecks: true } })],
            [stage("pr", { pullRequest: { ...base, requireChecks: false } })]
        );
        expect(diff.changed).toEqual([
            { key: "pr", column: "PR", fields: ["pullRequest"] },
        ]);
    });

    it("treats a missing requireChecks as true", () => {
        const stored = {
            draft: true,
            mergeMethod: "merge",
            autoResolveConflicts: true,
        };
        const diff = diffBoardStages(
            [stage("pr", { pullRequest: stored as never })],
            [
                stage("pr", {
                    pullRequest: { ...stored, requireChecks: true } as never,
                }),
            ]
        );
        expect(isEmptyStagesDiff(diff)).toBe(true);
    });

    it("reports nothing for the same draft setting", () => {
        const diff = diffBoardStages(
            [
                stage("pr", {
                    pullRequest: {
                        draft: true,
                        mergeMethod: "merge",
                        autoResolveConflicts: true,
                        requireChecks: true,
                    },
                }),
            ],
            [
                stage("pr", {
                    pullRequest: {
                        draft: true,
                        mergeMethod: "merge",
                        autoResolveConflicts: true,
                        requireChecks: true,
                    },
                }),
            ]
        );

        expect(isEmptyStagesDiff(diff)).toBe(true);
    });
});

describe("diffBoardStages with onConflict", () => {
    it("reports a changed conflict command", () => {
        const diff = diffBoardStages(
            [stage("pr")],
            [stage("pr", { onConflict: "/resolve-conflicts" })]
        );

        expect(diff.changed).toEqual([
            { key: "pr", column: "PR", fields: ["onConflict"] },
        ]);
    });
});

describe("diffBoardStages with onChecksFailed", () => {
    it("reports a changed checks command", () => {
        const diff = diffBoardStages(
            [stage("pr")],
            [stage("pr", { onChecksFailed: "/fix-checks" })]
        );

        expect(diff.changed).toEqual([
            { key: "pr", column: "PR", fields: ["onChecksFailed"] },
        ]);
    });
});

describe("diffBoardStages with a verification", () => {
    const withVerify = (command: string, timeoutMinutes = 10) => [
        stage("develop", { verify: { command, timeoutMinutes } }),
    ];

    it("reports a changed command or time limit, not an equal object", () => {
        const before = withVerify("pnpm test");

        expect(
            isEmptyStagesDiff(diffBoardStages(before, withVerify("pnpm test")))
        ).toBe(true);
        for (const after of [
            withVerify("pnpm check"),
            withVerify("pnpm test", 20),
            [stage("develop")],
        ]) {
            expect(diffBoardStages(before, after).changed[0]?.fields).toEqual([
                "verify",
            ]);
        }
    });
});
