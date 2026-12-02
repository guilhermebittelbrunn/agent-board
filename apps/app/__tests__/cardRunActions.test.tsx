import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardLastRun } from "@repo/kanban-contract";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardRunControls } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardRunControls";
import { cardRunReason } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardRunReason";
import { RUN_CONFIG, runBoard, runCard } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const lastRun = (overrides: Partial<CardLastRun> = {}): CardLastRun => ({
    id: "r1",
    stageKey: "analyze",
    status: "finished",
    outcome: "failed",
    endReason: "agent",
    stoppedByLogin: null,
    finishedAt: "2026-11-26T10:00:00.000Z",
    ...overrides,
});

const draw = (
    card: ReturnType<typeof runCard>,
    {
        canTrigger = true,
        executor = "fake",
    }: { canTrigger?: boolean; executor?: "fake" | null } = {}
) => {
    const onCommand = vi.fn();
    render(
        <CardRunControls
            board={runBoard({ executor })}
            boardsDictionary={boardsDictionary}
            canTrigger={canTrigger}
            card={card}
            onCommand={onCommand}
        />
    );
    return { onCommand };
};

const buttonNames = () =>
    screen.queryAllByRole("button").map((button) => button.textContent);

afterEach(cleanup);

describe("CardRunControls", () => {
    it("offers to stop a running card, naming the card for screen readers", () => {
        const card = runCard("live", { state: "running", activeRunId: "r1" });
        const { onCommand } = draw(card);

        expect(buttonNames()).toEqual(["Parar"]);
        fireEvent.click(
            screen.getByRole("button", { name: "Parar: Título live" })
        );
        expect(onCommand).toHaveBeenCalledWith(card, "stop");
    });

    it("offers to run a failed card again, with the timeout as the reason", () => {
        const card = runCard("late", {
            state: "failed",
            lastRun: lastRun({ endReason: "timeout" }),
        });
        const { onCommand } = draw(card);

        expect(
            screen.getByText("O agente não respondeu em 45 min.")
        ).toBeTruthy();
        expect(screen.getByText("Falhou")).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", { name: "Rodar de novo: Título late" })
        );
        expect(onCommand).toHaveBeenCalledWith(card, "rerun");
    });

    it("offers approval when the previous stage is done and the board asks first", () => {
        const card = runCard("plan", {
            stageKey: "develop",
            lastRun: lastRun({ outcome: "success" }),
        });
        draw(card);

        expect(
            screen.getByText("Plano pronto · aguarda sua aprovação")
        ).toBeTruthy();
        expect(buttonNames()).toEqual(["Aprovar e seguir"]);
    });

    it("shows the rework loop out of the board's limit", () => {
        draw(
            runCard("loop", {
                stageKey: "develop",
                state: "running",
                activeRunId: "r2",
                reworkLoops: 1,
            })
        );

        expect(screen.getByText("Volta 1 de 2")).toBeTruthy();
    });

    it("shows the automatic retry only while the new run is live", () => {
        draw(
            runCard("again", {
                state: "queued",
                activeRunId: "r2",
                retries: 1,
            })
        );
        expect(screen.getByText("Tentativa 2 de 3")).toBeTruthy();

        cleanup();
        draw(runCard("done", { state: "failed", retries: 1 }));
        expect(screen.queryByText("Tentativa 2 de 3")).toBeNull();
    });

    it("shows no button to a viewer nor without an executor, but keeps the state", () => {
        const failed = runCard("x", { state: "failed" });
        draw(failed, { canTrigger: false });
        expect(buttonNames()).toEqual([]);
        expect(screen.getByText("Falhou")).toBeTruthy();

        cleanup();
        draw(failed, { executor: null });
        expect(buttonNames()).toEqual([]);
    });
});

describe("cardRunReason", () => {
    const reasonOf = (card: ReturnType<typeof runCard>) =>
        cardRunReason(card, RUN_CONFIG, boardsDictionary);

    it("names the column a run refused for lack of credential", () => {
        const column = RUN_CONFIG.stages.find(
            (stage) => stage.key === "analyze"
        )?.column;
        expect(
            reasonOf(
                runCard("c", {
                    state: "failed",
                    lastRun: lastRun({ endReason: "no_credential" }),
                })
            )
        ).toBe(
            `Você não tem credencial que sirva a ${column}. Veja Minhas credenciais.`
        );
    });

    it("names the column whose scheduled task refused or hit the hourly limit", () => {
        const column = RUN_CONFIG.stages.find(
            (stage) => stage.key === "analyze"
        )?.column;
        const reason = (
            endReason: "cloud_unauthorized" | "cloud_rate_limited"
        ) =>
            reasonOf(
                runCard("c", {
                    state: "failed",
                    lastRun: lastRun({ endReason }),
                })
            );

        expect(reason("cloud_unauthorized")).toBe(
            `A tarefa agendada de ${column} recusou o disparo. Troque o token em Minhas credenciais.`
        );
        expect(reason("cloud_rate_limited")).toBe(
            `A tarefa agendada de ${column} passou do limite de disparos por hora. Rode de novo mais tarde.`
        );
    });

    it("names the turn limit of the board", () => {
        expect(
            reasonOf(
                runCard("t", {
                    state: "failed",
                    lastRun: lastRun({ endReason: "turn_limit" }),
                })
            )
        ).toBe(
            `A sessão passou do limite de ${RUN_CONFIG.limits.maxTurnsPerStage} turnos.`
        );
    });

    it("explains a stopped run and a dispatch that failed", () => {
        expect(
            reasonOf(
                runCard("s", {
                    lastRun: lastRun({
                        status: "stopped",
                        outcome: null,
                        endReason: "stopped",
                        stoppedByLogin: "octo",
                    }),
                })
            )
        ).toBe("Parado por octo.");
        expect(
            reasonOf(
                runCard("d", {
                    state: "failed",
                    lastRun: lastRun({ endReason: "dispatch_failed" }),
                })
            )
        ).toBe("Não foi possível iniciar a etapa.");
    });

    it("asks to update an outdated runner", () => {
        expect(
            reasonOf(
                runCard("o", {
                    state: "failed",
                    lastRun: lastRun({ endReason: "runner_outdated" }),
                })
            )
        ).toBe(boardsDictionary.board.card.runReason.runnerOutdated);
    });

    it("says the runner stopped responding when it lost the stage", () => {
        expect(
            reasonOf(
                runCard("l", {
                    state: "failed",
                    lastRun: lastRun({ endReason: "runner_lost" }),
                })
            )
        ).toBe(boardsDictionary.board.card.runReason.runnerLost);
    });

    it("shows the first line of the agent's report when the agent failed", () => {
        expect(
            reasonOf(
                runCard("r", {
                    state: "failed",
                    lastRun: lastRun({
                        summary:
                            "### /develop — os testes da API falharam\n\n**O que foi feito:** x",
                    }),
                })
            )
        ).toBe("/develop — os testes da API falharam");
    });

    it("says nothing while a run is live or when the agent failed without a report", () => {
        expect(
            reasonOf(
                runCard("l", {
                    state: "running",
                    activeRunId: "r2",
                    lastRun: lastRun({ endReason: "timeout" }),
                })
            )
        ).toBeNull();
        expect(
            reasonOf(runCard("a", { state: "failed", lastRun: lastRun() }))
        ).toBeNull();
    });
});
