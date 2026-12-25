/** biome-ignore-all lint/style/noMagicNumbers: counts, durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import {
    type CardContinueRefusal,
    type CardLastRun,
    type CardRunActionsInput,
    type CardTurnInput,
    cardContinueRefusal,
    cardRunActions,
    cardTurn,
    isRetryableFailure,
    LAST_RUN_SUMMARY_MAX,
    RUN_CONTINUE_WINDOW_MS,
    retryBackoffMs,
    runDurationMs,
    runSummaryHeadline,
    truncateRunSummary,
    USAGE_LIMIT_MAX_WAIT_MS,
    usageLimitResumeAt,
    waitsForUsageLimit,
} from "../src/run";

const lastRun = (overrides: Partial<CardLastRun> = {}): CardLastRun => ({
    id: "r1",
    stageKey: "analyze",
    status: "finished",
    outcome: "success",
    endReason: "agent",
    stoppedByLogin: null,
    finishedAt: "2026-11-26T10:00:00.000Z",
    ...overrides,
});

const card = (
    overrides: Partial<CardRunActionsInput> = {}
): CardRunActionsInput => ({
    lane: "stage",
    stageKey: "analyze",
    state: "idle",
    activeRunId: null,
    pendingAsk: null,
    lastRun: null,
    ...overrides,
});

const operator = { canTrigger: true, executorAvailable: true };
const none = { rerun: false, stop: false, approve: false, revise: false };

describe("cardRunActions", () => {
    const readyDraft = (overrides: Partial<CardRunActionsInput> = {}) =>
        card({
            lane: "drafts",
            stageKey: "spec",
            lastRun: lastRun({ stageKey: "spec" }),
            ...overrides,
        });

    it("offers to ask for a change on a finished draft, and nothing else to run", () => {
        expect(cardRunActions(readyDraft(), operator)).toEqual({
            ...none,
            revise: true,
        });
    });

    it.each([
        ["an active run", { activeRunId: "r1", state: "running" }],
        [
            "an open question",
            { pendingAsk: { eventId: "e1", stageKey: "spec", count: 1 } },
        ],
        ["a failed round", { state: "failed" }],
        [
            "a stopped round",
            { lastRun: lastRun({ stageKey: "spec", status: "stopped" }) },
        ],
        ["a draft that never ran", { lastRun: null }],
        ["a card outside Drafts", { lane: "stage" }],
    ] as const)("does not offer the change with %s", (_name, overrides) => {
        expect(cardRunActions(readyDraft(overrides), operator).revise).toBe(
            false
        );
    });

    it("does not offer the change without the role or an executor", () => {
        for (const options of [
            { canTrigger: false, executorAvailable: true },
            { canTrigger: true, executorAvailable: false },
        ]) {
            expect(cardRunActions(readyDraft(), options).revise).toBe(false);
        }
    });

    it("only offers to stop a card with an active run", () => {
        expect(
            cardRunActions(
                card({ activeRunId: "r1", state: "running" }),
                operator
            )
        ).toEqual({ rerun: false, stop: true, approve: false, revise: false });
        expect(
            cardRunActions(
                card({ activeRunId: "r1", state: "queued" }),
                operator
            )
        ).toEqual({ rerun: false, stop: true, approve: false, revise: false });
    });

    it("offers to run a failed card again", () => {
        expect(
            cardRunActions(
                card({
                    state: "failed",
                    lastRun: lastRun({ outcome: "failed" }),
                }),
                operator
            )
        ).toEqual({ rerun: true, stop: false, approve: false, revise: false });
    });

    it("offers to run a stopped card again", () => {
        expect(
            cardRunActions(
                card({
                    lastRun: lastRun({
                        status: "stopped",
                        outcome: null,
                        endReason: "stopped",
                        stoppedByLogin: "octo",
                    }),
                }),
                operator
            ).rerun
        ).toBe(true);
    });

    it("offers to run again a card waiting without a pending question", () => {
        expect(
            cardRunActions(card({ state: "waiting_input" }), operator).rerun
        ).toBe(true);
        expect(
            cardRunActions(
                card({
                    state: "waiting_input",
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        count: 1,
                    },
                }),
                operator
            )
        ).toEqual(none);
    });

    it("offers approval when the previous stage succeeded and the card waits in the next one", () => {
        expect(
            cardRunActions(
                card({
                    stageKey: "develop",
                    lastRun: lastRun({ stageKey: "analyze" }),
                }),
                operator
            )
        ).toEqual({ rerun: false, stop: false, approve: true, revise: false });
    });

    it("offers to run a stage card that never ran", () => {
        expect(cardRunActions(card(), operator).rerun).toBe(true);
    });

    it("offers nothing to a stage card idle after its own successful run", () => {
        expect(cardRunActions(card({ lastRun: lastRun() }), operator)).toEqual(
            none
        );
    });

    it("offers nothing outside the stage columns", () => {
        expect(
            cardRunActions(card({ lane: "tasks", stageKey: null }), operator)
        ).toEqual(none);
        expect(
            cardRunActions(
                card({ lane: "done", stageKey: null, state: "failed" }),
                operator
            )
        ).toEqual(none);
    });

    it("offers to run a spec draft again, but never approval between rounds", () => {
        const draft = card({ lane: "drafts", stageKey: "spec" });

        expect(cardRunActions(draft, operator).rerun).toBe(true);
        expect(
            cardRunActions({ ...draft, state: "failed" }, operator).rerun
        ).toBe(true);
        expect(
            cardRunActions(
                { ...draft, lastRun: lastRun({ stageKey: "analyze" }) },
                operator
            ).approve
        ).toBe(false);
    });

    it("offers nothing to who cannot trigger, nor without an executor", () => {
        const failed = card({ state: "failed" });
        const running = card({ activeRunId: "r1", state: "running" });

        for (const options of [
            { canTrigger: false, executorAvailable: true },
            { canTrigger: true, executorAvailable: false },
        ]) {
            expect(cardRunActions(failed, options)).toEqual(none);
            expect(cardRunActions(running, options)).toEqual(none);
        }
    });
});

describe("isRetryableFailure", () => {
    it("repeats an agent failure, a failed dispatch, a timeout, a run no runner took and a run whose runner went silent", () => {
        for (const endReason of [
            "agent",
            "dispatch_failed",
            "timeout",
            "no_runner",
            "runner_lost",
        ] as const) {
            expect(isRetryableFailure("failed", endReason)).toBe(true);
        }
    });

    it("does not repeat a failure that needs a person", () => {
        for (const endReason of [
            "turn_limit",
            "no_credential",
            "runner_outdated",
            "cloud_unauthorized",
            "cloud_rate_limited",
            "stopped",
            "usage_limited",
            "sandbox_unavailable",
        ] as const) {
            expect(isRetryableFailure("failed", endReason)).toBe(false);
        }
    });

    it("does not repeat an outcome that is not a failure", () => {
        for (const outcome of [
            "success",
            "needs_input",
            "needs_rework",
        ] as const) {
            expect(isRetryableFailure(outcome, "agent")).toBe(false);
        }
    });
});

describe("retryBackoffMs", () => {
    it("waits longer on each retry and stays at the last wait after the third", () => {
        const HALF_MINUTE_MS = 30_000;
        const TWO_MINUTES_MS = 120_000;
        const FIVE_MINUTES_MS = 300_000;
        const attempts = Array.from({ length: 4 }, (_, index) => index + 1);

        expect(attempts.map(retryBackoffMs)).toEqual([
            HALF_MINUTE_MS,
            TWO_MINUTES_MS,
            FIVE_MINUTES_MS,
            FIVE_MINUTES_MS,
        ]);
    });
});

describe("usageLimitResumeAt", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const MINUTE_MS = 60_000;

    it("resumes five minutes after a reset time still ahead", () => {
        const resumeAt = usageLimitResumeAt("2026-12-02T15:00:00.000Z", now);
        expect(resumeAt.toISOString()).toBe("2026-12-02T15:05:00.000Z");
    });

    it("waits an hour when the reset time is missing, past or unreadable", () => {
        const hourLater = new Date(now.getTime() + 60 * MINUTE_MS);
        expect(usageLimitResumeAt(null, now)).toEqual(hourLater);
        expect(usageLimitResumeAt("2026-12-02T11:00:00.000Z", now)).toEqual(
            hourLater
        );
        expect(usageLimitResumeAt("not a date", now)).toEqual(hourLater);
    });

    it("never waits longer than the cap", () => {
        const resumeAt = usageLimitResumeAt("2027-03-01T00:00:00.000Z", now);
        expect(resumeAt.getTime() - now.getTime()).toBe(
            USAGE_LIMIT_MAX_WAIT_MS
        );
    });
});

describe("waitsForUsageLimit", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const future = "2026-12-02T15:00:00.000Z";

    it("waits whenever the reset time is known", () => {
        expect(
            waitsForUsageLimit({
                resetAt: future,
                now,
                previousTrigger: "usage_limit",
            })
        ).toBe(true);
    });

    it("waits once without a time, then gives up", () => {
        expect(
            waitsForUsageLimit({
                resetAt: null,
                now,
                previousTrigger: "drag",
            })
        ).toBe(true);
        expect(
            waitsForUsageLimit({
                resetAt: null,
                now,
                previousTrigger: undefined,
            })
        ).toBe(true);
        expect(
            waitsForUsageLimit({
                resetAt: null,
                now,
                previousTrigger: "usage_limit",
            })
        ).toBe(false);
    });

    it("treats a past time as unknown", () => {
        expect(
            waitsForUsageLimit({
                resetAt: "2026-12-02T10:00:00.000Z",
                now,
                previousTrigger: "usage_limit",
            })
        ).toBe(false);
    });
});

describe("run summaries", () => {
    it("cuts a long report at the limit", () => {
        const cut = truncateRunSummary("x".repeat(LAST_RUN_SUMMARY_MAX + 10));
        expect(cut).toHaveLength(LAST_RUN_SUMMARY_MAX);
        expect(cut.endsWith("…")).toBe(true);
        expect(truncateRunSummary("  curto  ")).toBe("curto");
    });

    it("reads the first line without the heading marks", () => {
        expect(
            runSummaryHeadline(
                "\n### /develop — falhou\n\n**O que foi feito:** x"
            )
        ).toBe("/develop — falhou");
        expect(runSummaryHeadline("   ")).toBeNull();
        expect(runSummaryHeadline(null)).toBeNull();
    });
});

describe("cardTurn", () => {
    const turnCard = (
        overrides: Partial<CardTurnInput> = {}
    ): CardTurnInput => ({
        ...card(),
        pullRequest: null,
        ...overrides,
    });
    const activeRun = (phase: "queued" | "waiting_runner" | "running") => ({
        id: "r1",
        phase,
        runnerName: null,
        claimedAt: null,
        startedAt: null,
        notBefore: null,
    });

    it("is the runner's turn only once a runner took the run", () => {
        expect(
            cardTurn(
                turnCard({
                    activeRunId: "r1",
                    state: "running",
                    activeRun: activeRun("running"),
                })
            )
        ).toBe("runner");
        for (const phase of ["queued", "waiting_runner"] as const) {
            expect(
                cardTurn(
                    turnCard({
                        activeRunId: "r1",
                        state: "running",
                        activeRun: activeRun(phase),
                    })
                )
            ).toBe("waiting_runner");
        }
    });

    it("falls back to the card state when the phase is missing", () => {
        expect(
            cardTurn(turnCard({ activeRunId: "r1", state: "running" }))
        ).toBe("runner");
        expect(cardTurn(turnCard({ activeRunId: "r1", state: "queued" }))).toBe(
            "waiting_runner"
        );
    });

    it("is your turn on a question, a failure, an approval or a pull request ready to merge", () => {
        expect(
            cardTurn(
                turnCard({
                    state: "waiting_input",
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        questions: [],
                        askedAt: "2026-11-26T10:00:00.000Z",
                    } as unknown as CardTurnInput["pendingAsk"],
                })
            )
        ).toBe("you");
        expect(
            cardTurn(
                turnCard({
                    state: "failed",
                    lastRun: lastRun({ outcome: "failed" }),
                })
            )
        ).toBe("you");
        expect(
            cardTurn(
                turnCard({
                    stageKey: "develop",
                    lastRun: lastRun({ stageKey: "analyze" }),
                })
            )
        ).toBe("you");
        expect(
            cardTurn(
                turnCard({
                    stageKey: "pr",
                    pullRequest: {
                        state: "open",
                        draft: false,
                        mergeability: "clean",
                        behindBy: 0,
                        headSha: "sha",
                        reviewsSummary: null,
                        checks: [
                            {
                                app: "ci",
                                name: "ci",
                                conclusion: "success",
                                headSha: "sha",
                                at: "2026-11-26T10:00:00.000Z",
                            },
                        ],
                    },
                })
            )
        ).toBe("you");
    });

    it("waits on a pull request without checks only when requireChecks is false", () => {
        const readyWithout = (
            checks: NonNullable<CardTurnInput["pullRequest"]>["checks"]
        ) =>
            turnCard({
                stageKey: "pr",
                pullRequest: {
                    state: "open",
                    draft: false,
                    mergeability: "clean",
                    behindBy: 0,
                    headSha: "sha",
                    reviewsSummary: null,
                    checks,
                },
            });
        expect(cardTurn(readyWithout([]))).toBe("none");
        expect(cardTurn(readyWithout([]), { requireChecks: true })).toBe(
            "none"
        );
        expect(cardTurn(readyWithout([]), { requireChecks: false })).toBe(
            "you"
        );
        expect(
            cardTurn(
                readyWithout([
                    {
                        app: "ci",
                        name: "ci",
                        conclusion: "in_progress",
                        headSha: "sha",
                        at: "2026-11-26T10:00:00.000Z",
                    },
                ]),
                { requireChecks: false }
            )
        ).toBe("none");
    });

    const reviewed = (
        reviewsSummary: "approved" | "changes_requested" | null,
        pr: Partial<NonNullable<CardTurnInput["pullRequest"]>> = {}
    ) =>
        turnCard({
            stageKey: "pr",
            pullRequest: {
                state: "open",
                draft: false,
                mergeability: "clean",
                behindBy: 0,
                headSha: "sha",
                checks: [],
                reviewsSummary,
                ...pr,
            },
        });
    const check = (conclusion: string) => ({
        app: "ci",
        name: "ci",
        conclusion,
        headSha: "sha",
        at: "2026-11-26T10:00:00.000Z",
    });

    it.each([
        ["pending checks", { checks: [check("in_progress")] }],
        ["failed checks", { checks: [check("failure")] }],
        ["a draft", { draft: true }],
        ["a conflict", { mergeability: "conflict" as const }],
    ])("is your turn on requested changes with %s", (_name, pr) => {
        expect(cardTurn(reviewed("changes_requested", pr))).toBe("you");
        expect(cardTurn(reviewed(null, pr))).toBe("none");
    });

    it("leaves requested changes to the run that is on the card", () => {
        expect(
            cardTurn({
                ...reviewed("changes_requested"),
                activeRunId: "r1",
                state: "queued",
            })
        ).toBe("waiting_runner");
    });

    it("ignores requested changes on a closed pull request", () => {
        expect(
            cardTurn(reviewed("changes_requested", { state: "closed" }))
        ).toBe("none");
    });

    it("does not make a pull request ready to merge because it was approved", () => {
        expect(
            cardTurn(reviewed("approved", { checks: [check("failure")] }))
        ).toBe("none");
    });

    it("is nobody's turn on an idle card with nothing pending", () => {
        expect(cardTurn(turnCard())).toBe("none");
    });
});

describe("runDurationMs", () => {
    const at = (iso: string | null) => iso;
    it("measures from the claim when the runner picked the run up", () => {
        expect(
            runDurationMs({
                claimedAt: at("2026-11-26T10:00:10.000Z"),
                startedAt: at("2026-11-26T10:00:00.000Z"),
                finishedAt: at("2026-11-26T10:01:10.000Z"),
            })
        ).toBe(60_000);
    });

    it("falls back to the start without a runner", () => {
        expect(
            runDurationMs({
                claimedAt: null,
                startedAt: "2026-11-26T10:00:00.000Z",
                finishedAt: "2026-11-26T10:00:05.000Z",
            })
        ).toBe(5000);
    });

    it("is null without a start or an end", () => {
        expect(
            runDurationMs({
                claimedAt: null,
                startedAt: null,
                finishedAt: "2026-11-26T10:00:05.000Z",
            })
        ).toBeNull();
        expect(
            runDurationMs({
                claimedAt: null,
                startedAt: "2026-11-26T10:00:00.000Z",
                finishedAt: null,
            })
        ).toBeNull();
    });

    it("never goes negative", () => {
        expect(
            runDurationMs({
                claimedAt: "2026-11-26T10:00:10.000Z",
                startedAt: null,
                finishedAt: "2026-11-26T10:00:00.000Z",
            })
        ).toBe(0);
    });
});

describe("cardContinueRefusal", () => {
    const keptAt = "2026-12-10T10:00:00.000Z";
    const now = new Date("2026-12-10T12:00:00.000Z");
    const continuable = (
        continuations = 0,
        overrides: Partial<CardRunActionsInput> = {}
    ): CardRunActionsInput =>
        card({
            state: "failed",
            lastRun: lastRun({
                status: "finished",
                outcome: "failed",
                endReason: "turn_limit",
                continuation: {
                    runnerName: "mac",
                    ownerLogin: "ana",
                    keptAt,
                    continuations,
                },
            }),
            ...overrides,
        });

    it("allows a failed card whose stage hit the turn limit and kept its worktree", () => {
        expect(cardContinueRefusal(continuable(), now)).toBeNull();
    });

    it.each<[string, CardRunActionsInput]>([
        [
            "without a continuation",
            continuable(0, {
                lastRun: lastRun({ endReason: "turn_limit" }),
            }),
        ],
        ["on another stage", continuable(0, { stageKey: "develop" })],
        ["with an active run", continuable(0, { activeRunId: "r2" })],
        ["in another state", continuable(0, { state: "idle" })],
        [
            "after another end reason",
            continuable(0, {
                lastRun: lastRun({
                    endReason: "timeout",
                    continuation: {
                        runnerName: "mac",
                        ownerLogin: "ana",
                        keptAt,
                        continuations: 0,
                    },
                }),
            }),
        ],
    ])("is not continuable %s", (_label, input) => {
        const refusal: CardContinueRefusal | null = cardContinueRefusal(
            input,
            now
        );
        expect(refusal).toBe("not_continuable");
    });

    it("refuses a stage that already continued", () => {
        expect(cardContinueRefusal(continuable(1), now)).toBe("limit_reached");
    });

    it("expires exactly at the end of the window", () => {
        const edge = new Date(Date.parse(keptAt) + RUN_CONTINUE_WINDOW_MS);
        expect(
            cardContinueRefusal(continuable(), new Date(edge.getTime() - 1))
        ).toBeNull();
        expect(cardContinueRefusal(continuable(), edge)).toBe("expired");
    });
});
