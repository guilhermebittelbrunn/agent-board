import { describe, expect, it } from "vitest";
import {
    AGENT_CONTRACT_TOOLS,
    askInputSchema,
    attachArtifactInputSchema,
    checksReportSchema,
    completeStageInputSchema,
    getAttachmentInputSchema,
    isUnfixableChecksRun,
    MAX_ARTIFACT_SUMMARY,
    MAX_INFRA_PENDING_TEXT,
    MAX_SUGGESTION_BODY,
    MAX_SUGGESTION_TITLE,
    type Question,
    questionSchema,
} from "../src/agentContract";

const SHA_LENGTH = 40;
const SHA = "a".repeat(SHA_LENGTH);
const MAX_QUESTION = 1000;
const MAX_HEADER = 24;
const MAX_OPTION_LABEL = 120;
const MAX_OPTION_DESCRIPTION = 500;
const MAX_ARTIFACT_PATH = 1024;
const MAX_OPTIONS = 4;
const LAST_OPTION = MAX_OPTIONS - 1;

const question = (overrides: Partial<Question> = {}): Question => ({
    question: "A busca considera o corpo da spec?",
    header: "Escopo",
    options: [{ label: "Só o título" }, { label: "Título e corpo" }],
    ...overrides,
});

describe("questionSchema", () => {
    it("accepts a question of 1000 characters and rejects one of 1001", () => {
        expect(
            questionSchema.safeParse(
                question({ question: "q".repeat(MAX_QUESTION) })
            ).success
        ).toBe(true);
        expect(
            questionSchema.safeParse(
                question({ question: "q".repeat(MAX_QUESTION + 1) })
            ).success
        ).toBe(false);
    });

    it("accepts an option label of 120 characters and rejects one of 121", () => {
        const withLabel = (label: string) =>
            question({ options: [{ label }, { label: "Outra" }] });

        expect(
            questionSchema.safeParse(withLabel("l".repeat(MAX_OPTION_LABEL)))
                .success
        ).toBe(true);
        expect(
            questionSchema.safeParse(
                withLabel("l".repeat(MAX_OPTION_LABEL + 1))
            ).success
        ).toBe(false);
    });

    it("accepts an option description of 500 characters and rejects one of 501", () => {
        const withDescription = (description: string) =>
            question({
                options: [{ label: "Uma", description }, { label: "Outra" }],
            });

        expect(
            questionSchema.safeParse(
                withDescription("d".repeat(MAX_OPTION_DESCRIPTION))
            ).success
        ).toBe(true);
        expect(
            questionSchema.safeParse(
                withDescription("d".repeat(MAX_OPTION_DESCRIPTION + 1))
            ).success
        ).toBe(false);
    });

    it("rejects an empty question and an empty option label", () => {
        expect(
            questionSchema.safeParse(question({ question: "" })).success
        ).toBe(false);
        expect(
            questionSchema.safeParse(
                question({ options: [{ label: "" }, { label: "Outra" }] })
            ).success
        ).toBe(false);
    });

    it("accepts an ask with four questions at every limit", () => {
        const atLimit = question({
            question: "q".repeat(MAX_QUESTION),
            header: "h".repeat(MAX_HEADER),
            options: Array.from({ length: MAX_OPTIONS }, (_, index) => ({
                label: `${index}`.padEnd(MAX_OPTION_LABEL, "l"),
                description: "d".repeat(MAX_OPTION_DESCRIPTION),
            })),
            recommended: LAST_OPTION,
        });

        expect(
            askInputSchema.safeParse({
                cardId: "card",
                stage: "analyze",
                questions: [atLimit, atLimit, atLimit, atLimit],
            }).success
        ).toBe(true);
    });
});

describe("attachArtifactInputSchema", () => {
    const artifact = (path: string) => ({
        cardId: "card",
        stage: "analyze",
        path,
        commitSha: SHA,
    });

    it("accepts a path of 1024 characters and rejects one of 1025", () => {
        expect(
            attachArtifactInputSchema.safeParse(
                artifact("p".repeat(MAX_ARTIFACT_PATH))
            ).success
        ).toBe(true);
        expect(
            attachArtifactInputSchema.safeParse(
                artifact("p".repeat(MAX_ARTIFACT_PATH + 1))
            ).success
        ).toBe(false);
    });

    it("rejects an empty path", () => {
        expect(attachArtifactInputSchema.safeParse(artifact("")).success).toBe(
            false
        );
    });

    it("takes the summary as optional", () => {
        expect(
            attachArtifactInputSchema.safeParse(artifact("a.md")).success
        ).toBe(true);
    });

    it("accepts a summary of 280 characters and rejects one of 281", () => {
        const withSummary = (summary: string) => ({
            ...artifact("a.md"),
            summary,
        });
        expect(
            attachArtifactInputSchema.safeParse(
                withSummary("s".repeat(MAX_ARTIFACT_SUMMARY))
            ).success
        ).toBe(true);
        expect(
            attachArtifactInputSchema.safeParse(
                withSummary("s".repeat(MAX_ARTIFACT_SUMMARY + 1))
            ).success
        ).toBe(false);
    });

    it("trims the summary", () => {
        const parsed = attachArtifactInputSchema.parse({
            ...artifact("a.md"),
            summary: "  Plan ready  ",
        });
        expect(parsed.summary).toBe("Plan ready");
    });
});

describe("getAttachmentInputSchema", () => {
    const ref = { cardId: "b1__audit-log", stage: "spec" };

    it("accepts an attachment id shaped like a UUID", () => {
        expect(
            getAttachmentInputSchema.safeParse({
                ...ref,
                attachmentId: "3f0c9e1a-1b2c-4d5e-8f90-123456789abc",
            }).success
        ).toBe(true);
    });

    it("rejects a path or anything that is not a lowercase UUID", () => {
        for (const attachmentId of [
            "uploads/u1/3f0c9e1a-1b2c-4d5e-8f90-123456789abc.png",
            "3F0C9E1A-1B2C-4D5E-8F90-123456789ABC",
            "",
        ]) {
            expect(
                getAttachmentInputSchema.safeParse({ ...ref, attachmentId })
                    .success
            ).toBe(false);
        }
    });
});

describe("completeStageInputSchema decisions", () => {
    const base = {
        cardId: "b1__a",
        stage: "analyze",
        outcome: "success",
        summary: "ok",
    };
    const decision = {
        decision: "Busca no cliente, sem índice novo.",
        rule: "least_impact",
        product: false,
    };
    const MAX_DECISIONS = 20;
    const MAX_DECISION_TEXT = 500;

    it("keeps decisions optional", () => {
        expect(completeStageInputSchema.safeParse(base).success).toBe(true);
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                decisions: [decision],
            }).success
        ).toBe(true);
    });

    it("refuses a rule outside the list", () => {
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                decisions: [{ ...decision, rule: "gut_feeling" }],
            }).success
        ).toBe(false);
    });

    it("refuses 21 decisions and a text over 500 characters", () => {
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                decisions: Array.from(
                    { length: MAX_DECISIONS + 1 },
                    () => decision
                ),
            }).success
        ).toBe(false);
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                decisions: [
                    {
                        ...decision,
                        decision: "d".repeat(MAX_DECISION_TEXT + 1),
                    },
                ],
            }).success
        ).toBe(false);
    });
});

describe("completeStageInputSchema discarded", () => {
    it("accepts the discarded outcome", () => {
        expect(
            completeStageInputSchema.safeParse({
                cardId: "b1__a",
                stage: "triage",
                outcome: "discarded",
                summary: "Nota 3: mercado pequeno.",
            }).success
        ).toBe(true);
    });
});

describe("completeStageInputSchema infraPending", () => {
    const base = {
        cardId: "b1__a",
        stage: "analyze",
        outcome: "success",
        summary: "ok",
    };

    it("accepts 10 items and no field", () => {
        expect(completeStageInputSchema.safeParse(base).success).toBe(true);
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                infraPending: Array.from({ length: 10 }, () => "Set the env."),
            }).success
        ).toBe(true);
    });

    it("refuses 11 items and a text over 300 characters", () => {
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                infraPending: Array.from({ length: 11 }, () => "x"),
            }).success
        ).toBe(false);
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                infraPending: ["x".repeat(MAX_INFRA_PENDING_TEXT + 1)],
            }).success
        ).toBe(false);
    });
});

describe("completeStageInputSchema suggestions", () => {
    const base = {
        cardId: "b1__a",
        stage: "review",
        outcome: "success",
        summary: "ok",
    };
    const suggestion = { title: "Fix the toast", body: "Called twice." };

    it("accepts five suggestions and no field", () => {
        expect(completeStageInputSchema.safeParse(base).success).toBe(true);
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                suggestions: Array.from({ length: 5 }, () => suggestion),
            }).success
        ).toBe(true);
    });

    it("refuses six suggestions, an over-long title or body and empty text", () => {
        const parse = (suggestions: unknown) =>
            completeStageInputSchema.safeParse({ ...base, suggestions })
                .success;
        expect(parse(Array.from({ length: 6 }, () => suggestion))).toBe(false);
        expect(
            parse([{ ...suggestion, title: "x".repeat(MAX_SUGGESTION_TITLE) }])
        ).toBe(true);
        expect(
            parse([
                { ...suggestion, title: "x".repeat(MAX_SUGGESTION_TITLE + 1) },
            ])
        ).toBe(false);
        expect(
            parse([{ ...suggestion, body: "x".repeat(MAX_SUGGESTION_BODY) }])
        ).toBe(true);
        expect(
            parse([
                { ...suggestion, body: "x".repeat(MAX_SUGGESTION_BODY + 1) },
            ])
        ).toBe(false);
        expect(parse([{ ...suggestion, body: "  " }])).toBe(false);
    });
});

describe("AGENT_CONTRACT_TOOLS", () => {
    it("has no create_card", () => {
        expect(Object.keys(AGENT_CONTRACT_TOOLS)).not.toContain("create_card");
    });
});

describe("completeStageInputSchema runnerExit", () => {
    const base = {
        cardId: "b1__a",
        stage: "analyze",
        outcome: "failed",
        summary: "ok",
    };

    it("accepts the field and keeps it optional", () => {
        expect(completeStageInputSchema.safeParse(base).success).toBe(true);
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                runnerExit: "turn_limit",
            }).success
        ).toBe(true);
    });

    it("refuses a value outside the runner exits", () => {
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                runnerExit: "crashed",
            }).success
        ).toBe(false);
    });
});

describe("completeStageInputSchema usageResetAt", () => {
    const base = {
        cardId: "b1__a",
        stage: "analyze",
        outcome: "failed",
        summary: "ok",
        runnerExit: "usage_limited",
    };

    it("accepts an ISO time with offset", () => {
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                usageResetAt: "2026-12-02T15:00:00-03:00",
            }).success
        ).toBe(true);
    });

    it("refuses text that is not an ISO time", () => {
        expect(
            completeStageInputSchema.safeParse({
                ...base,
                usageResetAt: "3:45pm",
            }).success
        ).toBe(false);
    });
});

describe("checksReportSchema and isUnfixableChecksRun", () => {
    const unfixable = [
        { check: "Vercel", reason: "rate limit", action: "redeploy" },
    ];

    it("accepts a report and refuses one without the push flag", () => {
        expect(
            checksReportSchema.safeParse({ pushed: false, unfixable }).success
        ).toBe(true);
        expect(checksReportSchema.safeParse({ unfixable }).success).toBe(false);
        expect(
            checksReportSchema.safeParse({
                pushed: false,
                unfixable: [{ check: "", reason: "x", action: "y" }],
            }).success
        ).toBe(false);
    });

    it("counts as unfixable only without a push, with items, on a needs_input checks run", () => {
        const run = {
            trigger: "pr_checks",
            outcome: "needs_input",
            checksReport: { pushed: false, unfixable },
        };

        expect(isUnfixableChecksRun(run)).toBe(true);
        expect(isUnfixableChecksRun({ ...run, trigger: "comment" })).toBe(
            false
        );
        expect(isUnfixableChecksRun({ ...run, outcome: "success" })).toBe(
            false
        );
        expect(
            isUnfixableChecksRun({
                ...run,
                checksReport: { pushed: true, unfixable },
            })
        ).toBe(false);
        expect(
            isUnfixableChecksRun({
                ...run,
                checksReport: { pushed: false, unfixable: [] },
            })
        ).toBe(false);
        expect(isUnfixableChecksRun({ ...run, checksReport: undefined })).toBe(
            false
        );
    });
});

describe("completeStageInputSchema result", () => {
    const base = {
        cardId: "b1__a",
        stage: "analyze",
        outcome: "success",
        summary: "ok",
    };
    const MAX_LABEL = 40;
    const parse = (result: unknown) =>
        completeStageInputSchema.safeParse({ ...base, result });

    it("keeps the result optional", () => {
        expect(completeStageInputSchema.safeParse(base).success).toBe(true);
    });

    it("accepts a label of 40 characters and refuses 41", () => {
        expect(
            parse({ label: "a".repeat(MAX_LABEL), tone: "positive" }).success
        ).toBe(true);
        expect(
            parse({ label: "a".repeat(MAX_LABEL + 1), tone: "positive" })
                .success
        ).toBe(false);
    });

    it("refuses an empty or blank label", () => {
        expect(parse({ label: "", tone: "neutral" }).success).toBe(false);
        expect(parse({ label: "   ", tone: "neutral" }).success).toBe(false);
    });

    it("trims the label before counting", () => {
        const parsed = parse({
            label: `  ${"a".repeat(MAX_LABEL)}  `,
            tone: "caution",
        });
        expect(parsed.success && parsed.data.result?.label).toBe(
            "a".repeat(MAX_LABEL)
        );
    });

    it("refuses a tone outside the list", () => {
        expect(parse({ label: "Ok", tone: "great" }).success).toBe(false);
    });
});

describe("completeStageInputSchema unpushedWork", () => {
    const base = {
        cardId: "b1__a",
        stage: "develop",
        outcome: "success",
        summary: "ok",
    };
    const parse = (unpushedWork?: unknown) =>
        completeStageInputSchema.parse({ ...base, unpushedWork });

    it("accepts both states and keeps the field optional", () => {
        const pending = {
            state: "pending",
            commits: 2,
            fileCount: 1,
            files: ["a.ts"],
        };

        expect(parse(pending).unpushedWork).toEqual(pending);
        expect(parse({ state: "unchecked" }).unpushedWork).toEqual({
            state: "unchecked",
        });
        expect(parse().unpushedWork).toBeUndefined();
    });

    it("drops a malformed value without refusing the stage", () => {
        const parsed = parse({ state: "pending", commits: -1 });

        expect(parsed.unpushedWork).toBeUndefined();
        expect(parsed.outcome).toBe("success");
    });
});

describe("completeStageInputSchema cliError", () => {
    const LONG_CODE_LENGTH = 65;
    const base = {
        cardId: "b1__a",
        stage: "analyze",
        outcome: "failed",
        summary: "ok",
        runnerExit: "error",
    };

    it("keeps a short identifier and drops anything else without refusing the stage", () => {
        expect(
            completeStageInputSchema.parse({
                ...base,
                cliError: "server_error",
            }).cliError
        ).toBe("server_error");
        const tooLong = "a".repeat(LONG_CODE_LENGTH);
        for (const cliError of ["API Error: 500", "", tooLong, { code: 1 }]) {
            const parsed = completeStageInputSchema.parse({
                ...base,
                cliError,
            });
            expect(parsed.cliError).toBeUndefined();
            expect(parsed.runnerExit).toBe("error");
        }
    });
});
