/** biome-ignore-all lint/style/noMagicNumbers: day counts are the fixtures of the retention cases. */
import { describe, expect, it } from "vitest";
import {
    DEFAULT_CHECK_FIX_RUNS_PER_PR,
    DEFAULT_IMAGE_RETENTION_DAYS,
    DEFAULT_PR_COMMENT_RUNS_PER_HOUR,
    DEFAULT_STAGE_TIMEOUT_MINUTES,
    imageRetentionDays,
    MAX_CHECK_FIX_RUNS_PER_PR,
    MAX_IMAGE_RETENTION_DAYS,
    MAX_PR_COMMENT_RUNS_PER_HOUR,
    MAX_SANDBOX_DOMAINS,
    MAX_STAGE_TIMEOUT_MINUTES,
    MIN_STAGE_TIMEOUT_MINUTES,
    parseBoardConfig,
    pullRequestRequiresChecks,
    resolveBranchName,
    SANDBOX_BASE_DOMAINS,
    sandboxAllowedDomains,
} from "../src/boardConfig";
import { toBoardConfigIssues } from "../src/boardConfigIssues";

const MAX_STAGE_RETRIES = 3;

const minimalConfig = {
    version: 1,
    name: "next-boilerplate",
    stages: [
        { key: "analyze", column: "Análise", command: "/analyze" },
        { key: "develop", column: "Executando", command: "/develop" },
        {
            key: "review",
            column: "Revisando",
            command: "/review",
            onRework: "develop",
        },
    ],
};

describe("parseBoardConfig", () => {
    it("reads backlog.deliveredStatus from the config", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            backlog: { deliveredStatus: "shipped" },
        });
        expect(result.data?.backlog.deliveredStatus).toBe("shipped");
    });

    it("fills the defaults of a minimal config", () => {
        const result = parseBoardConfig(minimalConfig);

        expect(result.success).toBe(true);
        expect(result.data?.baseBranch).toBe("main");
        expect(result.data?.branchPattern).toBe("feat/{slug}");
        expect(result.data?.backlog.index).toBe("specs/BACKLOG.md");
        expect(result.data?.backlog.approvableStatus).toBe("proposed");
        expect(result.data?.backlog.doneStatus).toBe("done");
        expect(result.data?.backlog.deliveredStatus).toBe("done");
        expect(result.data?.limits.maxReworkLoops).toBe(2);
        expect(result.data?.limits.stageTimeoutMinutes).toBe(
            DEFAULT_STAGE_TIMEOUT_MINUTES
        );
        expect(result.data?.stages[0]?.model).toBe("sonnet");
    });

    it("accepts a stage timeout from the minimum to the maximum minutes, whole", () => {
        const timeout = (stageTimeoutMinutes: number) =>
            parseBoardConfig({
                ...minimalConfig,
                limits: { stageTimeoutMinutes },
            }).success;

        expect(timeout(MIN_STAGE_TIMEOUT_MINUTES)).toBe(true);
        expect(timeout(MAX_STAGE_TIMEOUT_MINUTES)).toBe(true);
        expect(timeout(MIN_STAGE_TIMEOUT_MINUTES - 1)).toBe(false);
        expect(timeout(MAX_STAGE_TIMEOUT_MINUTES + 1)).toBe(false);
        const halfMinute = 0.5;
        expect(timeout(DEFAULT_STAGE_TIMEOUT_MINUTES + halfMinute)).toBe(false);
    });

    it("rejects duplicated stage keys", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            stages: [...minimalConfig.stages, minimalConfig.stages[0]],
        });

        expect(result.success).toBe(false);
    });

    it("rejects onRework pointing to a later stage", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            stages: [
                {
                    key: "analyze",
                    column: "Análise",
                    command: "/analyze",
                    onRework: "develop",
                },
                { key: "develop", column: "Executando", command: "/develop" },
            ],
        });

        expect(result.success).toBe(false);
    });

    it("rejects a base branch that is not protected", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            baseBranch: "develop",
        });

        expect(result.success).toBe(false);
    });

    it("fills the spec authoring defaults when the block is absent", () => {
        const result = parseBoardConfig(minimalConfig);

        expect(result.data?.specAuthoring).toEqual({
            command: "/spec",
            agent: "estrategista-produto",
            model: "opus",
            effort: "high",
            runners: ["local", "cloud"],
            path: "specs/features/{slug}.md",
        });
    });

    it("rejects a spec authoring path without the slug placeholder", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            specAuthoring: { path: "specs/features/draft.md" },
        });

        expect(result.success).toBe(false);
    });

    it("reserves the spec stage key", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            stages: [
                ...minimalConfig.stages,
                { key: "spec", column: "Spec", command: "/spec" },
            ],
        });

        expect(result.success).toBe(false);
        if (result.success) {
            return;
        }
        expect(
            toBoardConfigIssues(result.error, minimalConfig).map(
                (issue) => issue.rule
            )
        ).toContain("stage_key_reserved");
    });

    it("rejects commands that are not slash commands", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            stages: [{ key: "analyze", column: "Análise", command: "analyze" }],
        });

        expect(result.success).toBe(false);
    });
});

describe("resolveBranchName", () => {
    const config = parseBoardConfig(minimalConfig);
    if (!config.success) {
        throw new Error("fixture must be valid");
    }

    it("applies the branch pattern to the card slug", () => {
        expect(resolveBranchName(config.data, "audit-log")).toBe(
            "feat/audit-log"
        );
    });

    it("refuses slugs that are not kebab-case", () => {
        expect(() => resolveBranchName(config.data, "Audit Log")).toThrow();
    });

    it("refuses a pattern that resolves to a protected branch", () => {
        const unsafe = { ...config.data, branchPattern: "{slug}" };

        expect(() => resolveBranchName(unsafe, "main")).toThrow();
    });
});

describe("pull request stage", () => {
    const withPr = (stages: Record<string, unknown>[]) => ({
        ...minimalConfig,
        stages: [...minimalConfig.stages, ...stages],
    });
    const issueRules = (input: unknown) => {
        const result = parseBoardConfig(input);
        return result.success
            ? []
            : toBoardConfigIssues(result.error, input).map(
                  (issue) => issue.rule
              );
    };

    it("opens drafts by default and caps the comment runs at 3 per hour", () => {
        const result = parseBoardConfig(
            withPr([
                {
                    key: "pr",
                    column: "Aguardando PR",
                    command: "/observe",
                    pullRequest: {},
                },
            ])
        );

        expect(result.success).toBe(true);
        expect(result.data?.stages.at(-1)?.pullRequest).toEqual({
            draft: true,
            mergeMethod: "merge",
            autoResolveConflicts: true,
            requireChecks: true,
        });
        expect(result.data?.stages[0]?.pullRequest).toBeUndefined();
        expect(result.data?.limits.maxPrCommentRunsPerHour).toBe(
            DEFAULT_PR_COMMENT_RUNS_PER_HOUR
        );
    });

    it("defaults to two automatic retries and accepts 0 to 3", () => {
        const at = (value: number) =>
            parseBoardConfig({
                ...minimalConfig,
                limits: { maxStageRetries: value },
            }).success;

        expect(
            parseBoardConfig(minimalConfig).data?.limits.maxStageRetries
        ).toBe(2);
        expect(at(0)).toBe(true);
        expect(at(MAX_STAGE_RETRIES)).toBe(true);
        expect(at(MAX_STAGE_RETRIES + 1)).toBe(false);
        expect(at(-1)).toBe(false);
    });

    it("accepts 0 comment runs per hour and refuses more than 20", () => {
        const at = (value: number) =>
            parseBoardConfig({
                ...minimalConfig,
                limits: { maxPrCommentRunsPerHour: value },
            }).success;

        expect(at(0)).toBe(true);
        expect(at(MAX_PR_COMMENT_RUNS_PER_HOUR)).toBe(true);
        expect(at(MAX_PR_COMMENT_RUNS_PER_HOUR + 1)).toBe(false);
    });

    it("defaults to two checks fixes per pull request, accepts 0 to 5 and refuses 6", () => {
        const at = (value: number) =>
            parseBoardConfig({
                ...minimalConfig,
                limits: { maxCheckFixRunsPerPr: value },
            }).success;

        expect(
            parseBoardConfig(minimalConfig).data?.limits.maxCheckFixRunsPerPr
        ).toBe(DEFAULT_CHECK_FIX_RUNS_PER_PR);
        expect(at(0)).toBe(true);
        expect(at(MAX_CHECK_FIX_RUNS_PER_PR)).toBe(true);
        expect(at(MAX_CHECK_FIX_RUNS_PER_PR + 1)).toBe(false);
    });

    it("refuses a second pull request stage", () => {
        expect(
            issueRules(
                withPr([
                    {
                        key: "pr",
                        column: "PR",
                        command: "/observe",
                        pullRequest: {},
                    },
                    {
                        key: "pr-two",
                        column: "PR 2",
                        command: "/observe",
                        pullRequest: { draft: false },
                    },
                ])
            )
        ).toEqual([
            "pull_request_stage_not_last",
            "pull_request_stage_duplicated",
        ]);
    });

    it("refuses a pull request stage that is not the last one", () => {
        expect(
            issueRules(
                withPr([
                    {
                        key: "pr",
                        column: "PR",
                        command: "/observe",
                        pullRequest: {},
                    },
                    { key: "after", column: "Depois", command: "/after" },
                ])
            )
        ).toEqual(["pull_request_stage_not_last"]);
    });
});

describe("pull request stage settings", () => {
    const parse = (stage: Record<string, unknown>) =>
        parseBoardConfig({
            ...minimalConfig,
            stages: [
                ...minimalConfig.stages,
                { key: "pr", column: "PR", command: "/observe", ...stage },
            ],
        });

    it("defaults the merge method to merge", () => {
        const result = parse({ pullRequest: {} });
        expect(result.success && result.data.stages[3]?.pullRequest).toEqual({
            draft: true,
            mergeMethod: "merge",
            autoResolveConflicts: true,
            requireChecks: true,
        });
    });

    it("accepts requireChecks false and refuses a non boolean", () => {
        const accepted = parse({ pullRequest: { requireChecks: false } });
        expect(
            accepted.success &&
                accepted.data.stages[3]?.pullRequest?.requireChecks
        ).toBe(false);
        expect(parse({ pullRequest: { requireChecks: "no" } }).success).toBe(
            false
        );
    });

    it("reads requireChecks as true without a pull request stage or without the field", () => {
        const withStage = (pullRequest: Record<string, unknown>) => ({
            stages: [
                {
                    key: "pr",
                    column: "PR",
                    command: "/observe",
                    pullRequest,
                },
            ],
        });
        expect(
            pullRequestRequiresChecks({
                stages: minimalConfig.stages as never,
            })
        ).toBe(true);
        expect(pullRequestRequiresChecks(withStage({}) as never)).toBe(true);
        expect(
            pullRequestRequiresChecks(
                withStage({ requireChecks: false }) as never
            )
        ).toBe(false);
    });

    it("accepts squash and refuses an unknown method", () => {
        expect(parse({ pullRequest: { mergeMethod: "squash" } }).success).toBe(
            true
        );
        expect(
            parse({ pullRequest: { mergeMethod: "fast-forward" } }).success
        ).toBe(false);
    });

    it("accepts onConflict only as a slash command", () => {
        expect(parse({ onConflict: "/resolve-conflicts" }).success).toBe(true);
        expect(parse({ onConflict: "resolve" }).success).toBe(false);
    });

    it("accepts onChecksFailed only as a slash command", () => {
        expect(parse({ onChecksFailed: "/fix-checks" }).success).toBe(true);
        expect(parse({ onChecksFailed: "fix-checks" }).success).toBe(false);
    });
});

describe("secretScan", () => {
    const withSecretScan = (secretScan: unknown) =>
        parseBoardConfig({ ...minimalConfig, secretScan });

    it("is on when the block is absent", () => {
        expect(parseBoardConfig(minimalConfig).data?.secretScan).toEqual({
            enabled: true,
        });
    });

    it("accepts turning it off", () => {
        expect(withSecretScan({ enabled: false }).data?.secretScan).toEqual({
            enabled: false,
        });
    });

    it("refuses a switch that is not a boolean", () => {
        expect(withSecretScan({ enabled: "no" }).success).toBe(false);
    });
});

describe("retention", () => {
    const withRetention = (retention: unknown) =>
        parseBoardConfig({ ...minimalConfig, retention });

    it("keeps pictures for 90 days when the block is absent", () => {
        expect(parseBoardConfig(minimalConfig).data?.retention).toEqual({
            imageDays: DEFAULT_IMAGE_RETENTION_DAYS,
        });
        expect(DEFAULT_IMAGE_RETENTION_DAYS).toBe(90);
    });

    it("accepts 0 to turn it off and the upper limit", () => {
        expect(withRetention({ imageDays: 0 }).data?.retention.imageDays).toBe(
            0
        );
        expect(
            withRetention({ imageDays: MAX_IMAGE_RETENTION_DAYS }).success
        ).toBe(true);
    });

    it.each([
        ["negative", -1],
        ["fractional", 1.5],
        ["above the limit", MAX_IMAGE_RETENTION_DAYS + 1],
        ["not a number", "90"],
    ])("refuses a %s value", (_label, imageDays) => {
        expect(withRetention({ imageDays }).success).toBe(false);
    });

    it("falls back to the default for a stored config without the block", () => {
        expect(imageRetentionDays({ retention: { imageDays: 30 } })).toBe(30);
        expect(
            imageRetentionDays({} as Parameters<typeof imageRetentionDays>[0])
        ).toBe(DEFAULT_IMAGE_RETENTION_DAYS);
    });
});

describe("sandbox", () => {
    const withSandbox = (sandbox: unknown) =>
        parseBoardConfig({ ...minimalConfig, sandbox });

    it("is off with no extra domains when the block is absent", () => {
        expect(parseBoardConfig(minimalConfig).data?.sandbox).toEqual({
            enabled: false,
            allowedDomains: [],
        });
    });

    it("accepts a plain host, a wildcard and a host with port", () => {
        const result = withSandbox({
            enabled: true,
            allowedDomains: ["pypi.org", "*.npmjs.org", "localhost:8080"],
        });
        expect(result.success).toBe(true);
        expect(result.data?.sandbox.enabled).toBe(true);
    });

    it("refuses a domain with scheme, path or space as bad_format", () => {
        for (const domain of [
            "https://pypi.org",
            "pypi.org/simple",
            "py pi.org",
        ]) {
            const input = {
                ...minimalConfig,
                sandbox: { enabled: true, allowedDomains: [domain] },
            };
            const result = parseBoardConfig(input);
            expect(result.success).toBe(false);
            expect(
                result.error && toBoardConfigIssues(result.error, input)
            ).toEqual([
                {
                    path: "sandbox.allowedDomains[0]",
                    rule: "bad_format",
                    params: {},
                },
            ]);
        }
    });

    it("refuses more domains than the limit as too_big", () => {
        const input = {
            ...minimalConfig,
            sandbox: {
                allowedDomains: Array.from(
                    { length: MAX_SANDBOX_DOMAINS + 1 },
                    (_, index) => `host${index}.example.com`
                ),
            },
        };
        const result = parseBoardConfig(input);
        expect(
            result.error && toBoardConfigIssues(result.error, input)
        ).toEqual([
            {
                path: "sandbox.allowedDomains",
                rule: "too_big",
                params: { maximum: MAX_SANDBOX_DOMAINS },
            },
        ]);
    });

    it("joins the base domains with the board ones, once each", () => {
        const config = withSandbox({
            enabled: true,
            allowedDomains: ["github.com", "pypi.org"],
        }).data;
        expect(config && sandboxAllowedDomains(config)).toEqual([
            ...SANDBOX_BASE_DOMAINS,
            "pypi.org",
        ]);
    });
});

describe("discard", () => {
    it("defaults to no agent discard and no record stage", () => {
        expect(parseBoardConfig(minimalConfig).data?.discard).toEqual({
            byAgent: false,
        });
    });
});

describe("flow", () => {
    it("defaults to sequential", () => {
        expect(parseBoardConfig(minimalConfig).data?.flow).toEqual({
            order: "sequential",
        });
    });

    it("accepts free", () => {
        const result = parseBoardConfig({
            ...minimalConfig,
            flow: { order: "free" },
        });
        expect(result.data?.flow.order).toBe("free");
    });

    it("rejects any other order as not_allowed", () => {
        const input = { ...minimalConfig, flow: { order: "random" } };
        const result = parseBoardConfig(input);
        expect(result.success).toBe(false);
        const issues = result.error
            ? toBoardConfigIssues(result.error, input)
            : [];
        expect(issues).toContainEqual(
            expect.objectContaining({ path: "flow.order", rule: "not_allowed" })
        );
    });
});

describe("stage verify", () => {
    const withVerify = (verify: unknown) =>
        parseBoardConfig({
            ...minimalConfig,
            stages: [{ ...minimalConfig.stages[0], verify }],
        });

    it("is optional and waits 10 minutes by default", () => {
        const absent = withVerify(undefined);
        const present = withVerify({ command: " pnpm test " });

        expect(absent.success && absent.data.stages[0]?.verify).toBeUndefined();
        expect(present.success && present.data.stages[0]?.verify).toEqual({
            command: "pnpm test",
            timeoutMinutes: 10,
        });
    });

    it.each([
        { command: "  " },
        { command: "x".repeat(501) },
        { command: "pnpm test", timeoutMinutes: 0 },
        { command: "pnpm test", timeoutMinutes: 61 },
    ])("refuses %o", (verify) => {
        expect(withVerify(verify).success).toBe(false);
    });
});
