/** biome-ignore-all lint/style/noMagicNumbers: minutes of the estimate fixtures; naming each one would hide what the case proves. */
import type { BoardRole, StageDurationEstimate } from "@repo/kanban-contract";
import type { CycleDetailDTO, CycleDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const BOARD_ID = "b";
const CYCLE_ID = "c1";

const {
    state,
    stopMock,
    pauseMock,
    resumeMock,
    reviewMock,
    queueMock,
    successAlertMock,
} = vi.hoisted(() => ({
    state: {
        role: "operator" as BoardRole,
        detail: null as CycleDetailDTO | null,
        estimates: undefined as { stages: StageDurationEstimate[] } | undefined,
        queuePending: false,
    },
    stopMock: vi.fn(),
    pauseMock: vi.fn(),
    resumeMock: vi.fn(),
    reviewMock: vi.fn(),
    queueMock: vi.fn(),
    successAlertMock: vi.fn(),
}));

vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: vi.fn(),
    }),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br", id: BOARD_ID, cycleId: CYCLE_ID }),
}));
vi.mock("@/shared/components/ui/Header", () => ({ Header: () => null }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({
            data: {
                id: BOARD_ID,
                name: "sample-app",
                repository: { owner: "acme", name: "sample-app" },
                config: RUN_CONFIG,
                access: {
                    role: state.role,
                    githubRole: "admin",
                    effectiveRole: state.role,
                    checkedAt: null,
                },
            },
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardCycleById",
    () => ({
        useFindBoardCycleById: () => ({
            data: state.detail,
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardStageEstimates",
    () => ({
        useFindBoardStageEstimates: () => ({ data: state.estimates }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            markInfraPendingMutation: { isPending: false, mutate: vi.fn() },
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCycleCrud",
    () => ({
        useBoardCycleCrud: () => ({
            editCycleQueueMutation: {
                isPending: state.queuePending,
                mutate: queueMock,
            },
            stopCycleMutation: { isPending: false, mutate: stopMock },
            pauseCycleMutation: { isPending: false, mutate: pauseMock },
            resumeCycleMutation: { isPending: false, mutate: resumeMock },
            reviewDecisionMutation: {
                isPending: false,
                mutate: reviewMock,
                mutateAsync: reviewMock,
            },
        }),
    })
);

const { CycleDetailClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/[cycleId]/CycleDetailClient"
);

const cycle = (overrides: Partial<CycleDTO>): CycleDTO => ({
    id: CYCLE_ID,
    boardId: BOARD_ID,
    status: "running",
    endReason: null,
    origin: "manual",
    options: {
        until: "pull_request",
        concurrency: 1,
        onFailure: "skip",
        requestedExecutor: "auto",
    },
    executorPlan: [],
    items: [
        {
            slug: "alpha",
            title: "Título alpha",
            status: "running",
            code: null,
            startedAt: "2026-11-27T10:00:00.000Z",
            endedAt: null,
            contendsOn: [],
            removedByLogin: null,
        },
    ],
    startedByLogin: "qa-owner",
    stoppedByLogin: null,
    pausedAt: null,
    pausedByLogin: null,
    startedAt: "2026-11-27T10:00:00.000Z",
    finishedAt: null,
    createdAt: "2026-11-27T10:00:00.000Z",
    updatedAt: "2026-11-27T10:00:00.000Z",
    ...overrides,
});

const detailOf = (overrides: Partial<CycleDTO> = {}): CycleDetailDTO => ({
    cycle: cycle(overrides),
    cards: [runCard("alpha", { stageKey: "develop", cycleId: CYCLE_ID })],
    decisions: [
        {
            eventId: "e1",
            index: 0,
            review: null,
            slug: "alpha",
            stageKey: "analyze",
            at: "2026-11-27T10:01:00.000Z",
            decision: "Nome da coleção no singular",
            rule: "repo_pattern",
            product: false,
        },
        {
            eventId: "e2",
            index: 0,
            review: null,
            slug: "alpha",
            stageKey: "analyze",
            at: "2026-11-27T10:02:00.000Z",
            decision: "Rótulo do botão em português",
            rule: "least_impact",
            product: true,
        },
    ],
    infraPending: [],
    activity: [],
    queueChanges: [],
});

const FORECAST = /Previsão de término: (entre .+ e .+|por volta de .+)/;
const FORECAST_HINT = /uma tarefa depois da outra/;
const MIN = 60_000;

const SHARED_FILES = /mexem nos mesmos arquivos/;
const BETA_ROW = /Título beta/;

describe("tela do ciclo", () => {
    beforeEach(() => {
        state.role = "operator";
        state.queuePending = false;
        state.detail = detailOf();
        state.estimates = undefined;
        stopMock.mockReset();
        pauseMock.mockReset();
        resumeMock.mockReset();
        reviewMock.mockReset();
        queueMock.mockReset();
        successAlertMock.mockReset();
    });
    afterEach(cleanup);

    it("mostra o andamento e separa a decisão de produto em Para revisar", () => {
        render(<CycleDetailClient />);

        expect(screen.getByRole("table")).toBeTruthy();
        const decisionsTab = screen.getByRole("tab", { name: "Decisões (2)" });
        expect(decisionsTab.getAttribute("aria-selected")).toBe("true");
        expect(screen.getByText("Nome da coleção no singular")).toBeTruthy();
        expect(screen.getByText("Rótulo do botão em português")).toBeTruthy();

        fireEvent.mouseDown(
            screen.getByRole("tab", { name: "Para revisar (1)" }),
            { button: 0 }
        );

        expect(screen.queryByText("Nome da coleção no singular")).toBeNull();
        expect(screen.getByText("Rótulo do botão em português")).toBeTruthy();
    });

    it("mostra a escolha do ciclo, sem lista de etapas quando é Automático", () => {
        render(<CycleDetailClient />);

        expect(screen.getByText("Onde roda: Automático")).toBeTruthy();
        expect(screen.queryByText("Onde cada etapa roda")).toBeNull();
    });

    it("mostra a escolha e o plano por etapa, com o motivo de cada queda", () => {
        state.detail = detailOf({
            options: {
                until: "pull_request",
                concurrency: 1,
                onFailure: "skip",
                requestedExecutor: "cloud",
            },
            executorPlan: [
                { stageKey: "analyze", executor: "cloud", fallback: null },
                {
                    stageKey: "develop",
                    executor: "auto",
                    fallback: "no_cloud_task",
                },
            ],
        });
        render(<CycleDetailClient />);

        expect(screen.getByText("Onde roda: Nuvem")).toBeTruthy();
        expect(screen.getByText("Onde cada etapa roda")).toBeTruthy();
        expect(
            screen.getByText(
                "você não tem tarefa agendada para esta etapa: roda em Automático"
            )
        ).toBeTruthy();
    });

    it("para o ciclo pelo diálogo de confirmação", async () => {
        render(<CycleDetailClient />);

        fireEvent.click(screen.getByRole("button", { name: "Parar o ciclo" }));
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(
            Array.from(dialog.querySelectorAll("button")).find(
                (button) => button.textContent === "Parar o ciclo"
            ) as HTMLElement
        );

        await waitFor(() => expect(stopMock).toHaveBeenCalledTimes(1));
        expect(stopMock.mock.calls[0][0]).toBe(CYCLE_ID);
    });

    it("não oferece parar o ciclo para quem só pode ver o board", () => {
        state.role = "viewer";
        render(<CycleDetailClient />);

        expect(
            screen.queryByRole("button", { name: "Parar o ciclo" })
        ).toBeNull();
    });

    it("não oferece parar um ciclo que já terminou", () => {
        state.detail = detailOf({
            status: "finished",
            endReason: "completed",
            finishedAt: "2026-11-27T10:30:00.000Z",
        });
        render(<CycleDetailClient />);

        expect(
            screen.queryByRole("button", { name: "Parar o ciclo" })
        ).toBeNull();
        expect(
            screen.getByText("Todas as tarefas saíram do ciclo.")
        ).toBeTruthy();
    });

    it("no ciclo na fila mostra o aviso no lugar do andamento", () => {
        state.detail = detailOf({ status: "queued", startedAt: null });
        render(<CycleDetailClient />);

        expect(screen.queryByRole("table")).toBeNull();
        expect(
            screen.getByText("O andamento aparece quando o ciclo começar.")
        ).toBeTruthy();
    });

    it("desenha o markdown inline da primeira linha da atividade", () => {
        state.detail = {
            ...detailOf(),
            activity: [
                {
                    eventId: "a1",
                    slug: "alpha",
                    stageKey: "develop",
                    type: "update",
                    at: "2026-11-27T10:03:00.000Z",
                    markdown:
                        "Executor: `/analyze alpha` na **branch** [base](docs/x.md)\nresto",
                },
            ],
        };
        const { container } = render(<CycleDetailClient />);

        expect(container.querySelector("code")?.textContent).toBe(
            "/analyze alpha"
        );
        expect(container.querySelector("strong")?.textContent).toBe("branch");
        expect(
            screen.getByRole("link", { name: "base" }).getAttribute("href")
        ).toBe("https://github.com/acme/sample-app/blob/feat/alpha/docs/x.md");
        expect(screen.queryByText("resto", { exact: false })).toBeNull();
    });

    it("resolve o link da atividade na branch base quando o card não tem branch", () => {
        state.detail = {
            ...detailOf(),
            cards: [
                runCard("alpha", {
                    stageKey: "develop",
                    cycleId: CYCLE_ID,
                    branch: null,
                }),
            ],
            activity: [
                {
                    eventId: "a1",
                    slug: "alpha",
                    stageKey: "develop",
                    type: "update",
                    at: "2026-11-27T10:03:00.000Z",
                    markdown: "Plano em [docs](docs/x.md)",
                },
            ],
        };
        render(<CycleDetailClient />);

        expect(
            screen.getByRole("link", { name: "docs" }).getAttribute("href")
        ).toBe(
            `https://github.com/acme/sample-app/blob/${RUN_CONFIG.baseBranch}/docs/x.md`
        );
    });

    it("diz com qual spec o item pendente disputa arquivos, só com duas vagas", () => {
        const base = cycle({}).items[0] as CycleDTO["items"][number];
        const items = [
            { ...base, contendsOn: ["x.ts"] },
            {
                ...base,
                slug: "beta",
                title: "Título beta",
                status: "pending" as const,
                startedAt: null,
                contendsOn: ["x.ts"],
            },
        ];
        const options = cycle({}).options;
        state.detail = detailOf({
            items,
            options: { ...options, concurrency: 2 },
        });
        const { unmount } = render(<CycleDetailClient />);

        expect(
            screen.getByText(
                "Espera por Título alpha: mexem nos mesmos arquivos."
            )
        ).toBeTruthy();
        expect(screen.getAllByText(SHARED_FILES)).toHaveLength(1);
        unmount();

        state.detail = detailOf({ items });
        render(<CycleDetailClient />);
        expect(screen.queryByText(SHARED_FILES)).toBeNull();
    });

    it("mostra o estado de cada spec como selo com ponto", () => {
        render(<CycleDetailClient />);

        const rowHeader = screen.getByRole("rowheader");
        const badge = within(rowHeader).getByText("Rodando", {
            selector: '[data-slot="badge"]',
        });
        expect(badge.querySelector("span[aria-hidden]")).not.toBeNull();
    });

    it("pausa um ciclo rodando e só oferece Pausar nesse estado", () => {
        render(<CycleDetailClient />);

        expect(screen.queryByRole("button", { name: "Retomar" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Pausar" }));

        expect(pauseMock).toHaveBeenCalledWith(CYCLE_ID);
    });

    it("retoma um ciclo pausado e diz quantas etapas ainda terminam", () => {
        state.detail = detailOf({ status: "paused" });
        state.detail.cards = [
            runCard("alpha", {
                stageKey: "develop",
                cycleId: CYCLE_ID,
                state: "running",
            }),
        ];
        render(<CycleDetailClient />);

        expect(screen.queryByRole("button", { name: "Pausar" })).toBeNull();
        expect(
            screen.getByText(
                "Pausando: a etapa em andamento termina e nenhuma outra começa."
            )
        ).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Retomar" }));

        expect(resumeMock).toHaveBeenCalledWith(CYCLE_ID);
    });

    it("diz quem pausou quando nenhuma etapa roda mais", () => {
        state.detail = detailOf({
            status: "paused",
            pausedAt: "2026-11-27T10:20:00.000Z",
            pausedByLogin: "maria",
        });
        render(<CycleDetailClient />);

        expect(
            screen.getByText("Pausado por maria", { exact: false })
        ).toBeTruthy();
    });

    it("não oferece pausar nem retomar para quem só pode ver o board", () => {
        state.role = "viewer";
        state.detail = detailOf({ status: "paused" });
        render(<CycleDetailClient />);

        expect(screen.queryByRole("button", { name: "Retomar" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Pausar" })).toBeNull();
    });

    it("concorda com uma decisão sem abrir diálogo", () => {
        render(<CycleDetailClient />);

        fireEvent.click(screen.getAllByRole("button", { name: "Concordo" })[0]);

        expect(reviewMock).toHaveBeenCalledWith({
            cycleId: CYCLE_ID,
            verdict: "agree",
            eventId: "e1",
            index: 0,
        });
    });

    it("não mostra Concordo nem Mudar para quem só pode ver o board", () => {
        state.role = "viewer";
        render(<CycleDetailClient />);

        expect(screen.queryByRole("button", { name: "Concordo" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Mudar" })).toBeNull();
    });

    it("pede a nova resposta, diz para onde a spec volta e envia a mudança", async () => {
        reviewMock.mockResolvedValue({});
        render(<CycleDetailClient />);

        fireEvent.click(screen.getAllByRole("button", { name: "Mudar" })[1]);
        const dialog = await screen.findByRole("dialog");

        expect(
            within(dialog).getByText("Rótulo do botão em português")
        ).toBeTruthy();
        expect(
            within(dialog).getByText(
                "Quando o ciclo terminar, Título alpha volta para Análise.",
                { exact: false }
            )
        ).toBeTruthy();
        expect(
            within(dialog).getByText(
                "Etapas que rodam de novo: Análise, Executando.",
                {
                    exact: false,
                }
            )
        ).toBeTruthy();

        fireEvent.click(
            within(dialog).getByRole("button", { name: "Mudar decisão" })
        );
        expect(
            await within(dialog).findByText("Escreva a nova resposta.")
        ).toBeTruthy();
        expect(reviewMock).not.toHaveBeenCalled();

        fireEvent.change(within(dialog).getByRole("textbox"), {
            target: { value: "Use o rótulo em inglês." },
        });
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Mudar decisão" })
        );

        await waitFor(() =>
            expect(reviewMock).toHaveBeenCalledWith({
                cycleId: CYCLE_ID,
                verdict: "change",
                eventId: "e2",
                index: 0,
                answer: "Use o rótulo em inglês.",
            })
        );
    });

    it("mostra o estado de cada revisão e tira a decisão revisada de Para revisar", () => {
        const base = detailOf();
        const review = (overrides: object) => ({
            verdict: "change" as const,
            answer: "Use a tabela existente.",
            byLogin: "maria",
            at: "2026-11-27T10:10:00.000Z",
            appliedAt: null,
            applyCode: null,
            ...overrides,
        });
        state.detail = {
            ...base,
            decisions: [
                {
                    ...base.decisions[0],
                    review: {
                        ...review({}),
                        verdict: "agree" as const,
                        answer: null,
                    },
                },
                { ...base.decisions[1], review: review({}) },
            ],
        };
        render(<CycleDetailClient />);

        expect(screen.getByText("maria concordou.")).toBeTruthy();
        expect(
            screen.getByText("Use a tabela existente.", { exact: false })
        ).toBeTruthy();
        expect(
            screen.getByText("Volta para Análise quando o ciclo terminar.")
        ).toBeTruthy();
        expect(
            screen.getByRole("tab", { name: "Para revisar (0)" })
        ).toBeTruthy();
    });

    it("explica a mudança que não foi aplicada e a que ficou parada", () => {
        const base = detailOf({ status: "stopped", endReason: "stopped" });
        const change = (overrides: object) => ({
            verdict: "change" as const,
            answer: "x",
            byLogin: "maria",
            at: "2026-11-27T10:10:00.000Z",
            appliedAt: null,
            applyCode: null,
            ...overrides,
        });
        state.detail = {
            ...base,
            decisions: [
                {
                    ...base.decisions[0],
                    review: change({ applyCode: "CYCLE_DECISION_CARD_DONE" }),
                },
                { ...base.decisions[1], review: change({}) },
            ],
        };
        render(<CycleDetailClient />);

        expect(
            screen.getByText("Não aplicada: A tarefa já está em Concluídas.")
        ).toBeTruthy();
        expect(
            screen.getByText(
                "Não aplicada porque o ciclo foi parado. Use Mudar para aplicar agora."
            )
        ).toBeTruthy();
        expect(screen.getAllByRole("button", { name: "Mudar" })).toHaveLength(
            2
        );
    });

    it("tira os botões de uma mudança já aplicada", () => {
        const base = detailOf({ status: "finished", endReason: "completed" });
        state.detail = {
            ...base,
            decisions: [
                {
                    ...base.decisions[1],
                    review: {
                        verdict: "change",
                        answer: "x",
                        byLogin: "maria",
                        at: "2026-11-27T10:10:00.000Z",
                        appliedAt: "2026-11-27T10:40:00.000Z",
                        applyCode: null,
                    },
                },
            ],
        };
        render(<CycleDetailClient />);

        expect(
            screen.getByText("Voltou para Análise em", { exact: false })
        ).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Mudar" })).toBeNull();
    });

    it("lista as pendências de infraestrutura por spec, em texto puro", () => {
        state.detail = {
            ...detailOf(),
            infraPending: [
                {
                    eventId: "e1",
                    slug: "alpha",
                    stageKey: "develop",
                    text: "Definir **FIREBASE_KEY** no ambiente.",
                    at: "2026-11-27T10:05:00.000Z",
                    index: 0,
                    done: null,
                },
            ],
        };
        const { container } = render(<CycleDetailClient />);

        expect(screen.getByText("Pendências de infraestrutura")).toBeTruthy();
        expect(
            screen.getByText("Definir **FIREBASE_KEY** no ambiente.")
        ).toBeTruthy();
        expect(container.querySelector("strong")).toBeNull();
    });

    it("mostra o vazio quando nenhum agente anotou pendência", () => {
        render(<CycleDetailClient />);

        expect(
            screen.getByText("Nenhuma pendência de infraestrutura anotada.")
        ).toBeTruthy();
    });

    describe("fila do ciclo", () => {
        const base = () => cycle({}).items[0] as CycleDTO["items"][number];
        const pendingItem = (slug: string) => ({
            ...base(),
            slug,
            title: `Título ${slug}`,
            status: "pending" as const,
            startedAt: null,
        });
        const queueDetail = (overrides: Partial<CycleDTO> = {}) => {
            const detail = detailOf({
                items: [base(), pendingItem("beta"), pendingItem("gamma")],
                ...overrides,
            });
            detail.cards = [
                runCard("alpha", { stageKey: "develop", cycleId: CYCLE_ID }),
                runCard("beta", { lane: "tasks", stageKey: null }),
                runCard("gamma", {
                    lane: "tasks",
                    stageKey: null,
                    spec: {
                        ...runCard("gamma").spec,
                        dependsOn: ["beta"],
                    },
                }),
            ];
            return detail;
        };
        const button = (name: string) => screen.getByRole("button", { name });

        it("oferece as ações só nas pendentes, sem subir a primeira nem descer a última", () => {
            state.detail = queueDetail();
            render(<CycleDetailClient />);

            expect(
                screen.getByRole("columnheader", { name: "Fila" })
            ).toBeTruthy();
            expect(
                screen.queryByRole("button", { name: "Subir Título alpha" })
            ).toBeNull();
            expect(
                button("Subir Título beta").getAttribute("aria-disabled")
            ).toBe("true");
            expect(
                button("Descer Título gamma").getAttribute("aria-disabled")
            ).toBe("true");
            fireEvent.click(button("Subir Título beta"));
            expect(queueMock).not.toHaveBeenCalled();
        });

        it.each([
            ["viewer", { status: "running" as const }],
            ["operator", { status: "finished" as const }],
        ])("não mostra a coluna para %s com ciclo %o", (role, overrides) => {
            state.role = role as BoardRole;
            state.detail = queueDetail(overrides);
            render(<CycleDetailClient />);

            expect(
                screen.queryByRole("columnheader", { name: "Fila" })
            ).toBeNull();
        });

        it("ignora o clique em mover enquanto a edição anterior não respondeu", () => {
            state.queuePending = true;
            state.detail = queueDetail();
            render(<CycleDetailClient />);

            fireEvent.click(button("Descer Título beta"));

            expect(queueMock).not.toHaveBeenCalled();
        });

        it("envia a vizinha vista e anuncia a posição nova", () => {
            state.detail = queueDetail();
            queueMock.mockImplementation((_variables, options) =>
                options.onSuccess(
                    cycle({
                        items: [
                            base(),
                            pendingItem("gamma"),
                            pendingItem("beta"),
                        ],
                    })
                )
            );
            render(<CycleDetailClient />);

            fireEvent.click(button("Descer Título beta"));

            expect(queueMock.mock.calls[0]?.[0]).toEqual({
                cycleId: CYCLE_ID,
                edit: {
                    action: "move",
                    slug: "beta",
                    direction: "down",
                    over: "gamma",
                },
            });
            expect(
                screen.getByText("Título beta agora está na posição 3.")
            ).toBeTruthy();
        });

        it("confirma a retirada citando quem depende, e leva o foco ao título", async () => {
            state.detail = queueDetail();
            queueMock.mockImplementation((_variables, options) => {
                options.onSuccess();
                options.onSettled();
            });
            render(<CycleDetailClient />);

            fireEvent.click(button("Tirar Título beta do ciclo"));
            const dialog = await screen.findByRole("alertdialog");
            expect(
                within(dialog).getByText(
                    "Título gamma depende dela e continua no ciclo."
                )
            ).toBeTruthy();
            expect(
                document.getElementById(
                    dialog.getAttribute("aria-describedby") ?? ""
                )?.textContent
            ).toContain("Título gamma depende dela");
            fireEvent.click(
                within(dialog).getByRole("button", { name: "Tirar do ciclo" })
            );

            expect(queueMock.mock.calls[0]?.[0]).toEqual({
                cycleId: CYCLE_ID,
                edit: { action: "remove", slug: "beta" },
            });
            expect(successAlertMock).toHaveBeenCalledWith(
                "Título beta saiu do ciclo."
            );
            await waitFor(() =>
                expect(document.activeElement).toBe(
                    screen.getByRole("heading", { name: "Andamento" })
                )
            );
        });

        it("devolve o foco ao botão ao cancelar, sem chamar a API", async () => {
            state.detail = queueDetail();
            render(<CycleDetailClient />);
            const opener = button("Tirar Título beta do ciclo");

            fireEvent.click(opener);
            const dialog = await screen.findByRole("alertdialog");
            fireEvent.click(
                within(dialog).getByRole("button", { name: "Manter no ciclo" })
            );

            await waitFor(() => expect(document.activeElement).toBe(opener));
            expect(queueMock).not.toHaveBeenCalled();
        });

        it("leva o foco ao título ao cancelar se a tarefa começou com o diálogo aberto", async () => {
            state.detail = queueDetail();
            const { rerender } = render(<CycleDetailClient />);

            fireEvent.click(button("Tirar Título beta do ciclo"));
            const dialog = await screen.findByRole("alertdialog");
            state.detail = queueDetail({
                items: [
                    { ...base(), status: "done" },
                    { ...pendingItem("beta"), status: "running" },
                    pendingItem("gamma"),
                ],
            });
            rerender(<CycleDetailClient />);
            fireEvent.click(
                within(dialog).getByRole("button", { name: "Manter no ciclo" })
            );

            await waitFor(() =>
                expect(document.activeElement).toBe(
                    screen.getByRole("heading", { name: "Andamento" })
                )
            );
        });

        it("lista a tirada sem número, fora do total, e a mudança na atividade", () => {
            const detail = queueDetail({
                items: [
                    base(),
                    {
                        ...pendingItem("beta"),
                        status: "removed",
                        removedByLogin: "maria",
                    },
                ],
            });
            detail.queueChanges = [
                {
                    kind: "remove",
                    slug: "beta",
                    byLogin: "maria",
                    at: "2026-11-27T10:05:00.000Z",
                },
                {
                    kind: "move",
                    slug: "alpha",
                    from: 3,
                    to: 1,
                    byLogin: "joao",
                    at: "2026-11-27T10:04:00.000Z",
                },
            ];
            state.detail = detail;
            render(<CycleDetailClient />);

            expect(screen.getByText("Tirada por maria")).toBeTruthy();
            expect(
                screen.getByRole("rowheader", { name: BETA_ROW }).textContent
            ).not.toContain("2.");
            expect(
                screen.getByText("1 tarefa ·", { exact: false })
            ).toBeTruthy();
            expect(screen.getByText("maria tirou do ciclo.")).toBeTruthy();
            expect(
                screen.getByText("joao mudou da 3ª para a 1ª posição.")
            ).toBeTruthy();
        });
    });

    describe("previsão de término", () => {
        const stage = (stageKey: string, median: number | null) => ({
            stageKey,
            samples: median === null ? 2 : 10,
            medianMs: median === null ? null : median * MIN,
            p80Ms: median === null ? null : median * 2 * MIN,
        });
        const everyStage = [
            stage("analyze", 10),
            stage("develop", 20),
            stage("review", 5),
        ];

        it("mostra a faixa e a dica com o ciclo em andamento e todas as etapas estimadas", () => {
            state.estimates = { stages: everyStage };
            render(<CycleDetailClient />);

            expect(screen.getByText(FORECAST)).toBeTruthy();
            expect(screen.getByText(FORECAST_HINT)).toBeTruthy();
        });

        it("não mostra quando falta estimativa de uma etapa que ainda resta", () => {
            state.estimates = {
                stages: [
                    stage("analyze", 10),
                    stage("develop", 20),
                    stage("review", null),
                ],
            };
            render(<CycleDetailClient />);

            expect(screen.queryByText(FORECAST)).toBeNull();
        });

        it("não mostra com o ciclo pausado nem enquanto a rota não respondeu", () => {
            state.estimates = { stages: everyStage };
            state.detail = detailOf({ status: "paused" });
            const { unmount } = render(<CycleDetailClient />);
            expect(screen.queryByText(FORECAST)).toBeNull();
            unmount();

            state.estimates = undefined;
            state.detail = detailOf();
            render(<CycleDetailClient />);
            expect(screen.queryByText(FORECAST)).toBeNull();
        });
    });
});
