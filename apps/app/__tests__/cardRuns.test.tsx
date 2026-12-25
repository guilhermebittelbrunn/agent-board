import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardRunDTO,
    RunSessionDTO,
} from "@repo/sdk/src/types";
import {
    focusManager,
    QueryClient,
    QueryClientProvider,
} from "@tanstack/react-query";
import {
    act,
    cleanup,
    fireEvent,
    render,
    renderHook,
    screen,
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardRuns } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardRuns";
import { RunSessionLog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunSessionLog";
import { useFindCardRunSessionById } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardRunSessionById";
import { useListCardRuns } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListCardRuns";

const { listRunsMock, findSessionMock } = vi.hoisted(() => ({
    listRunsMock: vi.fn(),
    findSessionMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            listRuns: (...args: unknown[]) => listRunsMock(...args),
            findRunSession: (...args: unknown[]) => findSessionMock(...args),
        },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));
vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => `em-${value}`,
    useFormatDisplayTime: () => (value: string) => `as-${value}`,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const runsCopy = boardsDictionary.cardDetail.runs;

const BOARD_ID = "b1";
const OVERRIDE_FACT = /opus · esforço alto \(trocado no disparo\)/;
const SLUG = "search-cards";
const POLL_MS = 15_000;
const FINISHED_AT = "2026-12-03T10:11:00.000Z";
const DROPPED = 7;
const DENIALS_TOTAL = 3;
const DENIAL_ROWS_WITH_COUNT = 2;
const DENIAL_SUFFIX = /negadas?$/;
const DENIAL_EVENT_SEQ = 5;
const parsed = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [{ key: "develop", column: "Desenvolvendo", command: "/develop" }],
});
if (!parsed.success) {
    throw new Error("invalid config");
}
const board = { id: BOARD_ID, config: parsed.data } as unknown as BoardViewDTO;
const card = { id: `${BOARD_ID}__${SLUG}`, slug: SLUG } as CardDTO;

const run = (overrides: Partial<CardRunDTO> = {}): CardRunDTO => ({
    id: "run1",
    stageKey: "develop",
    command: "/develop",
    trigger: "drag",
    attempt: 1,
    executor: "local",
    requestedExecutor: "auto",
    modelOverride: null,
    status: "finished",
    outcome: "success",
    endReason: "agent",
    cliError: null,
    runnerName: "macbook",
    runnerShortId: "aB12cD",
    queuedAt: "2026-12-03T10:00:00.000Z",
    startedAt: "2026-12-03T10:01:00.000Z",
    finishedAt: FINISHED_AT,
    durationMs: 600_000,
    turns: 12,
    permissionDenials: 0,
    ...overrides,
});

const session = (overrides: Partial<RunSessionDTO> = {}): RunSessionDTO => ({
    runId: "run1",
    recorded: true,
    events: [],
    truncated: false,
    droppedCount: 0,
    closed: true,
    expiresAt: null,
    ...overrides,
});

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const renderWithClient = (ui: ReactNode) => render(ui, { wrapper });

beforeEach(() => {
    client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    listRunsMock.mockReset();
    findSessionMock.mockReset();
    findSessionMock.mockResolvedValue(session());
});

afterEach(() => {
    cleanup();
    client.clear();
    focusManager.setFocused(undefined);
    vi.useRealTimers();
});

describe("card runs hooks", () => {
    it("lists the runs only with a board and a slug", async () => {
        listRunsMock.mockResolvedValue([run()]);

        const { result } = renderHook(() => useListCardRuns(BOARD_ID, SLUG), {
            wrapper,
        });
        await vi.waitFor(() => expect(result.current.data).toHaveLength(1));
        expect(listRunsMock).toHaveBeenCalledWith(BOARD_ID, SLUG);

        listRunsMock.mockClear();
        renderHook(() => useListCardRuns(undefined, SLUG), { wrapper });
        renderHook(() => useListCardRuns(BOARD_ID, undefined), { wrapper });
        expect(listRunsMock).not.toHaveBeenCalled();
    });

    it("reads the session only with a run id", async () => {
        renderHook(
            () => useFindCardRunSessionById(BOARD_ID, SLUG, undefined, run()),
            { wrapper }
        );
        expect(findSessionMock).not.toHaveBeenCalled();

        renderHook(
            () => useFindCardRunSessionById(BOARD_ID, SLUG, "run1", run()),
            { wrapper }
        );
        await vi.waitFor(() =>
            expect(findSessionMock).toHaveBeenCalledWith(BOARD_ID, SLUG, "run1")
        );
    });

    it("polls the session every 15 s while the run lives", async () => {
        vi.useFakeTimers();
        focusManager.setFocused(true);
        findSessionMock.mockResolvedValue(session({ closed: false }));
        const live = run({ status: "running", finishedAt: null });

        renderHook(
            () => useFindCardRunSessionById(BOARD_ID, SLUG, "run1", live),
            { wrapper }
        );
        await act(() => vi.advanceTimersByTimeAsync(0));
        expect(findSessionMock).toHaveBeenCalledTimes(1);
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
        expect(findSessionMock).toHaveBeenCalledTimes(2);
    });

    it("does not poll a finished run whose session is closed", async () => {
        vi.useFakeTimers();
        focusManager.setFocused(true);
        findSessionMock.mockResolvedValue(session({ closed: true }));

        renderHook(
            () =>
                useFindCardRunSessionById(BOARD_ID, SLUG, "run1", {
                    status: "finished",
                    finishedAt: new Date().toISOString(),
                }),
            { wrapper }
        );
        await act(() => vi.advanceTimersByTimeAsync(0));
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 2));
        expect(findSessionMock).toHaveBeenCalledTimes(1);
    });
});

describe("RunSessionLog", () => {
    const renderLog = (target = run()) =>
        renderWithClient(
            <RunSessionLog
                boardId={BOARD_ID}
                boardsDictionary={boardsDictionary}
                run={target}
                slug={SLUG}
            />
        );

    it("shows markup and markdown as literal text", async () => {
        findSessionMock.mockResolvedValue(
            session({
                events: [
                    {
                        seq: 1,
                        at: FINISHED_AT,
                        kind: "text",
                        text: "<script>alert(1)</script> **negrito** [x](http://evil)",
                    },
                    {
                        seq: 2,
                        at: FINISHED_AT,
                        kind: "tool",
                        name: "Bash",
                        detail: "<b>x</b>",
                        subagent: false,
                    },
                ],
            })
        );

        const { container } = renderLog();

        expect(
            await screen.findByText(
                "<script>alert(1)</script> **negrito** [x](http://evil)"
            )
        ).toBeTruthy();
        expect(container.querySelector("script, b, strong, a")).toBeNull();
        expect(screen.getByText("<b>x</b>", { exact: false })).toBeTruthy();
    });

    it("marks a subagent call", async () => {
        findSessionMock.mockResolvedValue(
            session({
                events: [
                    {
                        seq: 1,
                        at: FINISHED_AT,
                        kind: "tool",
                        name: "Read",
                        detail: "a.ts",
                        subagent: true,
                    },
                ],
            })
        );

        renderLog();

        expect(
            await screen.findByText(new RegExp(runsCopy.session.subagent))
        ).toBeTruthy();
    });

    it("warns with the count when events left the record", async () => {
        findSessionMock.mockResolvedValue(
            session({
                truncated: true,
                droppedCount: DROPPED,
                events: [
                    { seq: 8, at: FINISHED_AT, kind: "text", text: "fim" },
                ],
            })
        );

        renderLog();

        expect(
            await screen.findByText(
                runsCopy.session.truncated.replace("{count}", String(DROPPED))
            )
        ).toBeTruthy();
    });

    it("says why there is no record", async () => {
        findSessionMock.mockResolvedValue(session({ recorded: false }));

        renderLog(run({ executor: "cloud" }));

        expect(
            await screen.findByText(runsCopy.session.empty.cloud)
        ).toBeTruthy();
    });
});

describe("RunSessionLog permission denials", () => {
    const denial = (
        seq: number,
        overrides: Record<string, unknown> = {}
    ): RunSessionDTO["events"][number] =>
        ({
            seq,
            at: FINISHED_AT,
            kind: "denial",
            name: "Bash",
            detail: "pnpm e2e",
            subagent: false,
            blockedBy: null,
            rules: ["Bash(pnpm e2e)"],
            ...overrides,
        }) as RunSessionDTO["events"][number];
    const renderLog = (denials: number) =>
        renderWithClient(
            <RunSessionLog
                boardId={BOARD_ID}
                boardsDictionary={boardsDictionary}
                run={run({ permissionDenials: denials })}
                slug={SLUG}
            />
        );

    it("lists the rule with a copy button and the event in the timeline", async () => {
        findSessionMock.mockResolvedValue(session({ events: [denial(1)] }));

        renderLog(1);

        expect(
            await screen.findByText(runsCopy.session.denials.title)
        ).toBeTruthy();
        expect(screen.getByText("Bash(pnpm e2e)")).toBeTruthy();
        expect(
            screen.getByRole("button", {
                name: runsCopy.session.denials.copyAria.replace(
                    "{rule}",
                    "Bash(pnpm e2e)"
                ),
            })
        ).toBeTruthy();
        expect(screen.getByText(runsCopy.session.deniedEvent)).toBeTruthy();
    });

    it("explains a runner block without a copy button", async () => {
        findSessionMock.mockResolvedValue(
            session({
                events: [denial(1, { blockedBy: "runner", rules: [] })],
            })
        );

        renderLog(1);

        expect(
            await screen.findByText(runsCopy.session.denials.blockedBy.runner)
        ).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.queryByText(runsCopy.session.denials.noRule)).toBeNull();
    });

    it("says when no rule is safe to suggest", async () => {
        findSessionMock.mockResolvedValue(
            session({ events: [denial(1, { rules: [] })] })
        );

        renderLog(1);

        expect(
            await screen.findByText(runsCopy.session.denials.noRule)
        ).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("says how many denials left the record", async () => {
        findSessionMock.mockResolvedValue(
            session({ events: [denial(DENIAL_EVENT_SEQ)] })
        );

        renderLog(DENIALS_TOTAL);

        expect(
            await screen.findByText(
                runsCopy.session.denials.missing.replace("{count}", "2")
            )
        ).toBeTruthy();
    });

    it("shows no block for a run without denials", async () => {
        findSessionMock.mockResolvedValue(
            session({
                events: [{ seq: 1, at: FINISHED_AT, kind: "text", text: "oi" }],
            })
        );

        renderLog(0);

        await screen.findByText("oi");
        expect(screen.queryByText(runsCopy.session.denials.title)).toBeNull();
    });
});

function OpenableRuns({ focusRunId }: { focusRunId?: string }) {
    const [openRunId, setOpenRunId] = useState(focusRunId ?? "");
    return (
        <CardRuns
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
            focusRunId={focusRunId}
            onOpenRun={setOpenRunId}
            openRunId={openRunId}
        />
    );
}

describe("CardRuns", () => {
    const renderRuns = (focusRunId?: string) =>
        renderWithClient(<OpenableRuns focusRunId={focusRunId} />);

    it("expands and focuses the run a link asked for, and ignores an unknown one", async () => {
        listRunsMock.mockResolvedValue([run(), run({ id: "run2" })]);
        findSessionMock.mockResolvedValue({ recorded: false, events: [] });
        renderRuns("run2");

        const rows = await screen.findAllByRole("button");
        expect(document.activeElement).toBe(rows[1]);
        expect(rows[1].getAttribute("aria-expanded")).toBe("true");

        cleanup();
        renderRuns("gone");
        for (const row of await screen.findAllByRole("button")) {
            expect(row.getAttribute("aria-expanded")).toBe("false");
        }
    });

    it("shows the empty state for a card that never ran", async () => {
        listRunsMock.mockResolvedValue([]);

        renderRuns();

        expect(await screen.findByText(runsCopy.empty)).toBeTruthy();
    });

    it("shows the translated error when the list fails", async () => {
        listRunsMock.mockRejectedValue(new Error("boom"));

        renderRuns();

        expect(await screen.findByText("boom")).toBeTruthy();
    });

    it("shows the denial count on the run row only above zero", async () => {
        listRunsMock.mockResolvedValue([
            run({ id: "run3", permissionDenials: 3 }),
            run({ id: "run2", permissionDenials: 1 }),
            run({ id: "run1" }),
        ]);

        renderRuns();

        expect(
            await screen.findByText(
                runsCopy.permissionDenials.replace("{count}", "3")
            )
        ).toBeTruthy();
        expect(screen.getByText(runsCopy.permissionDenialsOne)).toBeTruthy();
        expect(screen.getAllByText(DENIAL_SUFFIX)).toHaveLength(
            DENIAL_ROWS_WITH_COUNT
        );
    });

    it("shows the model override only on the run that has one", async () => {
        listRunsMock.mockResolvedValue([
            run({
                id: "run2",
                modelOverride: { model: "opus", effort: "high" },
            }),
            run({ id: "run1" }),
        ]);

        renderRuns();

        await screen.findAllByRole("button");
        expect(screen.getAllByText(OVERRIDE_FACT)).toHaveLength(1);
    });

    it("lists a row per run and reads the session only of the opened one", async () => {
        listRunsMock.mockResolvedValue([
            run({
                id: "run2",
                attempt: 2,
                endReason: "turn_limit",
                outcome: "failed",
            }),
            run({ id: "run1" }),
        ]);

        renderRuns();

        const rows = await screen.findAllByRole("button");
        expect(rows).toHaveLength(2);
        expect(screen.getByText("Tentativa 2")).toBeTruthy();
        expect(screen.getByText("Limite de turnos")).toBeTruthy();
        expect(findSessionMock).not.toHaveBeenCalled();

        fireEvent.click(rows[1]);
        await vi.waitFor(() =>
            expect(findSessionMock).toHaveBeenCalledTimes(1)
        );
        expect(findSessionMock).toHaveBeenCalledWith(BOARD_ID, SLUG, "run1");
    });
});
