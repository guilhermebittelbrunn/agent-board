import type { BoardRole } from "@repo/kanban-contract";
import type {
    BoardExecutorOptionsDTO,
    CardDTO,
    CycleDTO,
} from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const AUTO_OPTION = /^Automático/;
const LOCAL_OPTION = /^Runner local/;
const CLOUD_OPTION = /^Nuvem/;

const BOARD_ID = "b";

const { state, mutateMock, optionsHook } = vi.hoisted(() => ({
    state: {
        role: "operator" as BoardRole,
        cards: [] as CardDTO[],
        cycles: [] as CycleDTO[],
        runners: [] as { online: boolean; slots: number }[],
        options: undefined as BoardExecutorOptionsDTO | undefined,
    },
    mutateMock: vi.fn(),
    optionsHook: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br", id: BOARD_ID }),
}));
vi.mock("@/shared/components/ui/Header", () => ({ Header: () => null }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({
            data: {
                id: BOARD_ID,
                name: "sample-app",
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
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards",
    () => ({
        useListBoardCards: () => ({
            data: state.cards,
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCycles",
    () => ({
        useListBoardCycles: () => ({ data: state.cycles }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardExecutorOptions",
    () => ({
        useFindBoardExecutorOptions: (
            id: string,
            opts: { enabled: boolean }
        ) => {
            optionsHook(id, opts);
            return { data: state.options };
        },
    })
);
vi.mock("@/shared/hooks/useListRunners", () => ({
    useListRunners: () => ({ data: state.runners }),
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCycleCrud",
    () => ({
        useBoardCycleCrud: () => ({
            createCycleMutation: { isPending: false, mutate: mutateMock },
        }),
    })
);

const { NewCycleClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/new/NewCycleClient"
);

const TASKS_ORDER = ["alpha", "beta", "gamma", "queued-elsewhere", "draft"];
const SUBMIT_BUTTON = /Iniciar ciclo/;

const task = (slug: string, overrides: Partial<CardDTO> = {}) =>
    runCard(slug, {
        lane: "tasks",
        stageKey: null,
        order: TASKS_ORDER.indexOf(slug),
        ...overrides,
    });

const liveCycle = (status: CycleDTO["status"], slugs: string[]): CycleDTO => ({
    id: `cycle-${status}`,
    boardId: BOARD_ID,
    status,
    endReason: null,
    origin: "manual",
    options: {
        until: "pull_request",
        concurrency: 1,
        onFailure: "skip",
        requestedExecutor: "auto",
    },
    executorPlan: [],
    items: slugs.map((slug) => ({
        slug,
        title: slug,
        status: "pending",
        code: null,
        startedAt: null,
        endedAt: null,
        contendsOn: [],
        removedByLogin: null,
    })),
    startedByLogin: "qa-owner",
    stoppedByLogin: null,
    pausedAt: null,
    pausedByLogin: null,
    startedAt: null,
    finishedAt: null,
    createdAt: "2026-11-27T10:00:00.000Z",
    updatedAt: "2026-11-27T10:00:00.000Z",
});

const specButton = (slug: string) =>
    screen.queryByRole("button", { name: new RegExp(slug) });

describe("tela Novo ciclo", () => {
    beforeEach(() => {
        // O grupo de rádio do design system observa o próprio tamanho; o jsdom não traz a API.
        globalThis.ResizeObserver ??= class {
            observe() {
                return;
            }
            unobserve() {
                return;
            }
            disconnect() {
                return;
            }
        };
        state.role = "operator";
        state.cards = [
            task("gamma"),
            task("alpha"),
            task("beta"),
            task("queued-elsewhere"),
            task("draft", { ready: false }),
        ];
        state.cycles = [];
        state.runners = [];
        mutateMock.mockReset();
    });
    afterEach(cleanup);

    it("lista só as specs livres, na ordem de Tarefas, e esconde as que estão num ciclo na fila", () => {
        state.cycles = [liveCycle("queued", ["queued-elsewhere"])];
        render(<NewCycleClient />);

        const listed = screen
            .getAllByRole("button", { pressed: false })
            .map((button) => button.textContent ?? "");
        expect(listed).toEqual([
            "Título alphaalpha",
            "Título betabeta",
            "Título gammagamma",
        ]);
        expect(specButton("queued-elsewhere")).toBeNull();
        expect(specButton("draft")).toBeNull();
    });

    it("oferece a tarefa tirada de um ciclo em andamento", () => {
        const running = liveCycle("running", ["alpha", "beta"]);
        state.cycles = [
            {
                ...running,
                items: running.items.map((item) =>
                    item.slug === "beta" ? { ...item, status: "removed" } : item
                ),
            },
        ];
        render(<NewCycleClient />);

        expect(specButton("beta")).toBeTruthy();
        expect(specButton("alpha")).toBeNull();
    });

    it("envia as specs na ordem em que foram escolhidas, com as opções padrão", async () => {
        render(<NewCycleClient />);

        fireEvent.click(specButton("gamma") as HTMLElement);
        fireEvent.click(specButton("alpha") as HTMLElement);
        fireEvent.click(
            screen.getByRole("button", { name: "Iniciar ciclo com 2 tarefas" })
        );

        await waitFor(() => expect(mutateMock).toHaveBeenCalledTimes(1));
        expect(mutateMock.mock.calls[0][0]).toEqual({
            slugs: ["gamma", "alpha"],
            options: {
                until: "pull_request",
                concurrency: 1,
                onFailure: "skip",
                requestedExecutor: "auto",
            },
        });
    });

    it("desabilita o envio sem spec escolhida e conta as specs no rótulo", () => {
        render(<NewCycleClient />);

        const empty = screen.getByRole("button", {
            name: "Escolha ao menos uma tarefa",
        }) as HTMLButtonElement;
        expect(empty.disabled).toBe(true);
        expect(screen.queryByText("0 tarefas", { exact: false })).toBeNull();

        fireEvent.click(empty);
        expect(mutateMock).not.toHaveBeenCalled();

        fireEvent.click(specButton("alpha") as HTMLElement);
        const one = screen.getByRole("button", {
            name: "Iniciar ciclo com 1 tarefa",
        }) as HTMLButtonElement;
        expect(one.disabled).toBe(false);
    });

    it("avisa que o ciclo entra na fila quando outro está rodando", () => {
        state.cycles = [liveCycle("running", ["other"])];
        render(<NewCycleClient />);

        expect(
            screen.getByText(
                "Já existe um ciclo rodando. Este entra na fila e começa quando ele terminar."
            )
        ).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "Ver ciclo atual" })
                .getAttribute("href")
        ).toContain("cycle-running");
    });

    it("avisa que duas specs ao mesmo tempo pedem duas vagas de runner online", () => {
        state.runners = [
            { online: true, slots: 1 },
            { online: false, slots: 4 },
        ];
        render(<NewCycleClient />);

        fireEvent.click(screen.getByRole("radio", { name: "Até 2" }));

        expect(
            screen.getByText(
                "Duas tarefas ao mesmo tempo precisam de duas vagas de runner online: dois runners, ou um iniciado com --slots 2. Agora você tem 1."
            )
        ).toBeTruthy();
    });

    it("não avisa com um runner online de duas vagas", () => {
        state.runners = [{ online: true, slots: 2 }];
        render(<NewCycleClient />);

        fireEvent.click(screen.getByRole("radio", { name: "Até 2" }));

        expect(
            screen.queryByText((text) =>
                text.includes("duas vagas de runner online")
            )
        ).toBeNull();
    });

    it("avisa da dependência fora da main, diz quando está no mesmo ciclo e some ao desmarcar", () => {
        state.cards = [
            task("alpha", {
                spec: {
                    ...task("alpha").spec,
                    dependsOn: ["beta", "outside", "ghost"],
                },
            }),
            task("beta"),
            task("gamma"),
            task("outside", { lane: "stage", stageKey: "develop" }),
        ];
        render(<NewCycleClient />);
        expect(screen.queryByText("Dependências fora da main")).toBeNull();

        fireEvent.click(specButton("alpha") as HTMLElement);

        expect(screen.getByText("Dependências fora da main")).toBeTruthy();
        expect(
            screen.getByText(
                "Título alpha depende de Título outside, que ainda não está na main.",
                { exact: false }
            )
        ).toBeTruthy();
        expect(
            screen.getByText(
                "Título alpha depende de ghost, que não está no board.",
                {
                    exact: false,
                }
            )
        ).toBeTruthy();
        expect(
            screen.queryByText("que está neste ciclo", { exact: false })
        ).toBeNull();

        fireEvent.click(specButton("beta") as HTMLElement);
        expect(
            screen.getByText(
                "Título alpha depende de Título beta, que está neste ciclo.",
                {
                    exact: false,
                }
            )
        ).toBeTruthy();
        expect(
            (
                screen.getByRole("button", {
                    name: SUBMIT_BUTTON,
                }) as HTMLButtonElement
            ).disabled
        ).toBe(false);

        fireEvent.click(specButton("alpha") as HTMLElement);
        expect(screen.queryByText("Dependências fora da main")).toBeNull();
    });

    describe("escolha de onde a etapa roda", () => {
        const both = { local: "ready", cloud: true } as const;
        const onlyLocal = { local: "ready", cloud: false } as const;
        const withOptions = (analyze: typeof both | typeof onlyLocal) => {
            state.options = {
                stages: {
                    analyze,
                    develop: onlyLocal,
                    review: onlyLocal,
                },
                discovery: both,
            };
        };

        it("mostra o seletor com Automático marcado quando os dois executores servem", () => {
            withOptions(both);
            render(<NewCycleClient />);

            expect(
                (
                    screen.getByRole("radio", {
                        name: AUTO_OPTION,
                    }) as HTMLInputElement
                ).getAttribute("aria-checked")
            ).toBe("true");
            expect(
                screen.getByRole("radio", { name: LOCAL_OPTION })
            ).toBeTruthy();
            expect(
                screen.getByRole("radio", { name: CLOUD_OPTION })
            ).toBeTruthy();
        });

        it("esconde o seletor com um executor só ou sem as opções", () => {
            withOptions(onlyLocal);
            render(<NewCycleClient />);
            expect(
                screen.queryByRole("radio", { name: CLOUD_OPTION })
            ).toBeNull();

            cleanup();
            state.options = undefined;
            render(<NewCycleClient />);
            expect(
                screen.queryByRole("radio", { name: CLOUD_OPTION })
            ).toBeNull();
        });

        it("mostra onde cada etapa roda, com o motivo das que caem para Automático, e envia a escolha", async () => {
            withOptions(both);
            state.cards = [task("alpha")];
            render(<NewCycleClient />);

            fireEvent.click(screen.getByRole("radio", { name: CLOUD_OPTION }));

            expect(screen.getByText("Onde cada etapa roda")).toBeTruthy();
            expect(
                screen.getAllByText(
                    "você não tem tarefa agendada para esta etapa: roda em Automático"
                )
            ).toHaveLength(2);

            fireEvent.click(specButton("alpha") as HTMLElement);
            fireEvent.click(
                screen.getByRole("button", {
                    name: "Iniciar ciclo com 1 tarefa",
                })
            );

            await waitFor(() => expect(mutateMock).toHaveBeenCalledTimes(1));
            expect(mutateMock.mock.calls[0][0].options.requestedExecutor).toBe(
                "cloud"
            );
        });

        it("só avisa das duas vagas quando o plano usa runner", () => {
            state.runners = [{ online: true, slots: 1 }];
            state.options = {
                stages: {
                    analyze: both,
                    develop: both,
                    review: both,
                },
                discovery: both,
            };
            render(<NewCycleClient />);

            fireEvent.click(screen.getByRole("radio", { name: CLOUD_OPTION }));
            fireEvent.click(screen.getByRole("radio", { name: "Até 2" }));

            expect(
                screen.queryByText((text) =>
                    text.includes("duas vagas de runner online")
                )
            ).toBeNull();
        });
    });

    it("não mostra o formulário para quem só pode ver o board", () => {
        state.role = "viewer";
        render(<NewCycleClient />);

        expect(specButton("alpha")).toBeNull();
        expect(
            screen.queryByRole("button", { name: SUBMIT_BUTTON })
        ).toBeNull();
    });

    it("não busca as opções de executor para quem só pode ver o board", () => {
        state.role = "viewer";
        optionsHook.mockClear();
        render(<NewCycleClient />);

        expect(optionsHook).toHaveBeenCalled();
        for (const call of optionsHook.mock.calls) {
            expect(call[1]).toEqual({ enabled: false });
        }
    });

    it("busca as opções de executor para quem pode disparar etapas", () => {
        optionsHook.mockClear();
        render(<NewCycleClient />);

        expect(optionsHook).toHaveBeenCalledWith(BOARD_ID, { enabled: true });
    });
});
