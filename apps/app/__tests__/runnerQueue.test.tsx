import type { RunnerQueueItemDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queueMock, runnersMock, reorderMock } = vi.hoisted(() => ({
    queueMock: vi.fn(),
    runnersMock: vi.fn(),
    reorderMock: vi.fn(),
}));

vi.mock("@/shared/hooks/useListRunnerQueue", () => ({
    useListRunnerQueue: () => queueMock(),
}));
vi.mock("@/shared/hooks/useListRunners", () => ({
    useListRunners: () => runnersMock(),
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/(hooks)/useReorderRunnerQueue",
    () => ({ useReorderRunnerQueue: () => reorderMock() })
);
vi.mock("@/shared/providers/DisplayTimeZoneProvider", () => ({
    useDisplayTimeZone: () => "UTC",
}));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh: vi.fn(), back: vi.fn() }),
}));

const { RunnerQueueClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/RunnerQueueClient"
);

const item = (
    runId: string,
    overrides: Partial<RunnerQueueItemDTO> = {}
): RunnerQueueItemDTO => ({
    runId,
    kind: "card",
    boardId: "b1",
    boardName: "acme/app",
    cardId: `b1__${runId}`,
    slug: runId,
    discoveryId: null,
    auditId: null,
    stageKey: "develop",
    status: "waiting",
    resumesAt: null,
    pinnedRunnerName: null,
    ...overrides,
});

const RETRY_TEXT = /Nova tentativa às/;
const mutate = vi.fn();

const givenQueue = (
    waiting: RunnerQueueItemDTO[],
    held: RunnerQueueItemDTO[] = []
) =>
    queueMock.mockReturnValue({
        data: { waiting, held },
        isLoading: false,
        error: null,
    });

beforeEach(() => {
    mutate.mockReset();
    reorderMock.mockReturnValue({ mutate, isPending: false });
    runnersMock.mockReturnValue({ data: [] });
});

afterEach(cleanup);

const queueRows = () =>
    within(
        screen.getByRole("list", { name: "Fila de execuções" })
    ).getAllByRole("listitem");

describe("RunnerQueueClient", () => {
    it("lists the runs in order with their board, stage and status", () => {
        givenQueue([item("alpha"), item("beta")]);
        render(<RunnerQueueClient />);

        const rows = queueRows();
        expect(rows).toHaveLength(2);
        expect(rows[0]?.textContent).toContain("alpha");
        expect(rows[0]?.textContent).toContain("develop");
        expect(rows[0]?.textContent).toContain("No board acme/app");
        expect(rows[0]?.textContent).toContain("Esperando runner");
        expect(
            screen
                .getAllByRole("link", { name: "Abrir" })[0]
                ?.getAttribute("href")
        ).toBe("/pt-br/boards/b1/cards/alpha");
    });

    it("moves a run down by the button, saves the new order and announces it", () => {
        givenQueue([item("alpha"), item("beta"), item("gamma")]);
        render(<RunnerQueueClient />);

        fireEvent.click(
            screen.getByRole("button", { name: "Mover alpha para baixo" })
        );

        expect(mutate).toHaveBeenCalledWith(["beta", "alpha", "gamma"]);
        expect(screen.getByText("alpha agora na posição 2 de 3.")).toBeTruthy();
    });

    it("disables the move up button of the first run and move down of the last", () => {
        givenQueue([item("alpha"), item("beta")]);
        render(<RunnerQueueClient />);

        expect(
            (
                screen.getByRole("button", {
                    name: "Mover alpha para cima",
                }) as HTMLButtonElement
            ).disabled
        ).toBe(true);
        expect(
            (
                screen.getByRole("button", {
                    name: "Mover beta para baixo",
                }) as HTMLButtonElement
            ).disabled
        ).toBe(true);
    });

    it("reorders by dragging a row onto another", () => {
        givenQueue([item("alpha"), item("beta"), item("gamma")]);
        render(<RunnerQueueClient />);
        const rows = queueRows();
        const dataTransfer = { effectAllowed: "" };

        fireEvent.dragStart(rows[2] as HTMLElement, { dataTransfer });
        fireEvent.dragOver(rows[0] as HTMLElement, { dataTransfer });
        fireEvent.drop(rows[0] as HTMLElement, { dataTransfer });

        expect(mutate).toHaveBeenCalledWith(["gamma", "alpha", "beta"]);
    });

    it("shows retry time, the pinned runner and the missing discovery runner", () => {
        givenQueue([
            item("retry", {
                status: "retry",
                resumesAt: "2026-12-18T15:30:00.000Z",
            }),
            item("pinned", { pinnedRunnerName: "mac-a" }),
            item("disc", { kind: "discovery", slug: "", cardId: "" }),
        ]);
        render(<RunnerQueueClient />);

        expect(screen.getByText(RETRY_TEXT)).toBeTruthy();
        expect(screen.getByText("Só no runner mac-a")).toBeTruthy();
        expect(
            screen.getByText(
                "Precisa de um runner que rode descobertas e auditorias"
            )
        ).toBeTruthy();
    });

    it("lists runs held by the column limit apart, without position controls", () => {
        givenQueue([item("alpha")], [item("held", { status: "held_by_wip" })]);
        render(<RunnerQueueClient />);

        expect(screen.getByText("Retidas pelo limite da coluna")).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: "Mover held para cima" })
        ).toBeNull();
        expect(screen.getByText("Na fila da coluna")).toBeTruthy();
    });

    it("shows the empty state with nothing waiting", () => {
        givenQueue([]);
        render(<RunnerQueueClient />);

        expect(screen.getByText("Nada esperando runner")).toBeTruthy();
        expect(
            screen.queryByRole("list", { name: "Fila de execuções" })
        ).toBeNull();
    });
});
