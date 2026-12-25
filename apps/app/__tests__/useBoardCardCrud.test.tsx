import type { CardDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardCardCrud } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud";
import { queryKeys } from "@/shared/lib/queryKeys";

const {
    syncMock,
    reorderMock,
    moveMock,
    triggerMock,
    stopMock,
    discardMock,
    runNowMock,
    openPullRequestMock,
    markInfraPendingMock,
    startOnReleaseMock,
    pullRequestMocks,
    successAlertMock,
    errorAlertMock,
} = vi.hoisted(() => ({
    openPullRequestMock: vi.fn(),
    markInfraPendingMock: vi.fn(),
    startOnReleaseMock: vi.fn(),
    pullRequestMocks: {
        syncPullRequest: vi.fn(),
        markPullRequestReady: vi.fn(),
        updatePullRequestBranch: vi.fn(),
        mergePullRequest: vi.fn(),
        resolvePullRequestConflicts: vi.fn(),
    },
    syncMock: vi.fn(),
    reorderMock: vi.fn(),
    moveMock: vi.fn(),
    triggerMock: vi.fn(),
    stopMock: vi.fn(),
    discardMock: vi.fn(),
    runNowMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            sync: (...args: unknown[]) => syncMock(...args),
            reorder: (...args: unknown[]) => reorderMock(...args),
            move: (...args: unknown[]) => moveMock(...args),
            trigger: (...args: unknown[]) => triggerMock(...args),
            stop: (...args: unknown[]) => stopMock(...args),
            discard: (...args: unknown[]) => discardMock(...args),
            runNow: (...args: unknown[]) => runNowMock(...args),
            setStartOnRelease: (...args: unknown[]) =>
                startOnReleaseMock(...args),
            markInfraPending: (...args: unknown[]) =>
                markInfraPendingMock(...args),
            openPullRequest: (...args: unknown[]) =>
                openPullRequestMock(...args),
            syncPullRequest: (...args: unknown[]) =>
                pullRequestMocks.syncPullRequest(...args),
            markPullRequestReady: (...args: unknown[]) =>
                pullRequestMocks.markPullRequestReady(...args),
            updatePullRequestBranch: (...args: unknown[]) =>
                pullRequestMocks.updatePullRequestBranch(...args),
            mergePullRequest: (...args: unknown[]) =>
                pullRequestMocks.mergePullRequest(...args),
            resolvePullRequestConflicts: (...args: unknown[]) =>
                pullRequestMocks.resolvePullRequestConflicts(...args),
        },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));

const SHA_LENGTH = 40;
const BOARD_ID = "agent-board-demo--sample-app";

const PR_NUMBER = 12;

const card = (slug: string, overrides: Partial<CardDTO> = {}): CardDTO => ({
    id: `${BOARD_ID}__${slug}`,
    boardId: BOARD_ID,
    slug,
    title: slug,
    spec: {
        path: `specs/features/${slug}.md`,
        sha: "x",
        status: "approved",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    ready: true,
    orphan: false,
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
    doneBySync: false,
    discard: null,
    cycleId: null,
    reworkLoops: 0,
    retries: 0,
    order: 0,
    branch: `feat/${slug}`,
    movedAt: null,
    syncedAt: "2026-11-26T10:00:00.000Z",
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
});

const PLURAL_SUSPECTS = 3;

const INITIAL = [
    card("a", { order: 0 }),
    card("b", { order: 1 }),
    card("c", { order: 2 }),
];

const apiError = (code: string) =>
    Object.assign(new Error(code), {
        isAxiosError: true,
        response: { status: 409, data: { error: { code } } },
    });

/** Settles a promise the test controls, to look at the cache while the request is in flight. */
function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

const cardsKey = queryKeys.boards.cards(BOARD_ID);
const cached = () => queryClient.getQueryData<CardDTO[]>(cardsKey) ?? [];
const orderOf = (slug: string) =>
    cached().find((item) => item.slug === slug)?.order;
const cardsInvalidated = () =>
    queryClient.getQueryState(cardsKey)?.isInvalidated ?? false;

beforeEach(() => {
    for (const mock of [
        syncMock,
        reorderMock,
        moveMock,
        triggerMock,
        stopMock,
        discardMock,
        runNowMock,
        openPullRequestMock,
        markInfraPendingMock,
        startOnReleaseMock,
        ...Object.values(pullRequestMocks),
        successAlertMock,
        errorAlertMock,
    ]) {
        mock.mockReset();
    }
    queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    queryClient.setQueryData(cardsKey, INITIAL);
});

describe("useBoardCardCrud markInfraPendingMutation", () => {
    const eventsKey = queryKeys.boards.cardEvents(BOARD_ID, "a");
    const cyclesKey = queryKeys.boards.cycles(BOARD_ID);
    const input = { slug: "a", eventId: "e1", index: 0, done: true };

    it("calls the SDK and reads the card's events and the cycles again", async () => {
        markInfraPendingMock.mockResolvedValue({});
        queryClient.setQueryData(eventsKey, []);
        queryClient.setQueryData(cyclesKey, []);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.markInfraPendingMutation.mutateAsync(input)
        );

        expect(markInfraPendingMock).toHaveBeenCalledWith(BOARD_ID, "a", {
            eventId: "e1",
            index: 0,
            done: true,
        });
        expect(successAlertMock).toHaveBeenCalledWith(
            "Pendência marcada como feita."
        );
        expect(queryClient.getQueryState(eventsKey)?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(cyclesKey)?.isInvalidated).toBe(true);
    });

    it("says the item was reopened", async () => {
        markInfraPendingMock.mockResolvedValue({});
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.markInfraPendingMutation.mutateAsync({
                ...input,
                done: false,
            })
        );

        expect(successAlertMock).toHaveBeenCalledWith("Pendência reaberta.");
    });

    it("shows the error and reads the events again when the item is gone", async () => {
        markInfraPendingMock.mockRejectedValue(
            apiError("CARD_INFRA_PENDING_NOT_FOUND")
        );
        queryClient.setQueryData(eventsKey, []);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.markInfraPendingMutation
                .mutateAsync(input)
                .catch(() => null);
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            expect.stringContaining("não está mais no relatório")
        );
        expect(queryClient.getQueryState(eventsKey)?.isInvalidated).toBe(true);
    });
});

describe("useBoardCardCrud discardManyMutation", () => {
    const discarded = (slug: string) =>
        card(slug, { lane: "discarded", state: "idle" });

    it("stores each discarded card and reports a batch without refusals", async () => {
        discardMock.mockImplementation((_boardId: string, slug: string) =>
            Promise.resolve(discarded(slug))
        );
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        let outcome: unknown;
        await act(async () => {
            outcome = await result.current.discardManyMutation.mutateAsync({
                cards: [INITIAL[0] as CardDTO, INITIAL[1] as CardDTO],
                reason: "Fora do fluxo",
            });
        });

        expect(discardMock).toHaveBeenCalledTimes(2);
        expect(discardMock).toHaveBeenCalledWith(BOARD_ID, "a", {
            reason: "Fora do fluxo",
        });
        expect(outcome).toMatchObject({ discarded: 2, total: 2, refused: [] });
        expect(
            cached()
                .filter((item) => item.lane === "discarded")
                .map((item) => item.slug)
        ).toEqual(["a", "b"]);
        expect(cardsInvalidated()).toBe(false);
        expect(errorAlertMock).not.toHaveBeenCalled();
    });

    it("keeps going after a refusal, translates it and reads the board again", async () => {
        discardMock.mockImplementation((_boardId: string, slug: string) =>
            slug === "b"
                ? Promise.reject(apiError("CARD_RUN_ACTIVE"))
                : Promise.resolve(discarded(slug))
        );
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        let outcome:
            | {
                  discarded: number;
                  total: number;
                  refused: { card: CardDTO; message: string }[];
              }
            | undefined;
        await act(async () => {
            outcome = await result.current.discardManyMutation.mutateAsync({
                cards: INITIAL,
                reason: "Fora do fluxo",
            });
        });

        expect(discardMock).toHaveBeenCalledTimes(PLURAL_SUSPECTS);
        expect(outcome?.discarded).toBe(2);
        expect(outcome?.total).toBe(PLURAL_SUSPECTS);
        expect(outcome?.refused).toHaveLength(1);
        expect(outcome?.refused[0]?.card.slug).toBe("b");
        expect(outcome?.refused[0]?.message).not.toContain("CARD_RUN_ACTIVE");
        expect(outcome?.refused[0]?.message.length).toBeGreaterThan(0);
        expect(
            cached()
                .filter((item) => item.lane === "discarded")
                .map((item) => item.slug)
        ).toEqual(["a", "c"]);
        expect(cardsInvalidated()).toBe(true);
    });
});

describe("useBoardCardCrud", () => {
    it("reorders at once, before the API answers", async () => {
        const request = deferred<CardDTO[]>();
        reorderMock.mockReturnValue(request.promise);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        let pending: Promise<unknown> = Promise.resolve();
        await act(async () => {
            pending = result.current.reorderMutation.mutateAsync([
                "c",
                "a",
                "b",
            ]);
            await Promise.resolve();
        });

        expect(reorderMock).toHaveBeenCalledWith(BOARD_ID, {
            slugs: ["c", "a", "b"],
        });
        expect(orderOf("c")).toBe(0);
        expect(orderOf("b")).toBe(2);

        await act(async () => {
            request.resolve([card("c", { order: 0 })]);
            await pending;
        });
        expect(cached().map((item) => item.slug)).toEqual(["c"]);
    });

    it("puts the old order back and reads the board again when the API refuses", async () => {
        reorderMock.mockRejectedValue(apiError("CARD_ORDER_STALE"));
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.reorderMutation.mutateAsync(["c", "a", "b"])
            ).rejects.toThrow("CARD_ORDER_STALE");
        });

        expect(cached()).toEqual(INITIAL);
        expect(cardsInvalidated()).toBe(true);
        expect(errorAlertMock).toHaveBeenCalledWith(
            "O quadro mudou enquanto você reordenava. Ele foi atualizado; tente de novo."
        );
    });

    it("moves a stage card back to Tasks idle at once and keeps the server's answer", async () => {
        queryClient.setQueryData(cardsKey, [
            card("a", { lane: "stage", stageKey: "develop", state: "failed" }),
            ...INITIAL.slice(1),
        ]);
        const moved = card("a", {
            order: 3,
            movedAt: "2026-11-26T11:00:00.000Z",
        });
        const request = deferred<CardDTO>();
        moveMock.mockReturnValue(request.promise);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        let pending: Promise<unknown> = Promise.resolve();
        act(() => {
            pending = result.current.moveMutation.mutateAsync({
                card: cached()[0] as CardDTO,
                target: { lane: "tasks" },
            });
        });
        await vi.waitFor(() =>
            expect(cached().find((item) => item.slug === "a")).toMatchObject({
                lane: "tasks",
                stageKey: null,
                state: "idle",
                order: 3,
            })
        );
        await act(async () => {
            request.resolve(moved);
            await pending;
        });

        expect(moveMock).toHaveBeenCalledWith(BOARD_ID, "a", { lane: "tasks" });
        expect(cached().find((item) => item.slug === "a")).toEqual(moved);
        expect(
            queryClient.getQueryData(queryKeys.boards.card(BOARD_ID, "a"))
        ).toEqual(moved);
        expect(cardsInvalidated()).toBe(false);
    });

    it("queues a triggered card in its stage at once and keeps the server's answer", async () => {
        const started = card("a", {
            lane: "stage",
            stageKey: "analyze",
            state: "running",
            activeRunId: "r1",
        });
        const request = deferred<{ card: CardDTO; run: { id: string } }>();
        triggerMock.mockReturnValue(request.promise);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        let pending: Promise<unknown> = Promise.resolve();
        act(() => {
            pending = result.current.triggerMutation.mutateAsync({
                card: INITIAL[0] as CardDTO,
                stageKey: "analyze",
            });
        });
        await vi.waitFor(() =>
            expect(cached().find((item) => item.slug === "a")).toMatchObject({
                lane: "stage",
                stageKey: "analyze",
                state: "queued",
            })
        );
        await act(async () => {
            request.resolve({ card: started, run: { id: "r1" } });
            await pending;
        });

        expect(triggerMock).toHaveBeenCalledWith(BOARD_ID, "a", {
            stageKey: "analyze",
        });
        expect(moveMock).not.toHaveBeenCalled();
        expect(cached().find((item) => item.slug === "a")).toEqual(started);
        expect(
            queryClient.getQueryData(queryKeys.boards.card(BOARD_ID, "a"))
        ).toEqual(started);
    });

    it.each([
        {
            label: "sends the request along with the stage",
            feedback: "dividir em duas fatias",
            body: { stageKey: "analyze", feedback: "dividir em duas fatias" },
        },
        {
            label: "leaves the field out when the request is empty",
            feedback: "",
            body: { stageKey: "analyze" },
        },
        {
            label: "leaves the field out when no request is given",
            feedback: undefined,
            body: { stageKey: "analyze" },
        },
    ])("$label", async ({ feedback, body }) => {
        triggerMock.mockResolvedValue({
            card: card("a", {
                lane: "stage",
                stageKey: "analyze",
                state: "running",
            }),
            run: { id: "r1" },
        });
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.triggerMutation.mutateAsync({
                card: INITIAL[0] as CardDTO,
                stageKey: "analyze",
                feedback,
            });
        });

        expect(triggerMock).toHaveBeenCalledWith(BOARD_ID, "a", body);
    });

    it.each([
        {
            label: "sends the model and effort chosen for the run",
            choice: { model: "opus", effort: "high" } as const,
            body: { stageKey: "analyze", model: "opus", effort: "high" },
        },
        {
            label: "sends only the field that was changed",
            choice: { effort: "max" } as const,
            body: { stageKey: "analyze", effort: "max" },
        },
        {
            label: "leaves both fields out when nothing was changed",
            choice: {},
            body: { stageKey: "analyze" },
        },
    ])("$label", async ({ choice, body }) => {
        triggerMock.mockResolvedValue({
            card: card("a", {
                lane: "stage",
                stageKey: "analyze",
                state: "running",
            }),
            run: { id: "r1" },
        });
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.triggerMutation.mutateAsync({
                card: INITIAL[0] as CardDTO,
                stageKey: "analyze",
                ...choice,
            });
        });

        const sent = triggerMock.mock.calls.at(-1)?.[2] as Record<
            string,
            unknown
        >;
        expect(sent).toEqual(body);
    });

    it("rolls a refused trigger back and reads the board again", async () => {
        triggerMock.mockRejectedValue(apiError("CARD_RUN_ACTIVE"));
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.triggerMutation.mutateAsync({
                    card: INITIAL[0] as CardDTO,
                    stageKey: "analyze",
                })
            ).rejects.toThrow("CARD_RUN_ACTIVE");
        });

        expect(cached()).toEqual(INITIAL);
        expect(cardsInvalidated()).toBe(true);
        expect(errorAlertMock).toHaveBeenCalledTimes(1);
    });

    it("stores the stopped card the server answers", async () => {
        const stopped = card("a", {
            lane: "stage",
            stageKey: "analyze",
            state: "idle",
        });
        stopMock.mockResolvedValue(stopped);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.stopMutation.mutateAsync(INITIAL[0] as CardDTO)
        );

        expect(stopMock).toHaveBeenCalledWith(BOARD_ID, "a");
        expect(cached().find((item) => item.slug === "a")).toEqual(stopped);
    });

    it("stores the card that runs now and shows the translated refusal", async () => {
        const started = card("a", {
            lane: "stage",
            stageKey: "analyze",
            state: "running",
        });
        runNowMock.mockResolvedValueOnce(started);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.runNowMutation.mutateAsync(INITIAL[0] as CardDTO)
        );

        expect(runNowMock).toHaveBeenCalledWith(BOARD_ID, "a");
        expect(cached().find((item) => item.slug === "a")).toEqual(started);

        runNowMock.mockRejectedValueOnce(apiError("CARD_RUN_NOT_WAITING"));
        await act(async () => {
            await result.current.runNowMutation
                .mutateAsync(INITIAL[0] as CardDTO)
                .catch(() => null);
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            "Esta etapa já começou ou não está esperando a hora dela."
        );
        expect(cardsInvalidated()).toBe(true);
    });

    it("rolls a refused move back", async () => {
        moveMock.mockRejectedValue(apiError("CARD_NOT_READY"));
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.moveMutation.mutateAsync({
                    card: INITIAL[1] as CardDTO,
                    target: { lane: "done" },
                })
            ).rejects.toThrow("CARD_NOT_READY");
        });

        expect(cached()).toEqual(INITIAL);
        expect(errorAlertMock).toHaveBeenCalledWith(
            "Este card ainda não está pronto para sair de Tarefas."
        );
    });

    it("stores the synced cards, refreshes the board and reports the summary", async () => {
        const backlogSync = {
            indexPath: "specs/BACKLOG.md",
            indexSha: "abc",
            ref: "main",
            syncedAt: "2026-11-26T12:00:00.000Z",
            specCount: 5,
        };
        queryClient.setQueryData(queryKeys.boards.detail(BOARD_ID), {
            id: BOARD_ID,
            backlogSync: null,
        });
        syncMock.mockResolvedValue({
            created: 2,
            updated: 1,
            orphaned: 0,
            unchanged: 0,
            skipped: [],
            cards: [card("z")],
            backlogSync,
        });
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() => result.current.syncMutation.mutateAsync());

        expect(cached().map((item) => item.slug)).toEqual(["z"]);
        expect(
            queryClient.getQueryData(queryKeys.boards.detail(BOARD_ID))
        ).toMatchObject({ backlogSync });
        expect(
            queryClient.getQueryState(queryKeys.boards.detail(BOARD_ID))
                ?.isInvalidated
        ).toBe(true);
        expect(successAlertMock).toHaveBeenCalledWith(
            "Backlog sincronizado: 2 criados, 1 atualizados, 0 órfãos."
        );
    });

    it.each([
        [
            1,
            "Backlog sincronizado: 2 criados, 1 atualizados, 0 órfãos. 1 spec parece entregue e não foi arquivada.",
        ],
        [
            PLURAL_SUSPECTS,
            "Backlog sincronizado: 2 criados, 1 atualizados, 0 órfãos. 3 specs parecem entregues e não foram arquivadas.",
        ],
    ])(
        "reports %s suspected spec(s) in the sync toast and reads the audit again",
        async (suspectTotal, message) => {
            queryClient.setQueryData(queryKeys.boards.detail(BOARD_ID), {
                id: BOARD_ID,
                backlogSync: null,
            });
            syncMock.mockResolvedValue({
                created: 2,
                updated: 1,
                orphaned: 0,
                unchanged: 0,
                skipped: [],
                cards: [card("z")],
                backlogSync: {
                    indexPath: "specs/BACKLOG.md",
                    indexSha: "abc",
                    ref: "main",
                    syncedAt: "2026-11-26T12:00:00.000Z",
                    specCount: 5,
                    suspects: [],
                    suspectTotal,
                },
            });
            const auditKey = queryKeys.boards.backlogAudit(BOARD_ID);
            queryClient.setQueryData(auditKey, null);
            const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
                wrapper,
            });

            await act(() => result.current.syncMutation.mutateAsync());

            expect(successAlertMock).toHaveBeenCalledWith(message);
            expect(queryClient.getQueryState(auditKey)?.isInvalidated).toBe(
                true
            );
        }
    );

    it("stores the card with its pull request and reads the card, list and events again", async () => {
        const target = card("a", { lane: "stage", stageKey: "pr" });
        const opened = {
            ...target,
            pullRequestError: null,
            pullRequestSyncedAt: null,
            doneBySync: false,
            cycleId: null,
            pullRequest: { number: PR_NUMBER } as CardDTO["pullRequest"],
        };
        openPullRequestMock.mockResolvedValue(opened);
        const eventsKey = queryKeys.boards.cardEvents(BOARD_ID, "a");
        queryClient.setQueryData(eventsKey, []);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.openPullRequestMutation.mutateAsync(target)
        );

        expect(openPullRequestMock).toHaveBeenCalledWith(BOARD_ID, "a");
        expect(
            queryClient.getQueryData<CardDTO>(
                queryKeys.boards.card(BOARD_ID, "a")
            )?.pullRequest?.number
        ).toBe(PR_NUMBER);
        expect(cardsInvalidated()).toBe(true);
        expect(queryClient.getQueryState(eventsKey)?.isInvalidated).toBe(true);
    });

    it("shows the translated error when the pull request cannot be opened", async () => {
        openPullRequestMock.mockRejectedValue(
            apiError("GITHUB_APP_PERMISSION_MISSING")
        );
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.openPullRequestMutation
                .mutateAsync(card("a"))
                .catch(() => null);
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            expect.stringContaining(
                "Contents e Pull requests em Read and write"
            )
        );
    });

    describe("pull request sync and actions", () => {
        const HEAD = "a".repeat(SHA_LENGTH);

        const target = () =>
            card("a", {
                lane: "stage",
                stageKey: "pr",
                pullRequest: {
                    number: PR_NUMBER,
                    headSha: HEAD,
                } as CardDTO["pullRequest"],
            });

        it("syncs through the SDK and stores the card the API answers", async () => {
            const synced = {
                ...target(),
                pullRequestSyncedAt: "2026-11-30T10:00:00.000Z",
            };
            pullRequestMocks.syncPullRequest.mockResolvedValue(synced);
            const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
                wrapper,
            });

            await act(() =>
                result.current.syncPullRequestMutation.mutateAsync(target())
            );

            expect(pullRequestMocks.syncPullRequest).toHaveBeenCalledWith(
                BOARD_ID,
                "a"
            );
            expect(
                queryClient.getQueryData<CardDTO>(
                    queryKeys.boards.card(BOARD_ID, "a")
                )?.pullRequestSyncedAt
            ).toBe("2026-11-30T10:00:00.000Z");
        });

        it.each([
            ["markPullRequestReadyMutation", "markPullRequestReady"],
            ["updatePullRequestBranchMutation", "updatePullRequestBranch"],
            ["mergePullRequestMutation", "mergePullRequest"],
            [
                "resolvePullRequestConflictsMutation",
                "resolvePullRequestConflicts",
            ],
        ] as const)(
            "%s sends the head the card showed and stores the answer",
            async (mutation, sdkCall) => {
                const answered = { ...target(), lane: "done" as const };
                pullRequestMocks[sdkCall].mockResolvedValue(answered);
                const { result } = renderHook(
                    () => useBoardCardCrud(BOARD_ID),
                    {
                        wrapper,
                    }
                );

                await act(() => result.current[mutation].mutateAsync(target()));

                expect(pullRequestMocks[sdkCall]).toHaveBeenCalledWith(
                    BOARD_ID,
                    "a",
                    { expectedHeadSha: HEAD }
                );
                expect(
                    queryClient.getQueryData<CardDTO>(
                        queryKeys.boards.card(BOARD_ID, "a")
                    )?.lane
                ).toBe("done");
                expect(cardsInvalidated()).toBe(true);
            }
        );

        it("shows the translated error when GitHub refuses", async () => {
            pullRequestMocks.mergePullRequest.mockRejectedValue(
                apiError("PULL_REQUEST_HEAD_CHANGED")
            );
            const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
                wrapper,
            });

            await act(async () => {
                await result.current.mergePullRequestMutation
                    .mutateAsync(target())
                    .catch(() => null);
            });

            expect(errorAlertMock).toHaveBeenCalledWith(
                expect.stringContaining("commits novos")
            );
        });
    });
});

describe("useBoardCardCrud startOnReleaseMutation", () => {
    it("sends the choice and keeps the card the API answers", async () => {
        const marked = card("a", {
            startOnRelease: {
                userId: "u1",
                login: "octo",
                at: "2026-12-24T12:00:00.000Z",
            },
        });
        startOnReleaseMock.mockResolvedValue(marked);
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.startOnReleaseMutation.mutateAsync({
                card: card("a"),
                enabled: true,
            })
        );

        expect(startOnReleaseMock).toHaveBeenCalledWith(BOARD_ID, "a", {
            enabled: true,
        });
        expect(
            queryClient.getQueryData(queryKeys.boards.card(BOARD_ID, "a"))
        ).toEqual(marked);
    });

    it("shows the refusal and reads the card and the board again", async () => {
        startOnReleaseMock.mockRejectedValue(new Error("refused"));
        const { result } = renderHook(() => useBoardCardCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.startOnReleaseMutation.mutateAsync({
                    card: card("a"),
                    enabled: true,
                })
            ).rejects.toThrow("refused");
        });

        expect(errorAlertMock).toHaveBeenCalled();
        expect(queryClient.getQueryState(cardsKey)?.isInvalidated).toBe(true);
    });
});
