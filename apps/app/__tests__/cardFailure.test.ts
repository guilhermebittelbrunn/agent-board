import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardLastRun } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { cardFailureOf } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardFailure";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const HOUR_MS = 3_600_000;
const PAST_RETENTION_MS = 2_678_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const failed = (overrides: Partial<CardLastRun> = {}) =>
    runCard("x", {
        state: "failed",
        lastRun: {
            id: "r1",
            stageKey: "analyze",
            status: "finished",
            outcome: "failed",
            endReason: "agent",
            stoppedByLogin: null,
            finishedAt: ago(HOUR_MS),
            executor: "local",
            triggeredBy: { userId: "u1", login: "ana" },
            ...overrides,
        },
    });
const kept = (continuations = 0, keptAt = ago(HOUR_MS)) => ({
    runnerName: "mac-mini",
    ownerLogin: "ana",
    keptAt,
    continuations,
});

const suggestedFor = (
    overrides: Partial<CardLastRun>,
    { canRerun = true, currentUserId = "u1" } = {}
) =>
    cardFailureOf(failed(overrides), RUN_CONFIG, boardsDictionary, {
        canRerun,
        currentUserId,
    })?.suggested;

describe("cardFailureOf", () => {
    it("offers to run again only to who can", () => {
        const overrides = { endReason: "dispatch_failed" } as const;
        expect(suggestedFor(overrides)).toBe("rerun");
        expect(suggestedFor(overrides, { canRerun: false })).toBeNull();
    });

    it("offers to continue to who triggered, and the log once it cannot", () => {
        const turns = {
            endReason: "turn_limit",
            continuation: kept(),
        } as const;

        expect(suggestedFor(turns)).toBe("continue");
        expect(suggestedFor(turns, { currentUserId: "u2" })).toBe("open_log");
        expect(suggestedFor(turns, { canRerun: false })).toBe("open_log");
        expect(suggestedFor({ ...turns, continuation: kept(1) })).toBe(
            "open_log"
        );
        expect(
            suggestedFor({
                ...turns,
                continuation: kept(0, ago(PAST_RETENTION_MS)),
            })
        ).toBe("open_log");
        expect(suggestedFor({ endReason: "turn_limit" })).toBe("open_log");
    });

    it("offers the log only where a session may be recorded", () => {
        expect(suggestedFor({})).toBe("open_log");
        expect(suggestedFor({ executor: undefined })).toBe("open_log");
        for (const executor of ["cloud", "fake", null] as const) {
            expect(suggestedFor({ executor })).toBeNull();
        }
        expect(suggestedFor({ finishedAt: ago(PAST_RETENTION_MS) })).toBeNull();
    });

    it("leaves runner and credential to who triggered, and the board's configuration to anyone", () => {
        for (const endReason of ["no_runner", "no_credential"] as const) {
            expect(suggestedFor({ endReason })).not.toBeNull();
            expect(
                suggestedFor({ endReason }, { currentUserId: "u2" })
            ).toBeNull();
        }
        expect(
            suggestedFor(
                { endReason: "sandbox_unavailable" },
                { currentUserId: "u2" }
            )
        ).toBe("open_settings");
    });

    it("takes an older run, without who triggered, as the person's own", () => {
        expect(
            suggestedFor(
                { endReason: "no_runner", triggeredBy: undefined },
                { currentUserId: "u2" }
            )
        ).toBe("open_runners");
    });

    it("says nothing for a card that shows no failure", () => {
        const person = { canRerun: true, currentUserId: "u1" };
        for (const card of [
            { ...failed(), state: "queued" as const, activeRunId: "r2" },
            { ...failed(), state: "idle" as const },
            { ...failed(), stageKey: "develop" },
            { ...failed(), lane: "done" as const },
            { ...failed(), lastRun: null },
        ]) {
            expect(
                cardFailureOf(card, RUN_CONFIG, boardsDictionary, person)
            ).toBeNull();
        }
    });

    it("explains an error the CLI did not name without printing its placeholder", () => {
        const failure = cardFailureOf(
            failed({ cliError: "unknown" }),
            RUN_CONFIG,
            boardsDictionary,
            { canRerun: true, currentUserId: "u1" }
        );

        expect(failure?.body).toBe(
            boardsDictionary.board.card.runReason.claudeErrorUnnamed
        );
    });
});
