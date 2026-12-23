import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewSpecDialog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog";
import { queryKeys } from "@/shared/lib/queryKeys";
import { runBoard, runCard } from "./runCardFixtures";

const { createMock, listChangesMock, sdk } = vi.hoisted(() => ({
    createMock: vi.fn(),
    listChangesMock: vi.fn(),
    sdk: { authorized: false },
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardDraft: { create: (...args: unknown[]) => createMock(...args) },
        boardCard: {
            listChanges: (...args: unknown[]) => listChangesMock(...args),
        },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => sdk.authorized,
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: vi.fn(),
        errorAlert: vi.fn(),
        infoAlert: vi.fn(),
    }),
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.drafts.newSpec.similar;
const TITLE = "Atalhos de teclado no quadro";
const LINK = `Abrir ${TITLE} em nova aba`;
const TYPING_PAUSE_MS = 300;

const shortcuts = runCard("atalhos", { title: TITLE, lane: "done" });

const draw = (cards?: CardDTO[], originSlug?: string) => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    if (cards) {
        queryClient.setQueryData(queryKeys.boards.cards("b"), cards);
    }
    render(
        <QueryClientProvider client={queryClient}>
            <NewSpecDialog
                board={{ ...runBoard(), id: "b" } as BoardViewDTO}
                boardsDictionary={boardsDictionary}
                onCreated={vi.fn()}
                onOpenChange={vi.fn()}
                open
                originSlug={originSlug}
            />
        </QueryClientProvider>
    );
    return queryClient;
};

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const type = (text: string) =>
    fireEvent.change(screen.getByLabelText("O que você quer construir?"), {
        target: { value: text },
    });

const typeAndWait = async (text: string) => {
    type(text);
    await wait(TYPING_PAUSE_MS);
};

const announcement = () =>
    document.querySelector('[aria-live="polite"]')?.textContent;

beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    createMock.mockReset();
    listChangesMock.mockReset();
    sdk.authorized = false;
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("NewSpecDialog similar cards", () => {
    it("lists the card with its column and a link to a new tab, after the typing pause", async () => {
        draw([shortcuts]);

        type(TITLE);
        await wait(TYPING_PAUSE_MS - 1);
        expect(screen.queryByText(copy.title)).toBeNull();
        await wait(1);

        const link = screen.getByRole("link", { name: LINK });
        expect(link.getAttribute("href")).toContain("/boards/b/cards/atalhos");
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.parentElement?.textContent).toContain(
            boardsDictionary.board.columns.done
        );
        expect(announcement()).toBe(copy.countOne);
    });

    it("counts the matches and drops the list when the text stops matching", async () => {
        draw([shortcuts, runCard("outro", { title: "Atalhos do quadro" })]);

        await typeAndWait(TITLE);
        expect(announcement()).toBe("2 tarefas parecidas neste board.");

        await typeAndWait("exportar os números para planilha");
        expect(screen.queryByText(copy.title)).toBeNull();
        expect(announcement()).toBe("");

        await typeAndWait(TITLE);
        type("");
        expect(screen.queryByText(copy.title)).toBeNull();
    });

    it("leaves the origin card out", async () => {
        draw([shortcuts], "atalhos");

        await typeAndWait(TITLE);

        expect(screen.queryByText(copy.title)).toBeNull();
    });

    it("shows nothing while the board cards are not there", async () => {
        draw();

        await typeAndWait(TITLE);

        expect(screen.queryByText(copy.title)).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows nothing when reading the board cards fails", async () => {
        sdk.authorized = true;
        listChangesMock.mockRejectedValue(new Error("boom"));
        draw();

        await typeAndWait(TITLE);

        expect(listChangesMock).toHaveBeenCalled();
        expect(screen.queryByText(copy.title)).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
        const submit = screen.getByRole("button", { name: "Criar" });
        expect((submit as HTMLButtonElement).disabled).toBe(false);
    });

    it("brings the list back with the stored draft and drops it when discarded", async () => {
        window.localStorage.setItem("agent-board:new-task-draft:b", TITLE);
        draw([shortcuts]);
        await wait(TYPING_PAUSE_MS);
        expect(screen.getByRole("link", { name: LINK })).toBeTruthy();

        fireEvent.click(
            screen.getByRole("button", {
                name: boardsDictionary.drafts.newSpec.discardDraft,
            })
        );
        await wait(0);

        expect(screen.queryByText(copy.title)).toBeNull();
        expect(announcement()).toBe("");
    });

    it("still creates, and never lists the draft being created", async () => {
        const queryClient = draw([shortcuts]);
        let finish: (value: unknown) => void = vi.fn();
        createMock.mockReturnValue(
            new Promise((resolve) => {
                finish = resolve;
            })
        );
        await typeAndWait(TITLE);

        const submit = screen.getByRole("button", { name: "Criar" });
        expect((submit as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(submit);
        await wait(0);
        const draft = runCard("atalhos-2", { title: TITLE, lane: "drafts" });
        await act(async () => {
            queryClient.setQueryData(queryKeys.boards.cards("b"), [
                shortcuts,
                draft,
            ]);
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(createMock).toHaveBeenCalledWith("b", {
            text: TITLE,
            attachments: [],
        });
        expect(screen.getAllByRole("link", { name: LINK })).toHaveLength(1);

        await act(async () => {
            finish({ card: draft, run: null });
            await vi.advanceTimersByTimeAsync(0);
        });
    });
});
