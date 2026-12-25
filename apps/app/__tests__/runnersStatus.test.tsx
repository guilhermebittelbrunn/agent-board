import type { RunnerDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listRunnersMock, paramsMock } = vi.hoisted(() => ({
    listRunnersMock: vi.fn(),
    paramsMock: vi.fn(),
}));

vi.mock("@/shared/hooks/useListRunners", () => ({
    useListRunners: (options: unknown) => listRunnersMock(options),
}));
vi.mock("next/navigation", () => ({
    useParams: () => paramsMock(),
}));

const { default: RunnersStatus } = await import(
    "@/shared/components/runners/RunnersStatus"
);
const { onlineSlots, runnerAvailability } = await import(
    "@/shared/lib/runnerAvailability"
);

function runner(id: string, overrides: Partial<RunnerDTO> = {}): RunnerDTO {
    return {
        id,
        name: `mac-${id}`,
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

const BUSY_RUN = {
    kind: "card" as const,
    boardId: "b1",
    boardName: "acme/app",
    cardId: "b1__login",
    slug: "login",
    stageKey: "develop",
};

function givenRunners(runners: RunnerDTO[] | null) {
    listRunnersMock.mockReturnValue({
        data: runners ?? [],
        isSuccess: runners !== null,
    });
}

const TRIGGER_NAME = /^Runners/;
const trigger = () => screen.getByRole("button", { name: TRIGGER_NAME });

beforeEach(() => {
    listRunnersMock.mockReset();
    paramsMock.mockReturnValue({ locale: "pt-br" });
});
afterEach(cleanup);

const BIG_RUNNER_SLOTS = 3;
const VERSION_LINE = /^Versão/;
const INTRO_TITLE = "Seus runners";

describe("runnerAvailability", () => {
    it("is free while an online runner has no run", () => {
        expect(
            runnerAvailability([
                runner("a", { currentRuns: [BUSY_RUN] }),
                runner("b"),
            ])
        ).toEqual({ online: 2, busy: 1, tone: "free" });
    });

    it("stays free while a runner with two slots has one run", () => {
        expect(
            runnerAvailability([
                runner("a", { slots: 2, currentRuns: [BUSY_RUN] }),
            ])
        ).toEqual({ online: 1, busy: 1, tone: "free" });
    });

    it("is busy once a runner with two slots has two runs", () => {
        expect(
            runnerAvailability([
                runner("a", {
                    slots: 2,
                    currentRuns: [BUSY_RUN, { ...BUSY_RUN, slug: "other" }],
                }),
            ]).tone
        ).toBe("busy");
    });

    it("counts only the slots of online runners", () => {
        expect(
            onlineSlots([
                runner("a", { slots: BIG_RUNNER_SLOTS }),
                runner("b", { slots: BIG_RUNNER_SLOTS, online: false }),
                runner("c"),
            ])
        ).toBe(BIG_RUNNER_SLOTS + 1);
    });

    it("is busy when every online runner is on a run, ignoring offline ones", () => {
        expect(
            runnerAvailability([
                runner("a", { currentRuns: [BUSY_RUN] }),
                runner("b", { online: false }),
            ])
        ).toEqual({ online: 1, busy: 1, tone: "busy" });
    });

    it("is offline with no runner online", () => {
        expect(runnerAvailability([runner("a", { online: false })]).tone).toBe(
            "offline"
        );
        expect(runnerAvailability([]).tone).toBe("offline");
    });
});

describe("RunnersStatus", () => {
    it("polls every 2 min while closed and renders nothing before the first answer", () => {
        givenRunners(null);
        const { container } = render(<RunnersStatus />);

        expect(listRunnersMock).toHaveBeenCalledWith({
            poll: true,
            intervalMs: 120_000,
            refetchOnFocus: false,
        });
        expect(container.innerHTML).toBe("");
    });

    it("names online and busy runners for screen readers, with the free tone", () => {
        givenRunners([
            runner("a", { currentRuns: [BUSY_RUN] }),
            runner("b"),
            runner("c", { online: false }),
        ]);
        render(<RunnersStatus />);

        expect(trigger().getAttribute("aria-label")).toBe(
            "Runners: 2 online · 1 em uso"
        );
        expect(trigger().getAttribute("data-runners-tone")).toBe("free");
        expect(screen.getByText("2 online · 1 em uso")).toBeTruthy();
    });

    it("with compact, drops the text summary and keeps the count", () => {
        givenRunners([runner("a"), runner("b")]);
        render(<RunnersStatus compact />);

        expect(screen.queryByText("2 online · 0 em uso")).toBeNull();
        expect(trigger().textContent).toBe("2");
    });

    it("turns amber when every online runner is busy", () => {
        givenRunners([runner("a", { currentRuns: [BUSY_RUN] })]);
        render(<RunnersStatus />);

        expect(trigger().getAttribute("data-runners-tone")).toBe("busy");
    });

    it("lists one link per run of a runner with several slots", () => {
        givenRunners([
            runner("a", {
                slots: 2,
                currentRuns: [BUSY_RUN, { ...BUSY_RUN, slug: "signup" }],
            }),
        ]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        expect(
            screen.getByRole("link", { name: "Rodando login · develop" })
        ).toBeTruthy();
        expect(
            screen.getByRole("link", { name: "Rodando signup · develop" })
        ).toBeTruthy();
    });

    it("lists what each runner is running, with a link to the card", () => {
        givenRunners([runner("a", { currentRuns: [BUSY_RUN] })]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        const link = screen.getByRole("link", {
            name: "Rodando login · develop",
        });
        expect(link.getAttribute("href")).toBe("/pt-br/boards/b1/cards/login");
        expect(screen.queryByText(VERSION_LINE)).toBeNull();
        expect(listRunnersMock).toHaveBeenLastCalledWith({
            poll: true,
            intervalMs: 15_000,
            refetchOnFocus: true,
        });
        expect(screen.queryByText("agent-board-runner start")).toBeNull();
    });

    it("labels an audit run with the audit copy and links to the board", () => {
        givenRunners([
            runner("a", {
                currentRuns: [
                    {
                        kind: "audit",
                        boardId: "b1",
                        boardName: "acme/app",
                        cardId: "a1",
                        slug: "",
                        stageKey: "spec",
                    },
                ],
            }),
        ]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        const link = screen.getByRole("link", {
            name: "Rodando a auditoria do backlog",
        });
        expect(link.getAttribute("href")).toBe("/pt-br/boards/b1");
    });

    it("warns about a runner that does not take discoveries and shows how to update", () => {
        givenRunners([runner("old", { version: null, kinds: ["card"] })]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        expect(
            screen.getByText("Desatualizado: não pega descobertas de tarefas")
        ).toBeTruthy();
        expect(screen.queryByText(VERSION_LINE)).toBeNull();
        expect(
            screen.getByText(
                "git pull && pnpm install && pnpm --filter runner install-bin"
            )
        ).toBeTruthy();
    });

    it("opens straight on the runners while one is online", () => {
        givenRunners([runner("a")]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        expect(screen.queryByText(INTRO_TITLE)).toBeNull();
    });

    it("keeps the title with no runner registered or with all offline", () => {
        givenRunners([]);
        const first = render(<RunnersStatus />);
        fireEvent.click(trigger());
        expect(screen.getByText(INTRO_TITLE)).toBeTruthy();
        first.unmount();

        givenRunners([runner("a", { online: false })]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());
        expect(screen.getByText(INTRO_TITLE)).toBeTruthy();
    });

    it("shows one board badge per distinct board, with the full name in the title", () => {
        givenRunners([
            runner("a", {
                slots: 3,
                currentRuns: [
                    BUSY_RUN,
                    { ...BUSY_RUN, slug: "signup" },
                    {
                        ...BUSY_RUN,
                        boardId: "b2",
                        boardName: "acme/a-very-long-board-name",
                    },
                ],
            }),
        ]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        expect(screen.getAllByTitle("acme/app")).toHaveLength(1);
        expect(screen.getByTitle("acme/a-very-long-board-name")).toBeTruthy();
        expect(screen.getByText("No board acme/app")).toBeTruthy();
    });

    it("shows no board badge for an idle runner", () => {
        givenRunners([runner("a")]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        expect(screen.queryByTitle("acme/app")).toBeNull();
    });

    it("with none online, shows the start command and the board runners link", () => {
        paramsMock.mockReturnValue({ locale: "pt-br", id: "b9" });
        givenRunners([runner("a", { online: false })]);
        render(<RunnersStatus />);

        expect(trigger().getAttribute("aria-label")).toBe(
            "Runners: nenhum runner online"
        );
        fireEvent.click(trigger());

        expect(screen.getByText("agent-board-runner start")).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "Runners deste board" })
                .getAttribute("href")
        ).toBe("/pt-br/boards/b9/settings?section=runners");
    });

    it("always links the queue, and leaves the board runners link out outside a board", () => {
        givenRunners([]);
        render(<RunnersStatus />);
        fireEvent.click(trigger());

        expect(
            screen.getByText("Você ainda não registrou nenhum runner.")
        ).toBeTruthy();
        expect(
            screen.queryByRole("link", { name: "Runners deste board" })
        ).toBeNull();
        expect(
            screen.getByRole("link", { name: "Ver fila" }).getAttribute("href")
        ).toBe("/pt-br/runners/queue");
    });
});
