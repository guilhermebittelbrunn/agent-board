import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardActiveRun, CardLastRun } from "@repo/kanban-contract";
import type { RunnerDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const { listRunnersMock, boardPause } = vi.hoisted(() => ({
    listRunnersMock: vi.fn(),
    boardPause: { current: null as unknown },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({ useBoardDispatchPause: () => boardPause.current })
);

vi.mock("@/shared/hooks/useListRunners", () => ({
    useListRunners: (options: unknown) => listRunnersMock(options),
}));

const { cardTurnStatus, retryWhen } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardTurnStatus"
);
const { nextStepOf } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/nextStepOf"
);
const { CardNextStep } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardNextStep"
);
const { CardTurnBadge } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTurnBadge"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const RUNNING_SENTENCE = /O runner mac-studio está rodando Análise/;
const TWO_HOURS_MS = 7_200_000;
const TWO_MINUTES_MS = 120_000;
const USAGE_LIMIT_BADGE = /^Limite do Claude · volta às \d{1,2}:\d{2}/;
const RETRY_BADGE = /^Nova tentativa em/;
const NOW = Date.parse("2026-11-30T12:00:00.000Z");

const activeRun = (overrides: Partial<CardActiveRun> = {}): CardActiveRun => ({
    id: "r1",
    phase: "running",
    runnerName: "mac-studio",
    claimedAt: "2026-11-30T11:59:00.000Z",
    startedAt: "2026-11-30T11:58:00.000Z",
    notBefore: null,
    ...overrides,
});

const lastRun = (overrides: Partial<CardLastRun> = {}): CardLastRun => ({
    id: "r0",
    stageKey: "analyze",
    status: "finished",
    outcome: "failed",
    endReason: "agent",
    stoppedByLogin: null,
    finishedAt: "2026-11-30T11:00:00.000Z",
    ...overrides,
});

const openPullRequestCard = (
    pullRequest: Partial<
        NonNullable<ReturnType<typeof runCard>["pullRequest"]>
    > = {}
) =>
    runCard("pr", {
        stageKey: "develop",
        pullRequest: {
            state: "open",
            headSha: "sha-1",
            checksEscalatedSha: null,
            checksSummary: "pending",
            mergeability: "blocked",
            ...pullRequest,
        } as ReturnType<typeof runCard>["pullRequest"],
    });

const discarding = (pending = true) => ({
    reason: "Ideia fora do foco",
    stageKey: "test",
    by: { kind: "person" as const, userId: "u1", login: "qa-discard" },
    at: "2026-12-08T10:00:00.000Z",
    pending,
    recorded: pending ? null : true,
});

const live = (run: Partial<CardActiveRun>) =>
    runCard("live", {
        state: "running",
        activeRunId: "r1",
        activeRun: activeRun(run),
    });

function runner(overrides: Partial<RunnerDTO> = {}): RunnerDTO {
    return {
        id: "x",
        name: "mac-studio",
        online: true,
        lastSeenAt: "2026-11-30T12:00:00.000Z",
        createdAt: "2026-11-01T12:00:00.000Z",
        tokenLast4: "abcd",
        version: "1.4.0",
        kinds: ["card", "discovery"],
        health: null,
        slots: 1,
        currentRuns: [],
        ...overrides,
    };
}

function stepFor(
    card: ReturnType<typeof runCard>,
    availability: Parameters<typeof nextStepOf>[0]["availability"] = null
) {
    return nextStepOf(
        {
            card,
            status: cardTurnStatus(card, NOW),
            config: RUN_CONFIG,
            availability,
            formatDateTime: (instant) => `em ${instant}`,
        },
        boardsDictionary
    );
}

beforeEach(() => {
    listRunnersMock.mockReset();
    boardPause.current = null;
});
afterEach(cleanup);

const PAUSED = { dispatchPaused: true };
const FUTURE_NOT_BEFORE = "2026-11-30T12:30:00.000Z";

describe("cardTurnStatus with the board paused", () => {
    it.each([
        ["a queued run", { phase: "queued" as const, runnerName: null }],
        [
            "a retry still waiting",
            {
                phase: "queued" as const,
                runnerName: null,
                notBefore: FUTURE_NOT_BEFORE,
            },
        ],
        [
            "a usage limit wait",
            {
                phase: "queued" as const,
                runnerName: null,
                notBefore: FUTURE_NOT_BEFORE,
                waitsForUsageLimit: true,
            },
        ],
    ])("shows %s as paused", (_label, run) => {
        expect(cardTurnStatus(live(run), NOW, PAUSED)).toEqual({
            kind: "dispatch_paused",
        });
    });

    it("keeps the state of a run that already left the queue", () => {
        expect(
            cardTurnStatus(
                live({ phase: "waiting_runner", runnerName: null }),
                NOW,
                PAUSED
            )
        ).toEqual({ kind: "waiting_runner" });
        expect(cardTurnStatus(live({}), NOW, PAUSED)).toEqual({
            kind: "running",
            runnerName: "mac-studio",
        });
    });

    it("keeps the queued state when the board is not paused", () => {
        expect(
            cardTurnStatus(live({ phase: "queued", runnerName: null }), NOW, {
                dispatchPaused: false,
            })
        ).toEqual({ kind: "queued" });
    });

    it("tells the column starts when someone resumes", () => {
        const card = live({ phase: "queued", runnerName: null });
        const step = nextStepOf(
            {
                card,
                status: cardTurnStatus(card, NOW, PAUSED),
                config: RUN_CONFIG,
                availability: null,
                formatDateTime: (instant) => instant,
            },
            boardsDictionary
        );

        expect(step).toEqual({
            tone: "waiting",
            needsRunner: false,
            message:
                "Os disparos deste board estão pausados. Análise começa quando alguém retomar.",
        });
    });
});

describe("cardTurnStatus", () => {
    it("is the runner's turn once a runner claimed the run", () => {
        expect(cardTurnStatus(live({}), NOW)).toEqual({
            kind: "running",
            runnerName: "mac-studio",
        });
    });

    it("waits for a runner while the run is started but unclaimed", () => {
        expect(
            cardTurnStatus(
                live({ phase: "waiting_runner", runnerName: null }),
                NOW
            )
        ).toEqual({ kind: "waiting_runner" });
    });

    it("counts down to a retry that has not started yet", () => {
        expect(
            cardTurnStatus(
                live({
                    phase: "queued",
                    runnerName: null,
                    notBefore: "2026-11-30T12:00:30.000Z",
                }),
                NOW
            )
        ).toEqual({ kind: "retry", inMs: 30_000 });
    });

    it("tells a usage limit wait from a retry", () => {
        const resumeAt = "2026-11-30T14:00:00.000Z";
        const waiting = live({
            phase: "waiting_runner",
            runnerName: null,
            notBefore: resumeAt,
            waitsForUsageLimit: true,
        });

        expect(cardTurnStatus(waiting, NOW)).toEqual({
            kind: "usage_limit",
            resumeAt,
        });
        expect(
            cardTurnStatus(
                live({
                    phase: "waiting_runner",
                    runnerName: null,
                    notBefore: resumeAt,
                }),
                NOW
            ).kind
        ).toBe("retry");
    });

    it("waits for a runner once the usage limit wait has passed", () => {
        expect(
            cardTurnStatus(
                live({
                    phase: "waiting_runner",
                    runnerName: null,
                    notBefore: "2026-11-30T11:00:00.000Z",
                    waitsForUsageLimit: true,
                }),
                NOW
            ).kind
        ).toBe("waiting_runner");
    });

    it("waits for a runner once the retry time has passed", () => {
        expect(
            cardTurnStatus(
                live({
                    phase: "queued",
                    runnerName: null,
                    notBefore: "2026-11-30T11:59:00.000Z",
                }),
                NOW
            ).kind
        ).toBe("waiting_runner");
    });

    it("reads a run queued for a column slot as queued", () => {
        expect(
            cardTurnStatus(live({ phase: "queued", runnerName: null }), NOW)
                .kind
        ).toBe("queued");
    });

    it("is your turn to answer, approve or merge, and a failure stays a failure", () => {
        expect(
            cardTurnStatus(
                runCard("ask", {
                    state: "waiting_input",
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        count: 1,
                    },
                }),
                NOW
            )
        ).toEqual({ kind: "your_turn", reason: "answer" });
        expect(
            cardTurnStatus(
                runCard("plan", {
                    stageKey: "develop",
                    lastRun: lastRun({ outcome: "success" }),
                }),
                NOW
            )
        ).toEqual({ kind: "your_turn", reason: "approve" });
        expect(
            cardTurnStatus(
                runCard("broke", { state: "failed", lastRun: lastRun() }),
                NOW
            )
        ).toEqual({ kind: "failed" });
    });

    it("tells a card that waits after the automatic checks fixes from one that waits for a rerun", () => {
        const waiting = (checksEscalatedSha: string | null) =>
            runCard("ci", {
                state: "waiting_input",
                pullRequest: {
                    headSha: "sha-1",
                    checksEscalatedSha,
                } as ReturnType<typeof runCard>["pullRequest"],
            });

        expect(cardTurnStatus(waiting("sha-1"), NOW)).toEqual({
            kind: "your_turn",
            reason: "checks",
        });
        expect(cardTurnStatus(waiting("sha-0"), NOW)).toEqual({
            kind: "your_turn",
            reason: "rerun",
        });
        expect(cardTurnStatus(waiting(null), NOW)).toEqual({
            kind: "your_turn",
            reason: "rerun",
        });
    });

    it("is your turn to merge a pull request without checks only when they are optional", () => {
        const card = openPullRequestCard({
            draft: false,
            mergeability: "clean",
            checks: [],
        });
        expect(cardTurnStatus(card, NOW).kind).toBe("pull_request_open");
        expect(cardTurnStatus(card, NOW, { requireChecks: false })).toEqual({
            kind: "your_turn",
            reason: "merge",
        });
    });

    it("waits on an open pull request that cannot be merged yet", () => {
        expect(cardTurnStatus(openPullRequestCard(), NOW)).toEqual({
            kind: "pull_request_open",
        });
        expect(
            cardTurnStatus(openPullRequestCard({ state: "closed" }), NOW).kind
        ).toBe("none");
        expect(
            cardTurnStatus(
                { ...live({}), pullRequest: openPullRequestCard().pullRequest },
                NOW
            ).kind
        ).toBe("running");
    });

    it("has nothing pending on an idle card", () => {
        expect(cardTurnStatus(runCard("calm"), NOW)).toEqual({
            kind: "none",
            state: "idle",
        });
    });
});

describe("retryWhen", () => {
    it("says seconds under a minute and whole minutes rounded up after", () => {
        const halfMinute = 30_000;
        const underASecond = 400;
        const minuteAndHalf = 90_000;
        expect(retryWhen(halfMinute, boardsDictionary)).toBe("em 30 s");
        expect(retryWhen(underASecond, boardsDictionary)).toBe("em 1 s");
        expect(retryWhen(minuteAndHalf, boardsDictionary)).toBe("em 2 min");
    });
});

describe("nextStepOf", () => {
    it("explains that the checks still fail after the automatic fixes", () => {
        const step = stepFor(
            runCard("ci", {
                state: "waiting_input",
                pullRequest: {
                    headSha: "sha-1",
                    checksEscalatedSha: "sha-1",
                } as ReturnType<typeof runCard>["pullRequest"],
            })
        );

        expect(step.tone).toBe("you");
        expect(step.message).toBe(boardsDictionary.cardDetail.nextStep.checks);
    });

    it("names the runner and the column while it runs", () => {
        expect(stepFor(live({})).message).toBe(
            "O runner mac-studio está rodando Análise. Não precisa fazer nada: o card muda sozinho quando a etapa terminar."
        );
    });

    it("after an answer, says the runner picks the stage up", () => {
        const step = stepFor(
            live({ phase: "waiting_runner", runnerName: null }),
            { online: 1, busy: 0, tone: "free" }
        );
        expect(step.tone).toBe("waiting");
        expect(step.message).toBe(
            "Agora é com o runner: Análise começa quando um runner seu pegar a etapa, em até 2 minutos."
        );
        expect(step.needsRunner).toBe(false);
    });

    it("names the runner that kept the session, unless none is online", () => {
        const card = live({
            phase: "waiting_runner",
            runnerName: null,
            continuesOn: "mac-studio",
        });

        expect(
            stepFor(card, { online: 1, busy: 0, tone: "free" }).message
        ).toContain("Agora é com o runner mac-studio, que guardou a sessão");
        expect(
            stepFor(card, { online: 0, busy: 0, tone: "offline" }).message
        ).toContain("nenhum runner seu está online");
    });

    it("asks to start a runner when none of the person's is online", () => {
        const step = stepFor(
            live({ phase: "waiting_runner", runnerName: null }),
            { online: 0, busy: 0, tone: "offline" }
        );
        expect(step.needsRunner).toBe(true);
        expect(step.message).toContain("nenhum runner seu está online");
    });

    it("says the runners are busy when all of them are", () => {
        expect(
            stepFor(live({ phase: "waiting_runner", runnerName: null }), {
                online: 1,
                busy: 1,
                tone: "busy",
            }).message
        ).toContain("seus runners estão ocupados");
    });

    it("does not claim no runner is online before the list loads", () => {
        expect(
            stepFor(live({ phase: "waiting_runner", runnerName: null }), null)
                .needsRunner
        ).toBe(false);
    });

    it("tells when the retry comes back", () => {
        expect(
            stepFor(
                live({
                    phase: "queued",
                    runnerName: null,
                    notBefore: "2026-11-30T12:02:00.000Z",
                }),
                { online: 1, busy: 0, tone: "free" }
            ).message
        ).toBe(
            "Nova tentativa de Análise em 2 min. Um runner seu pega a etapa quando chegar a hora."
        );
    });

    it("says the usage limit is over, when the stage returns and that it is no attempt", () => {
        const waiting = live({
            phase: "waiting_runner",
            runnerName: null,
            notBefore: "2026-11-30T14:00:00.000Z",
            waitsForUsageLimit: true,
        });

        expect(
            stepFor(waiting, { online: 1, busy: 0, tone: "free" }).message
        ).toBe(
            "O limite de uso do Claude acabou. Análise roda de novo sozinha em em 2026-11-30T14:00:00.000Z, e isso não conta como tentativa. Se o limite já voltou, use Rodar agora."
        );
        const offline = stepFor(waiting, {
            online: 0,
            busy: 0,
            tone: "offline",
        });
        expect(offline.needsRunner).toBe(true);
        expect(offline.message).toContain("nenhum runner seu está online");
    });

    it("names the finished and the next column for an approval", () => {
        expect(
            stepFor(
                runCard("plan", {
                    stageKey: "develop",
                    lastRun: lastRun({ outcome: "success" }),
                })
            ).message
        ).toBe(
            "Sua vez: Análise terminou. Revise o resultado e aprove para seguir para Executando."
        );
    });

    it("says the open pull request waits for the checks and the merge", () => {
        const step = stepFor(openPullRequestCard());
        expect(step.tone).toBe("waiting");
        expect(step.message).toBe(
            boardsDictionary.cardDetail.nextStep.pullRequestOpen
        );
    });

    it("says the discard destination while the pull request of a discarding card is open", () => {
        const step = stepFor({
            ...openPullRequestCard(),
            discard: discarding(),
        });
        expect(step.tone).toBe("waiting");
        expect(step.message).toBe(
            boardsDictionary.cardDetail.nextStep.pullRequestOpenDiscard
        );
    });

    it("keeps the merge prompt, without a destination, for a discarding card with a ready pull request", () => {
        const step = stepFor({
            ...openPullRequestCard({
                mergeability: "clean",
                checks: [
                    {
                        app: "github-actions",
                        name: "CI",
                        conclusion: "success",
                        headSha: "sha-1",
                        at: "2026-12-08T10:00:00.000Z",
                    },
                ],
            }),
            discard: discarding(),
        });
        expect(step.message).toBe(boardsDictionary.cardDetail.nextStep.merge);
        expect(step.message).not.toContain("Concluído");
    });

    it("keeps the usual text when the discard is no longer pending", () => {
        expect(
            stepFor({ ...openPullRequestCard(), discard: discarding(false) })
                .message
        ).toBe(boardsDictionary.cardDetail.nextStep.pullRequestOpen);
    });

    it("says nothing is pending on an idle card", () => {
        expect(stepFor(runCard("calm")).message).toBe("Nada pendente agora.");
    });
});

describe("CardTurnBadge", () => {
    it("shows PR aberta with a dot on a card that waits on its pull request", () => {
        render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={openPullRequestCard()}
                requireChecks
            />
        );
        const badge = screen
            .getByText("PR aberta")
            .closest('[data-slot="badge"]');
        expect(badge?.getAttribute("data-card-turn")).toBe("pull_request_open");
        expect(badge?.querySelector("span[aria-hidden]")).not.toBeNull();
    });

    it("shows a dot on a stopped card too", () => {
        render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={runCard("calm")}
                requireChecks
            />
        );
        const badge = screen.getByText("Parado");
        expect(badge.querySelector("span[aria-hidden]")).not.toBeNull();
    });

    it("shows the runner on a running card", () => {
        render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={live({})}
                requireChecks
            />
        );
        expect(screen.getByText("Rodando em mac-studio")).toBeTruthy();
    });

    it("shows a card waiting for a runner without the running pulse", () => {
        const { container } = render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={live({ phase: "waiting_runner", runnerName: null })}
                requireChecks
            />
        );
        expect(screen.getByText("Esperando runner")).toBeTruthy();
        expect(
            container.querySelector(".motion-safe\\:animate-pulse")
        ).toBeNull();
    });

    it("shows the hour a usage limit wait ends", () => {
        const inTwoHours = new Date(Date.now() + TWO_HOURS_MS).toISOString();
        render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={live({
                    phase: "waiting_runner",
                    runnerName: null,
                    notBefore: inTwoHours,
                    waitsForUsageLimit: true,
                })}
                requireChecks
            />
        );
        expect(screen.getByText(USAGE_LIMIT_BADGE)).toBeTruthy();
    });

    it("keeps Nova tentativa for a plain retry", () => {
        const inTwoMinutes = new Date(
            Date.now() + TWO_MINUTES_MS
        ).toISOString();
        render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={live({
                    phase: "queued",
                    runnerName: null,
                    notBefore: inTwoMinutes,
                })}
                requireChecks
            />
        );
        expect(screen.getByText(RETRY_BADGE)).toBeTruthy();
    });

    it("shows Board pausado on a queued card while the board is paused", () => {
        boardPause.current = {
            pausedAt: "2026-12-03T13:20:00.000Z",
            pausedBy: { userId: "u1", login: "octo" },
        };
        const { container } = render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={live({ phase: "queued", runnerName: null })}
                requireChecks
            />
        );

        expect(screen.getByText("Board pausado")).toBeTruthy();
        expect(
            container.querySelector('[data-card-turn="dispatch_paused"]')
        ).not.toBeNull();
    });

    it("shows Sua vez on a card with a question", () => {
        render(
            <CardTurnBadge
                boardsDictionary={boardsDictionary}
                card={runCard("ask", {
                    state: "waiting_input",
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        count: 1,
                    },
                })}
                requireChecks
            />
        );
        expect(screen.getByText("Sua vez")).toBeTruthy();
    });
});

describe("CardNextStep", () => {
    it("shows the start command and the credentials link with no runner online", () => {
        listRunnersMock.mockReturnValue({
            data: [runner({ online: false })],
            isSuccess: true,
            refetch: vi.fn(),
        });
        render(
            <CardNextStep
                boardsDictionary={boardsDictionary}
                card={live({ phase: "waiting_runner", runnerName: null })}
                config={RUN_CONFIG}
                credentialsHref="/pt-br/boards/b/credentials"
            />
        );

        expect(
            screen.getByRole("region", { name: "O que acontece agora" })
        ).toBeTruthy();
        expect(screen.getByText("agent-board-runner start")).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "Runners deste board" })
                .getAttribute("href")
        ).toBe("/pt-br/boards/b/credentials");
    });

    it("leaves the command out while a runner is on the stage", () => {
        listRunnersMock.mockReturnValue({
            data: [runner()],
            isSuccess: true,
            refetch: vi.fn(),
        });
        render(
            <CardNextStep
                boardsDictionary={boardsDictionary}
                card={live({})}
                config={RUN_CONFIG}
                credentialsHref="/pt-br/boards/b/credentials"
            />
        );

        expect(screen.queryByText("agent-board-runner start")).toBeNull();
        expect(screen.getByText(RUNNING_SENTENCE)).toBeTruthy();
    });

    it("polls the runners while waiting for one and refetches when the run changes", () => {
        const refetch = vi.fn();
        listRunnersMock.mockReturnValue({
            data: [runner({ currentRuns: [] })],
            isSuccess: true,
            refetch,
        });
        const view = render(
            <CardNextStep
                boardsDictionary={boardsDictionary}
                card={live({ phase: "waiting_runner", runnerName: null })}
                config={RUN_CONFIG}
                credentialsHref="/pt-br/boards/b/credentials"
            />
        );

        expect(listRunnersMock).toHaveBeenLastCalledWith({
            poll: true,
            intervalMs: 15_000,
        });
        const callsWhileWaiting = refetch.mock.calls.length;

        view.rerender(
            <CardNextStep
                boardsDictionary={boardsDictionary}
                card={live({})}
                config={RUN_CONFIG}
                credentialsHref="/pt-br/boards/b/credentials"
            />
        );

        expect(listRunnersMock).toHaveBeenLastCalledWith({
            poll: false,
            intervalMs: 15_000,
        });
        expect(refetch.mock.calls.length).toBeGreaterThan(callsWhileWaiting);
    });

    it("does not refetch the runners on mount or when the run and the turn stay the same", () => {
        const refetch = vi.fn();
        listRunnersMock.mockReturnValue({
            data: [runner()],
            isSuccess: true,
            refetch,
        });
        const draw = (card: ReturnType<typeof live>) => (
            <CardNextStep
                boardsDictionary={boardsDictionary}
                card={card}
                config={RUN_CONFIG}
                credentialsHref="/pt-br/boards/b/credentials"
            />
        );
        const view = render(draw(live({})));
        view.rerender(draw(live({})));
        cleanup();
        render(draw(live({})));

        expect(refetch).not.toHaveBeenCalled();
    });
});

describe("requested changes on the pull request", () => {
    const asked = (
        card: Partial<ReturnType<typeof runCard>> = {},
        pullRequest: Parameters<typeof openPullRequestCard>[0] = {}
    ) => ({
        ...openPullRequestCard({
            reviewsSummary: "changes_requested",
            ...pullRequest,
        }),
        ...card,
    });

    it("says it is your turn and points at the review, not at the merge", () => {
        expect(stepFor(asked()).message).toBe(
            boardsDictionary.cardDetail.nextStep.review
        );
    });

    it("wins over checks the board gave up on", () => {
        const card = asked(
            { state: "waiting_input" },
            { checksEscalatedSha: "sha-1" }
        );

        expect(cardTurnStatus(card, NOW)).toEqual({
            kind: "your_turn",
            reason: "review",
        });
    });

    it.each([
        [
            "a question",
            {
                state: "waiting_input" as const,
                pendingAsk: { eventId: "e1", stageKey: "develop", count: 1 },
            },
            { kind: "your_turn", reason: "answer" },
        ],
        ["a failure", { state: "failed" as const }, { kind: "failed" }],
        [
            "an approval",
            { lastRun: lastRun({ outcome: "success" }) },
            { kind: "your_turn", reason: "approve" },
        ],
        [
            "a stage waiting for a person",
            { state: "waiting_input" as const },
            { kind: "your_turn", reason: "rerun" },
        ],
    ])("yields to %s", (_name, overrides, status) => {
        expect(cardTurnStatus(asked(overrides), NOW)).toEqual(status);
    });
});
