import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardRole } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard, runCard } from "./runCardFixtures";

const { specMock, eventsMock } = vi.hoisted(() => ({
    specMock: vi.fn(),
    eventsMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({ apiClient: {} }));
vi.mock("@/shared/hooks/useMyAccount", () => ({
    useMyAccount: () => ({ data: { id: "u2" } }),
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({ successAlert: vi.fn(), errorAlert: vi.fn() }),
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardSpecBySlug",
    () => ({ useFindCardSpecBySlug: () => specMock() })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListCardEvents",
    () => ({ useListCardEvents: () => eventsMock() })
);

const { SpecDraftDetail } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const APPROVE = "Aprovar tarefa e mandar para Tarefas";
const DISCARD = "Descartar rascunho";
const REVISE = "Pedir mudança";
const ORIGIN_HREF = /\/boards\/b\/cards\/busca#card-event-ev1$/;
const ORIGIN_TEXT = /Sugerida no card/;

const board = (role: BoardRole) =>
    ({
        ...runBoard(),
        id: "b",
        storageAvailable: true,
        repository: {
            installationId: 1,
            owner: "agent-board-demo",
            name: "sample-app",
            fullName: "agent-board-demo/sample-app",
            defaultBranch: "main",
            private: false,
        },
        access: {
            role,
            githubRole: "admin",
            effectiveRole: role,
            checkedAt: null,
        },
    }) as BoardViewDTO;

const draft = (overrides: Partial<CardDTO> = {}): CardDTO =>
    runCard("aviso-no-slack", {
        lane: "drafts",
        stageKey: "spec",
        origin: "board",
        ready: false,
        spec: {
            path: "specs/features/aviso-no-slack.md",
            sha: "",
            status: "proposed",
            ref: "feat/aviso-no-slack",
            dependsOn: [],
            contendsOn: [],
        },
        branch: "feat/aviso-no-slack",
        request: {
            text: "Quero aviso no Slack quando um card parar",
            attachments: [
                {
                    id: "a1",
                    name: "conversa.png",
                    contentType: "image/png",
                    size: 2048,
                },
            ],
            requestedBy: { userId: "u1", login: "octo" },
            requestedAt: "2026-11-27T08:00:00.000Z",
            proposal: null,
            followup: null,
        },
        lastRun: {
            id: "run-1",
            stageKey: "spec",
            status: "finished",
            outcome: "success",
            endReason: null,
            stoppedByLogin: null,
            finishedAt: "2026-11-27T09:00:00.000Z",
        },
        ...overrides,
    });

const draw = (
    role: BoardRole,
    card = draft(),
    { onRunCommand = vi.fn(), executor = runBoard().executor } = {}
) => {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={queryClient}>
            <SpecDraftDetail
                activity={<p>atividade</p>}
                board={{ ...board(role), executor }}
                boardsDictionary={boardsDictionary}
                card={card}
                onDiscarded={vi.fn()}
                onRunCommand={onRunCommand}
                questions={null}
            />
        </QueryClientProvider>
    );
};

beforeEach(() => {
    specMock.mockReturnValue({
        data: {
            path: "specs/features/aviso-no-slack.md",
            ref: "feat/aviso-no-slack",
            sha: "abc",
            content: "# Aviso no Slack\n\nCorpo do rascunho.",
        },
        isLoading: false,
        error: null,
    });
    eventsMock.mockReturnValue({ data: [] });
});
afterEach(cleanup);

describe("SpecDraftDetail origin", () => {
    it("links the card a draft was suggested in to the report that suggested it", () => {
        const base = draft();
        draw("operator", {
            ...base,
            request: {
                ...(base.request as NonNullable<CardDTO["request"]>),
                followup: {
                    cardSlug: "busca",
                    cardTitle: "Busca de cards",
                    eventId: "ev1",
                },
            },
        });

        const link = screen.getByRole("link", {
            name: "Sugerida no card Busca de cards",
        });
        expect(link.getAttribute("href")).toMatch(ORIGIN_HREF);
    });

    it("shows no origin on a draft that was not suggested", () => {
        draw("operator");

        expect(screen.queryByText(ORIGIN_TEXT)).toBeNull();
    });
});

describe("SpecDraftDetail", () => {
    it("shows the branch and the draft from the card branch, with the request in its own tab", () => {
        draw("operator");

        expect(screen.getByText("feat/aviso-no-slack")).toBeTruthy();
        expect(screen.getByText("Aviso no Slack")).toBeTruthy();
        expect(screen.getByText("Tarefa pronta")).toBeTruthy();
        expect(screen.queryByText("Parado")).toBeNull();
        expect(screen.queryByText("Seu pedido")).toBeNull();
    });

    it("shows the request and its attachment in the Request tab", () => {
        draw("operator");
        fireEvent.mouseDown(screen.getByRole("tab", { name: "Pedido" }), {
            button: 0,
        });

        expect(screen.getByText("Seu pedido")).toBeTruthy();
        expect(
            screen.getByText("Quero aviso no Slack quando um card parar")
        ).toBeTruthy();
        expect(screen.getByText("conversa.png")).toBeTruthy();
    });

    it("gives an operator approve and discard", () => {
        draw("operator");

        expect(screen.getByRole("button", { name: APPROVE })).toBeTruthy();
        expect(screen.getByRole("button", { name: DISCARD })).toBeTruthy();
    });

    it("hides approve and discard from a viewer", () => {
        draw("viewer");

        expect(screen.queryByRole("button", { name: APPROVE })).toBeNull();
        expect(screen.queryByRole("button", { name: DISCARD })).toBeNull();
        expect(screen.getByRole("tab", { name: "Pedido" })).toBeTruthy();
    });

    it("asks for a change on a finished draft through the shared run command", () => {
        const onRunCommand = vi.fn();
        const card = draft();
        draw("operator", card, { onRunCommand });

        fireEvent.click(screen.getByRole("button", { name: REVISE }));

        expect(onRunCommand).toHaveBeenCalledWith(card, "revise");
    });

    it.each<[string, BoardRole, Partial<CardDTO>]>([
        ["a viewer", "viewer", {}],
        [
            "a running round",
            "operator",
            { activeRunId: "r2", state: "running" },
        ],
        [
            "an open question",
            "operator",
            { pendingAsk: { eventId: "e1", stageKey: "spec", count: 1 } },
        ],
        ["a failed round", "operator", { state: "failed" }],
    ])("offers no change to %s", (_name, role, overrides) => {
        draw(role, draft(overrides));

        expect(screen.queryByRole("button", { name: REVISE })).toBeNull();
    });

    it("offers no change on a board without an executor", () => {
        draw("operator", draft(), { executor: null });

        expect(screen.queryByRole("button", { name: REVISE })).toBeNull();
        expect(screen.getByRole("button", { name: APPROVE })).toBeTruthy();
    });

    it("says the draft is not on the branch yet when the file is missing", () => {
        specMock.mockReturnValue({
            data: {
                path: "specs/features/aviso-no-slack.md",
                ref: "feat/aviso-no-slack",
                sha: null,
                content: null,
            },
            isLoading: false,
            error: null,
        });
        draw("operator", draft({ lastRun: null }));

        expect(
            screen.getByText(
                "O agente ainda não gravou o rascunho na branch feat/aviso-no-slack."
            )
        ).toBeTruthy();
    });

    it("counts the question rounds of the spec stage", () => {
        eventsMock.mockReturnValue({
            data: [
                { id: "q1", type: "question", stageKey: "spec" },
                { id: "q2", type: "question", stageKey: "spec" },
                { id: "c1", type: "comment", stageKey: null },
            ],
        });
        draw("operator");

        expect(
            screen.getByText("em Rascunhos · 2ª rodada de perguntas")
        ).toBeTruthy();
    });
});

const pendingSplit: NonNullable<CardDTO["split"]> = {
    runId: "run-1",
    decidedAt: null,
    decidedBy: null,
    parts: ["Convite", "Papéis"].map((title, index) => ({
        slug: `part-${index}`,
        title,
        summary: `Resumo ${title}`,
        request: `Pedido ${title}`,
        dependsOn: [],
        status: "pending",
        draftSlug: null,
    })),
};

describe("SpecDraftDetail with a proposed split", () => {
    it("shows the parts in place of the draft file, with no way to approve", () => {
        draw("operator", draft({ split: pendingSplit }));

        expect(screen.getByText("Divisão proposta")).toBeTruthy();
        expect(screen.getByText("Divisão do pedido")).toBeTruthy();
        expect(screen.queryByText("Aviso no Slack")).toBeNull();
        expect(screen.queryByRole("button", { name: APPROVE })).toBeNull();
        expect(screen.getByRole("button", { name: DISCARD })).toBeTruthy();
        expect(
            screen.getByRole("button", { name: "Criar 2 rascunhos" })
        ).toBeTruthy();
    });

    it("lets a viewer read the parts without choosing or creating", () => {
        draw("viewer", draft({ split: pendingSplit }));

        expect(screen.getByText("Convite")).toBeTruthy();
        expect(screen.queryByRole("checkbox")).toBeNull();
        expect(
            screen.queryByRole("button", { name: "Criar 2 rascunhos" })
        ).toBeNull();
    });
});

describe("SpecDraftDetail failure", () => {
    it("tells whoever did not trigger the draft that the fix is on someone else's runner", () => {
        draw(
            "operator",
            draft({
                state: "failed",
                lastRun: {
                    id: "run-1",
                    stageKey: "spec",
                    status: "finished",
                    outcome: "failed",
                    endReason: "no_runner",
                    stoppedByLogin: null,
                    finishedAt: "2026-11-27T09:00:00.000Z",
                    executor: "local",
                    triggeredBy: { userId: "u1", login: "ana" },
                },
            })
        );

        expect(
            screen.getByText(
                boardsDictionary.board.card.runReason.ownedByOther.replace(
                    "{login}",
                    "ana"
                )
            )
        ).not.toBeNull();
    });
});
