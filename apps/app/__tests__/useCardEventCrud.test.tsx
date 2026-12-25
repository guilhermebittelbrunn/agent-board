import type { CardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCardEventCrud } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useCardEventCrud";
import { queryKeys } from "@/shared/lib/queryKeys";
import { updateAt } from "./cardEventFixtures";

const {
    answerMock,
    commentMock,
    draftSuggestionMock,
    dismissSuggestionMock,
    successAlertMock,
    errorAlertMock,
} = vi.hoisted(() => ({
    answerMock: vi.fn(),
    commentMock: vi.fn(),
    draftSuggestionMock: vi.fn(),
    dismissSuggestionMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            answer: (...args: unknown[]) => answerMock(...args),
            comment: (...args: unknown[]) => commentMock(...args),
            draftSuggestion: (...args: unknown[]) =>
                draftSuggestionMock(...args),
            dismissSuggestion: (...args: unknown[]) =>
                dismissSuggestionMock(...args),
        },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));

const BOARD_ID = "agent-board-demo--sample-app";
const SLUG = "search-cards";
const PENDING = { eventId: "q1", stageKey: "analyze", count: 1 };

const card = (overrides: Partial<CardDTO> = {}): CardDTO => ({
    id: `${BOARD_ID}__${SLUG}`,
    boardId: BOARD_ID,
    slug: SLUG,
    title: "Busca",
    spec: {
        path: "specs/features/search-cards.md",
        sha: "x",
        status: "approved",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    ready: true,
    orphan: false,
    lane: "stage",
    origin: "repository",
    request: null,
    specApproval: null,
    blockers: [],
    stageKey: "analyze",
    state: "idle",
    pendingAsk: PENDING,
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
    branch: "feat/search-cards",
    movedAt: null,
    syncedAt: "2026-11-26T10:00:00.000Z",
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
});

const apiError = (code: string) =>
    Object.assign(new Error(code), {
        isAxiosError: true,
        response: {
            status: HTTP_STATUS.CONFLICT,
            data: { error: { code } },
        },
    });

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

const cardKey = queryKeys.boards.card(BOARD_ID, SLUG);
const eventsKey = queryKeys.boards.cardEvents(BOARD_ID, SLUG);
const cardsKey = queryKeys.boards.cards(BOARD_ID);
const isInvalidated = (key: readonly unknown[]) =>
    queryClient.getQueryState(key)?.isInvalidated ?? false;
const ANSWER = {
    questionEventId: "q1",
    answers: [{ kind: "option" as const, option: 0 }],
};

beforeEach(() => {
    for (const mock of [
        answerMock,
        commentMock,
        draftSuggestionMock,
        dismissSuggestionMock,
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
    queryClient.setQueryData(cardKey, card());
    queryClient.setQueryData(eventsKey, [updateAt("u1", 1, "analyze")]);
    queryClient.setQueryData(cardsKey, [card()]);
});

describe("useCardEventCrud", () => {
    it("stores the answered card and re-reads the timeline and the board", async () => {
        const answered = card({ pendingAsk: null });
        answerMock.mockResolvedValue({
            event: updateAt("a1", 2, "analyze"),
            card: answered,
        });
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await result.current.answerMutation.mutateAsync(ANSWER);
        });

        expect(answerMock).toHaveBeenCalledWith(BOARD_ID, SLUG, ANSWER);
        expect(
            queryClient.getQueryData<CardDTO>(cardKey)?.pendingAsk
        ).toBeNull();
        expect(isInvalidated(eventsKey)).toBe(true);
        expect(isInvalidated(cardsKey)).toBe(true);
        expect(successAlertMock).toHaveBeenCalledTimes(1);
    });

    it("re-reads the card and the timeline when the questions are no longer pending", async () => {
        answerMock.mockRejectedValue(apiError("CARD_QUESTIONS_NOT_PENDING"));
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.answerMutation.mutateAsync(ANSWER)
            ).rejects.toThrow("CARD_QUESTIONS_NOT_PENDING");
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            expect.stringContaining("já foram respondidas")
        );
        expect(isInvalidated(cardKey)).toBe(true);
        expect(isInvalidated(eventsKey)).toBe(true);
    });

    it("re-reads the timeline after a comment", async () => {
        commentMock.mockResolvedValue(updateAt("c1", 2, "analyze"));
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await result.current.commentMutation.mutateAsync({
                markdown: "oi",
            });
        });

        expect(commentMock).toHaveBeenCalledWith(BOARD_ID, SLUG, {
            markdown: "oi",
        });
        expect(isInvalidated(eventsKey)).toBe(true);
        expect(isInvalidated(cardKey)).toBe(false);
    });

    it.each([
        ["pending", "Mensagem enviada. Ela entra na sessão em instantes."],
        [
            "undelivered",
            "A sessão já terminou. O agente recebe na próxima execução.",
        ],
    ] as const)(
        "says where a live comment went when it is %s",
        async (status, message) => {
            commentMock.mockResolvedValue({
                ...updateAt("c1", 2, "analyze"),
                type: "comment",
                delivery: { runId: "run-1", status, deliveredAt: null },
            });
            const { result } = renderHook(
                () => useCardEventCrud(BOARD_ID, SLUG),
                {
                    wrapper,
                }
            );

            await act(async () => {
                await result.current.commentMutation.mutateAsync({
                    markdown: "oi",
                    liveRunId: "run-1",
                });
            });

            expect(successAlertMock).toHaveBeenCalledWith(message);
        }
    );

    it("stores the new draft, re-reads the timeline and the board and says the writing started", async () => {
        const drafted = card({ slug: "fix-toast", lane: "drafts" });
        draftSuggestionMock.mockResolvedValue({
            event: updateAt("r1", 2, "analyze"),
            card: drafted,
            run: { id: "run-1" },
        });
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await result.current.draftSuggestionMutation.mutateAsync({
                eventId: "r1",
                index: 0,
            });
        });

        expect(draftSuggestionMock).toHaveBeenCalledWith(BOARD_ID, SLUG, {
            eventId: "r1",
            index: 0,
        });
        expect(
            queryClient.getQueryData<CardDTO>(
                queryKeys.boards.card(BOARD_ID, "fix-toast")
            )?.slug
        ).toBe("fix-toast");
        expect(isInvalidated(eventsKey)).toBe(true);
        expect(isInvalidated(cardsKey)).toBe(true);
        expect(successAlertMock).toHaveBeenCalledWith(
            "Rascunho criado em Rascunhos."
        );
    });

    it("says the writing did not start when the queue refused the draft", async () => {
        draftSuggestionMock.mockResolvedValue({
            event: updateAt("r1", 2, "analyze"),
            card: card({ slug: "fix-toast" }),
            run: null,
        });
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await result.current.draftSuggestionMutation.mutateAsync({
                eventId: "r1",
                index: 0,
            });
        });

        expect(successAlertMock).toHaveBeenCalledWith(
            expect.stringContaining("a escrita não começou")
        );
    });

    it("re-reads the timeline and shows the copy when somebody decided first", async () => {
        draftSuggestionMock.mockRejectedValue(
            apiError("CARD_SUGGESTION_ALREADY_DECIDED")
        );
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.draftSuggestionMutation.mutateAsync({
                    eventId: "r1",
                    index: 0,
                })
            ).rejects.toThrow("CARD_SUGGESTION_ALREADY_DECIDED");
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            expect.stringContaining("Alguém já decidiu")
        );
        expect(isInvalidated(eventsKey)).toBe(true);
    });

    it("dismisses a suggestion and re-reads the timeline only", async () => {
        dismissSuggestionMock.mockResolvedValue(updateAt("r1", 2, "analyze"));
        const { result } = renderHook(() => useCardEventCrud(BOARD_ID, SLUG), {
            wrapper,
        });

        await act(async () => {
            await result.current.dismissSuggestionMutation.mutateAsync({
                eventId: "r1",
                index: 1,
            });
        });

        expect(dismissSuggestionMock).toHaveBeenCalledWith(BOARD_ID, SLUG, {
            eventId: "r1",
            index: 1,
        });
        expect(isInvalidated(eventsKey)).toBe(true);
        expect(isInvalidated(cardsKey)).toBe(false);
        expect(successAlertMock).toHaveBeenCalledWith("Sugestão dispensada.");
    });
});
