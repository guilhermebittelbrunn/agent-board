import { globalTranslations } from "@repo/internationalization/translations/global";
import { RUN_END_REASONS } from "@repo/kanban-contract";
import type { CardRunDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    formatRunDuration,
    runOutcomeLabel,
    runRunnerLabel,
    runSessionEmptyReason,
    runTurnsLabel,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardRunLabels";
import { runSessionRefetchInterval } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/runSessionRefetch";

const copy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.cardDetail.runs;

const MINUTE_S = 60;
const HOUR_S = 3600;
const MS = 1000;
const POLL_MS = 15_000;
const NOW = Date.parse("2026-12-03T12:00:00.000Z");
const DAY_MS = 86_400_000;
const FOUR_MINUTES_MS = 240_000;
const SIX_MINUTES_MS = 360_000;
const THIRTY_ONE_DAYS = 31;

const iso = (ago: number) => new Date(NOW - ago).toISOString();

describe("formatRunDuration", () => {
    it("reads seconds, minutes and hours", () => {
        expect(formatRunDuration(0, copy)).toBe("0 s");
        expect(formatRunDuration((MINUTE_S - 1) * MS, copy)).toBe("59 s");
        expect(formatRunDuration((MINUTE_S + 1) * MS, copy)).toBe("1 min 1 s");
        expect(formatRunDuration(HOUR_S * MS, copy)).toBe("1 h 0 min");
    });
});

describe("runOutcomeLabel", () => {
    const run = (overrides: Partial<CardRunDTO>) =>
        ({
            status: "finished",
            outcome: null,
            endReason: null,
            ...overrides,
        }) as CardRunDTO;

    it("has a label for every end reason of the contract", () => {
        for (const endReason of RUN_END_REASONS) {
            expect(
                runOutcomeLabel(run({ endReason, outcome: "failed" }), copy)
            ).not.toBe("");
            expect(copy.endReason[endReason]).toBeTruthy();
        }
    });

    it("reads a failed run by its cause, and rework by its outcome", () => {
        const label = (overrides: Partial<CardRunDTO>) =>
            runOutcomeLabel(run({ endReason: "agent", ...overrides }), copy);

        expect(label({ outcome: "failed" })).toBe("Etapa terminou em falha");
        expect(label({ outcome: "failed", cliError: "server_error" })).toBe(
            "Serviço do Claude indisponível"
        );
        expect(label({ outcome: "needs_rework" })).toBe("Pediu retrabalho");
    });

    it("reads live runs by status, closed ones by reason and agent-closed ones by outcome", () => {
        expect(runOutcomeLabel(run({ status: "running" }), copy)).toBe(
            "Rodando"
        );
        expect(runOutcomeLabel(run({ status: "queued" }), copy)).toBe(
            "Na fila"
        );
        expect(
            runOutcomeLabel(
                run({ endReason: "turn_limit", outcome: "failed" }),
                copy
            )
        ).toBe("Limite de turnos");
        expect(
            runOutcomeLabel(
                run({ endReason: "agent", outcome: "success" }),
                copy
            )
        ).toBe("Concluída");
        expect(runOutcomeLabel(run({ endReason: "agent" }), copy)).toBe(
            "Fechada pelo agente"
        );
    });
});

describe("runRunnerLabel and runTurnsLabel", () => {
    it("falls back to the short id and then to no runner", () => {
        expect(
            runRunnerLabel(
                {
                    executor: "local",
                    runnerName: "macbook",
                    runnerShortId: "aB12cD",
                },
                copy
            )
        ).toBe("Runner macbook");
        expect(
            runRunnerLabel(
                {
                    executor: "local",
                    runnerName: null,
                    runnerShortId: "aB12cD",
                },
                copy
            )
        ).toBe("Runner aB12cD");
        expect(
            runRunnerLabel(
                { executor: "local", runnerName: null, runnerShortId: null },
                copy
            )
        ).toBe("Sem runner");
    });

    it("names the cloud and the test executor, whatever else the run carries", () => {
        const noRunner = { runnerName: null, runnerShortId: null };
        expect(runRunnerLabel({ executor: "cloud", ...noRunner }, copy)).toBe(
            "Nuvem"
        );
        expect(runRunnerLabel({ executor: "fake", ...noRunner }, copy)).toBe(
            "Executor de teste"
        );
    });

    it("says turn in the singular", () => {
        expect(runTurnsLabel(1, copy)).toBe("1 turno");
        expect(runTurnsLabel(2, copy)).toBe("2 turnos");
    });
});

describe("runSessionEmptyReason", () => {
    const run = (overrides: Partial<CardRunDTO>) =>
        ({
            executor: "local",
            status: "finished",
            finishedAt: iso(0),
            ...overrides,
        }) as CardRunDTO;

    it("explains each case without an error", () => {
        expect(
            runSessionEmptyReason(run({ executor: "cloud" }), undefined, NOW)
        ).toBe("cloud");
        expect(
            runSessionEmptyReason(run({ executor: "fake" }), undefined, NOW)
        ).toBe("notSent");
        expect(
            runSessionEmptyReason(run({ executor: null }), undefined, NOW)
        ).toBe("notSent");
        expect(
            runSessionEmptyReason(
                run({ status: "running", finishedAt: null }),
                { recorded: false },
                NOW
            )
        ).toBe("waiting");
        expect(
            runSessionEmptyReason(
                run({ status: "queued", executor: null, finishedAt: null }),
                undefined,
                NOW
            )
        ).toBe("waiting");
        expect(
            runSessionEmptyReason(
                run({ finishedAt: iso(THIRTY_ONE_DAYS * DAY_MS) }),
                { recorded: false },
                NOW
            )
        ).toBe("expired");
        expect(runSessionEmptyReason(run({}), { recorded: false }, NOW)).toBe(
            "none"
        );
    });
});

describe("runSessionRefetchInterval", () => {
    it("polls every 15 s while the run lives", () => {
        for (const status of ["queued", "running"] as const) {
            expect(
                runSessionRefetchInterval(
                    { status, finishedAt: null },
                    undefined,
                    NOW
                )
            ).toBe(POLL_MS);
        }
    });

    it("keeps polling for the tail of a run that just finished, until the session closes", () => {
        const run = {
            status: "finished" as const,
            finishedAt: iso(FOUR_MINUTES_MS),
        };

        expect(runSessionRefetchInterval(run, { closed: false }, NOW)).toBe(
            POLL_MS
        );
        expect(runSessionRefetchInterval(run, undefined, NOW)).toBe(POLL_MS);
        expect(runSessionRefetchInterval(run, { closed: true }, NOW)).toBe(
            false
        );
    });

    it("stops for an old finished run", () => {
        expect(
            runSessionRefetchInterval(
                { status: "finished", finishedAt: iso(SIX_MINUTES_MS) },
                { closed: false },
                NOW
            )
        ).toBe(false);
    });
});
