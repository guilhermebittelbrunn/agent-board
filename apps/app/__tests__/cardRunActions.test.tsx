import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardLastRun } from "@repo/kanban-contract";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardRunControls } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardRunControls";
import { cardRunReason } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardRunReason";
import { RUN_CONFIG, runBoard, runCard } from "./runCardFixtures";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({ useBoardDispatchPause: () => null })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const TWO_HOURS_MS = 7_200_000;
const ONE_MINUTE_MS = 60_000;
const SEVENTY_TWO_HOURS_MS = 259_200_000;
const CONTINUE_ARIA = /Continuar de onde parou/;
const RERUN_ARIA = /Rodar de novo/;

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

    it("offers Rodar agora and Cancelar espera while the usage limit wait lasts", () => {
        const card = runCard("limit", {
            state: "queued",
            activeRunId: "r2",
            activeRun: {
                id: "r2",
                phase: "waiting_runner",
                runnerName: null,
                claimedAt: null,
                startedAt: null,
                notBefore: new Date(Date.now() + TWO_HOURS_MS).toISOString(),
                waitsForUsageLimit: true,
            },
        });
        const { onCommand } = draw(card);

        expect(buttonNames()).toEqual(["Rodar agora", "Cancelar espera"]);
        fireEvent.click(
            screen.getByRole("button", { name: "Rodar agora: Título limit" })
        );
        expect(onCommand).toHaveBeenLastCalledWith(card, "run_now");
        fireEvent.click(
            screen.getByRole("button", {
                name: "Cancelar espera: Título limit",
            })
        );
        expect(onCommand).toHaveBeenLastCalledWith(card, "stop");
    });

    it("keeps Parar alone on a plain retry wait", () => {
        draw(
            runCard("retry", {
                state: "queued",
                activeRunId: "r2",
                activeRun: {
                    id: "r2",
                    phase: "queued",
                    runnerName: null,
                    claimedAt: null,
                    startedAt: null,
                    notBefore: new Date(
                        Date.now() + ONE_MINUTE_MS
                    ).toISOString(),
                },
            })
        );

        expect(buttonNames()).toEqual(["Parar"]);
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

describe("cardRunReason on a usage limit", () => {
    it("says the limit did not come back after the wait", () => {
        const card = runCard("limit", {
            state: "failed",
            lastRun: lastRun({ endReason: "usage_limited" }),
        });

        expect(cardRunReason(card, RUN_CONFIG, boardsDictionary)).toBe(
            "O limite de uso do Claude não voltou depois da espera. Rode de novo quando ele voltar."
        );
    });

    it("says the runner's machine does not run the sandbox the board asks for", () => {
        const card = runCard("sandbox", {
            state: "failed",
            lastRun: lastRun({ endReason: "sandbox_unavailable" }),
        });

        expect(cardRunReason(card, RUN_CONFIG, boardsDictionary)).toBe(
            "Esta máquina não roda o sandbox que o board pede. O motivo está na linha do tempo do card."
        );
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
        ).toBe(`Você não tem credencial que sirva a ${column}.`);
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
            `A tarefa agendada de ${column} recusou o disparo. Troque o token dela.`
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

describe("Continuar", () => {
    const KEPT_AT_MS = Date.now() - ONE_MINUTE_MS;
    const WINDOW_MS = SEVENTY_TWO_HOURS_MS;
    const turnLimitCard = (
        continuation: CardLastRun["continuation"],
        id = "turns"
    ) =>
        runCard(id, {
            state: "failed",
            lastRun: lastRun({ endReason: "turn_limit", continuation }),
        });
    const kept = (overrides = {}) => ({
        runnerName: "mac-mini",
        ownerLogin: "ana",
        keptAt: new Date(KEPT_AT_MS).toISOString(),
        continuations: 0,
        ...overrides,
    });

    it("sits before Rodar de novo and sends the continue command", () => {
        const card = turnLimitCard(kept());
        const { onCommand } = draw(card);

        expect(buttonNames()).toEqual(["Continuar", "Rodar de novo"]);
        fireEvent.click(
            screen.getByRole("button", {
                name: "Continuar de onde parou: Título turns",
            })
        );
        expect(onCommand).toHaveBeenCalledWith(card, "continue");
    });

    it("stays hidden without a kept session and for a reader", () => {
        draw(turnLimitCard(null));
        expect(buttonNames()).toEqual(["Rodar de novo"]);

        cleanup();
        draw(turnLimitCard(kept()), { canTrigger: false });
        expect(buttonNames()).toEqual([]);
    });

    it("is disabled after one continuation and after the window, leaving Rodar de novo on", () => {
        for (const continuation of [
            kept({ continuations: 1 }),
            kept({ keptAt: new Date(Date.now() - WINDOW_MS).toISOString() }),
        ]) {
            cleanup();
            draw(turnLimitCard(continuation));
            const button = screen.getByRole("button", {
                name: CONTINUE_ARIA,
            }) as HTMLButtonElement;
            expect(button.disabled).toBe(true);
            expect(
                (
                    screen.getByRole("button", {
                        name: RERUN_ARIA,
                    }) as HTMLButtonElement
                ).disabled
            ).toBe(false);
        }
    });

    it("explains each case on the reason line", () => {
        const reasonOf = (card: ReturnType<typeof runCard>) =>
            cardRunReason(card, RUN_CONFIG, boardsDictionary) ?? "";

        expect(reasonOf(turnLimitCard(kept()))).toContain(
            "Continuar retoma a sessão no runner mac-mini, de ana."
        );
        expect(reasonOf(turnLimitCard(kept({ continuations: 1 })))).toContain(
            "Esta etapa já continuou uma vez."
        );
        expect(
            reasonOf(
                turnLimitCard(
                    kept({
                        keptAt: new Date(Date.now() - WINDOW_MS).toISOString(),
                    })
                )
            )
        ).toContain("depois de 72 h");
        expect(reasonOf(turnLimitCard(null))).not.toContain("Continuar");
    });
});

describe("the failure notice", () => {
    const failed = (overrides: Partial<CardLastRun>, id = "x") =>
        runCard(id, {
            state: "failed",
            lastRun: lastRun({
                executor: "local",
                finishedAt: new Date().toISOString(),
                triggeredBy: { userId: "u1", login: "ana" },
                ...overrides,
            }),
        });
    const notice = (
        card: ReturnType<typeof runCard>,
        props: { currentUserId?: string; canTrigger?: boolean } = {}
    ) => {
        cleanup();
        render(
            <CardRunControls
                board={runBoard()}
                boardsDictionary={boardsDictionary}
                canTrigger={props.canTrigger ?? true}
                card={card}
                currentUserId={props.currentUserId ?? "u1"}
                onCommand={vi.fn()}
            />
        );
    };
    const controls = () =>
        Array.from(
            document.querySelector("[data-run-controls]")?.children ?? []
        ).map((control) => control.textContent);
    const hrefOf = (name: string) =>
        screen.getByRole("link", { name }).getAttribute("href");

    it("leads to the screen that fixes the failure, ahead of Rodar de novo", () => {
        notice(failed({ endReason: "runner_outdated" }));

        expect(screen.getByText("Runner desatualizado")).toBeTruthy();
        expect(controls()).toEqual(["Ver meus runners", "Rodar de novo"]);
        expect(hrefOf("Ver meus runners: Título x")).toBe(
            "/pt-br/boards/b/settings?section=runners"
        );

        notice(failed({ endReason: "no_credential" }));
        expect(hrefOf("Ver tarefas agendadas: Título x")).toBe(
            "/pt-br/boards/b/settings?section=scheduled"
        );

        notice(failed({ endReason: "sandbox_unavailable" }));
        expect(hrefOf("Ver configuração do board: Título x")).toBe(
            "/pt-br/boards/b/settings?section=stages"
        );
    });

    it("links a failure of the agent to the log of that run", () => {
        notice(failed({ cliError: "surprise_code" }));

        expect(screen.getByText("Erro do Claude Code")).toBeTruthy();
        expect(
            screen.getByText(
                "O Claude Code encerrou a sessão com o erro surprise_code. Veja o registro antes de rodar de novo."
            )
        ).toBeTruthy();
        expect(hrefOf("Ver registro da sessão: Título x")).toBe(
            "/pt-br/boards/b/cards/x?run=r1"
        );
    });

    it("puts a suggested command first", () => {
        notice(
            failed({
                endReason: "turn_limit",
                continuation: {
                    runnerName: "mac-mini",
                    ownerLogin: "ana",
                    keptAt: new Date().toISOString(),
                    continuations: 0,
                },
            })
        );
        expect(controls()).toEqual(["Continuar", "Rodar de novo"]);
    });

    it("names who triggered instead of offering their runner to someone else", () => {
        notice(failed({ endReason: "no_runner" }), { currentUserId: "u2" });

        expect(
            screen.getByText(
                "Quem disparou foi ana. O ajuste é no runner ou na credencial dessa pessoa."
            )
        ).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
        expect(controls()).toEqual(["Rodar de novo"]);
    });

    it("shows a reader the cause and the log, without run buttons", () => {
        notice(failed({}), { canTrigger: false });

        expect(screen.getByText("Etapa terminou em falha")).toBeTruthy();
        expect(controls()).toEqual(["Ver registro da sessão"]);
    });
});
