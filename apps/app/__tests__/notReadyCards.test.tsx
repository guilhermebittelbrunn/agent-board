import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotReadyCards } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const WAITING_GROUP = /Aguardando/;
const APPROVE_NAME = /Aprovar/;
const STATUS_GROUP = /Status fora do fluxo/;
const DELIVERED_TITLE = /Entregues/;
const backlog = { approvableStatus: "proposed", doneStatus: "done" };

const card = (slug: string, overrides: Partial<CardDTO> = {}): CardDTO => ({
    id: `b__${slug}`,
    boardId: "b",
    slug,
    title: `Título ${slug}`,
    spec: {
        path: `specs/${slug}.md`,
        sha: "x",
        status: "proposed",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    ready: false,
    orphan: false,
    doneBySync: false,
    discard: null,
    lane: "tasks",
    origin: "repository",
    request: null,
    specApproval: null,
    blockers: [],
    stageKey: null,
    state: "idle",
    pendingAsk: null,
    activeRunId: null,
    lastRun: null,
    pullRequest: null,
    pullRequestError: null,
    pullRequestSyncedAt: null,
    cycleId: null,
    reworkLoops: 0,
    retries: 0,
    order: 0,
    branch: null,
    movedAt: null,
    syncedAt: "2026-11-26T10:00:00.000Z",
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
});

const open = card("open", { title: "Alertas no Slack" });
const waiting = card("waiting", {
    title: "Avisos de ciclo",
    blockers: [
        { reason: "dependency_pending", slug: "open", status: "proposed" },
    ],
});
const deferred = card("deferred", {
    title: "Sincronização legada",
    spec: {
        path: "p",
        sha: "x",
        status: "deferred",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    blockers: [{ reason: "status_blocked", status: "deferred" }],
});
const delivered = card("shipped", {
    title: "Fork enxuto",
    spec: {
        path: "p",
        sha: "x",
        status: "done",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
});

const renderList = (
    cards: CardDTO[],
    overrides: {
        canApprove?: boolean;
        onApprove?: (card: CardDTO) => void;
        onDiscard?: (card: CardDTO, reason: string) => void;
        onDiscardAll?: (cards: CardDTO[], reason: string) => void;
        onToggleStart?: (card: CardDTO, enabled: boolean) => void;
    } = {}
) => {
    render(
        <NotReadyCards
            approvingSlug={null}
            backlog={backlog}
            boardsDictionary={boardsDictionary}
            canApprove={overrides.canApprove ?? true}
            cardHref={(slug) => `/cards/${slug}`}
            cards={cards}
            onApprove={overrides.onApprove ?? vi.fn()}
            onDiscard={overrides.onDiscard}
            onDiscardAll={overrides.onDiscardAll}
            onToggleStart={overrides.onToggleStart}
        />
    );
};

afterEach(cleanup);

describe("NotReadyCards", () => {
    it("draws the groups straight away, without a toggle for the whole list", () => {
        renderList([open, waiting]);

        expect(screen.getByText("Alertas no Slack")).toBeTruthy();
        expect(
            screen.getByRole("heading", { level: 3, name: WAITING_GROUP })
        ).toBeTruthy();
    });

    it("approves a proposed card without blocker from its row", () => {
        const onApprove = vi.fn();
        renderList([open], { onApprove });

        const button = screen.getByRole("button", {
            name: "Aprovar Alertas no Slack",
        });
        expect((button as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(button);

        expect(onApprove).toHaveBeenCalledWith(open);
    });

    it("disables the button of a blocked card and links it to the reason", () => {
        renderList([waiting]);

        const button = screen.getByRole("button", {
            name: "Aprovar Avisos de ciclo",
        });
        const reason = screen.getByText("Depende de open (Proposta)");

        expect((button as HTMLButtonElement).disabled).toBe(true);
        expect(button.getAttribute("aria-describedby")).toBe(reason.id);
    });

    it("shows no button for a status outside the flow, still with its reason", () => {
        renderList([deferred]);

        expect(screen.queryByRole("button", { name: APPROVE_NAME })).toBeNull();
        expect(screen.getByText("Bloqueada: status Adiada")).toBeTruthy();
    });

    it("shows no button without permission, but keeps the reason", () => {
        renderList([open, waiting], { canApprove: false });

        expect(screen.queryByRole("button", { name: APPROVE_NAME })).toBeNull();
        expect(screen.getByText("Depende de open (Proposta)")).toBeTruthy();
    });

    it("starts the delivered group closed, with its count visible", () => {
        renderList([delivered]);

        const trigger = screen.getByRole("button", { name: DELIVERED_TITLE });
        expect(within(trigger).getByText("1 tarefa")).toBeTruthy();
        expect(screen.queryByText("Fork enxuto")).toBeNull();

        fireEvent.click(trigger);

        expect(screen.getByText("Fork enxuto")).toBeTruthy();
    });

    it("offers to start a task held by a dependency, and only that one", () => {
        const onToggleStart = vi.fn();
        renderList([open, waiting, deferred], { onToggleStart });

        const button = screen.getByRole("button", {
            name: "Começar quando liberar: Avisos de ciclo",
        });
        expect(screen.getAllByText("Começar quando liberar")).toHaveLength(1);
        fireEvent.click(button);

        expect(onToggleStart).toHaveBeenCalledWith(waiting, true);
    });

    describe("discarding out-of-flow tasks", () => {
        const busy = card("busy", {
            title: "Em execução",
            activeRunId: "run1",
            blockers: [{ reason: "status_blocked", status: "deferred" }],
        });

        it("discards one row with the status of the spec as the reason", () => {
            const onDiscard = vi.fn();
            renderList([deferred], { onDiscard });

            fireEvent.click(
                screen.getByRole("button", {
                    name: "Descartar Sincronização legada",
                })
            );

            expect(onDiscard).toHaveBeenCalledWith(
                deferred,
                "Status deferred fora do fluxo do board"
            );
        });

        it("discards the whole group, leaving out what the API would refuse", () => {
            const onDiscardAll = vi.fn();
            renderList([deferred, busy], { onDiscardAll, onDiscard: vi.fn() });

            expect(
                screen.queryByRole("button", { name: "Descartar Em execução" })
            ).toBeNull();
            fireEvent.click(
                screen.getByRole("button", {
                    name: "Descartar todas as tarefas com status fora do fluxo (1)",
                })
            );

            expect(onDiscardAll).toHaveBeenCalledWith(
                [deferred],
                "Status fora do fluxo do board"
            );
            expect(
                screen.getByRole("heading", {
                    level: 3,
                    name: STATUS_GROUP,
                })
            ).toBeTruthy();
        });

        it("draws nothing without the callbacks, nor in other groups", () => {
            renderList([deferred]);
            expect(screen.queryByText("Descartar")).toBeNull();
            expect(screen.queryByText("Descartar todas")).toBeNull();
            cleanup();

            renderList([open, waiting], {
                onDiscard: vi.fn(),
                onDiscardAll: vi.fn(),
            });
            expect(screen.queryByText("Descartar")).toBeNull();
            expect(screen.queryByText("Descartar todas")).toBeNull();
        });
    });
});
