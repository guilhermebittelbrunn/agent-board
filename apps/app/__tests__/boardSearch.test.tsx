import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { useState } from "react";
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    cards: vi.fn(),
    discoveries: vi.fn(),
    cycles: vi.fn(),
    pathname: "/pt-br/boards/b1",
    formatDateTime: (iso: string) => `em ${iso}`,
    board: {
        data: { config: { stages: [] }, columnColors: {} },
        isLoading: false,
        error: null,
    },
    cardSearchItems: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mocks.push }),
    usePathname: () => mocks.pathname,
}));
vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => mocks.formatDateTime,
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardSearchItems",
    async (importOriginal) => {
        const actual =
            await importOriginal<
                typeof import("@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardSearchItems")
            >();
        mocks.cardSearchItems.mockImplementation(actual.cardSearchItems);
        return { ...actual, cardSearchItems: mocks.cardSearchItems };
    }
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => mocks.board,
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards",
    () => ({
        useListBoardCards: mocks.cards,
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardDiscoveries",
    () => ({
        useListBoardDiscoveries: mocks.discoveries,
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCycles",
    () => ({
        useListBoardCycles: mocks.cycles,
    })
);

const { BoardSearchProvider } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSearchProvider"
);
const { BoardSearchTrigger } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSearchTrigger"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const searchCopy = boardsDictionary.search;

const list = (data: unknown[] = []) => ({
    data,
    isLoading: false,
    error: null,
});

const draw = (isApplePlatform: boolean) =>
    render(
        <BoardSearchProvider boardId="b1" isApplePlatform={isApplePlatform}>
            <BoardSearchTrigger boardsDictionary={boardsDictionary} />
        </BoardSearchProvider>
    );

const press = (init: KeyboardEventInit) =>
    fireEvent.keyDown(window, { key: "k", ...init });

beforeAll(() => {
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
    Element.prototype.scrollIntoView ??= () => {
        return;
    };
});

beforeEach(() => {
    mocks.push.mockReset();
    mocks.pathname = "/pt-br/boards/b1";
    mocks.cards.mockReset().mockReturnValue(
        list([
            {
                slug: "busca-no-board",
                title: "Busca no board",
                lane: "tasks",
                ready: true,
                stageKey: null,
                updatedAt: "2026-12-01T10:00:00.000Z",
            },
        ])
    );
    mocks.discoveries.mockReset().mockReturnValue(list());
    mocks.cycles.mockReset().mockReturnValue(list());
});
afterEach(cleanup);

describe("board search", () => {
    it("does not read the lists before the search opens", () => {
        draw(false);

        expect(mocks.cards).not.toHaveBeenCalled();
        expect(mocks.discoveries).not.toHaveBeenCalled();
        expect(mocks.cycles).not.toHaveBeenCalled();
    });

    it("opens with Ctrl+K off Apple platforms and toggles closed", async () => {
        draw(false);

        press({ ctrlKey: true });
        expect(await screen.findByRole("dialog")).toBeTruthy();
        press({ ctrlKey: true });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("opens with Cmd+K on Apple platforms only", async () => {
        draw(true);

        press({ ctrlKey: true });
        expect(screen.queryByRole("dialog")).toBeNull();
        press({ metaKey: true });
        expect(await screen.findByRole("dialog")).toBeTruthy();
    });

    it("ignores Ctrl+Shift+K and Ctrl+Alt+K", () => {
        draw(false);

        press({ ctrlKey: true, shiftKey: true });
        press({ ctrlKey: true, altKey: true });
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("opens from the trigger and shows the platform shortcut", async () => {
        draw(true);

        expect(screen.getByText(searchCopy.shortcutMac)).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", { name: searchCopy.triggerAria })
        );
        expect(await screen.findByRole("dialog")).toBeTruthy();
        expect(mocks.cards).toHaveBeenCalled();
    });

    it("shows the other shortcut label off Apple platforms", () => {
        draw(false);

        expect(screen.getByText(searchCopy.shortcutOther)).toBeTruthy();
    });

    it("closes with Escape", async () => {
        draw(false);

        press({ ctrlKey: true });
        await screen.findByRole("dialog");
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("filters by typing and opens the card on select", async () => {
        draw(false);

        press({ ctrlKey: true });
        const input = await screen.findByPlaceholderText(
            searchCopy.placeholder
        );
        fireEvent.change(input, { target: { value: "BUSCA" } });
        fireEvent.click(await screen.findByText("Busca no board"));

        expect(mocks.push).toHaveBeenCalledWith(
            expect.stringContaining("/boards/b1/cards/busca-no-board")
        );
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("builds the items once and only filters them while typing", async () => {
        draw(false);

        press({ ctrlKey: true });
        const input = await screen.findByPlaceholderText(
            searchCopy.placeholder
        );
        mocks.cardSearchItems.mockClear();
        for (const value of ["b", "bu", "bus", "busc", "busca"]) {
            fireEvent.change(input, { target: { value } });
        }

        expect(await screen.findByText("Busca no board")).toBeTruthy();
        expect(mocks.cardSearchItems).not.toHaveBeenCalled();
    });

    it("shows the empty copy with the typed text", async () => {
        draw(false);

        press({ ctrlKey: true });
        const input = await screen.findByPlaceholderText(
            searchCopy.placeholder
        );
        fireEvent.change(input, { target: { value: "zzz" } });

        expect(
            await screen.findByText(searchCopy.empty.replace("{query}", "zzz"))
        ).toBeTruthy();
    });

    it("keeps the groups that loaded and warns when a list fails", async () => {
        mocks.cycles.mockReturnValue({
            data: [],
            isLoading: false,
            error: new Error("boom"),
        });
        draw(false);

        press({ ctrlKey: true });

        expect(await screen.findByText("Busca no board")).toBeTruthy();
        expect(screen.getByText(searchCopy.partialError)).toBeTruthy();
    });

    it("names the results listbox for assistive tech", async () => {
        draw(false);

        press({ ctrlKey: true });

        expect(
            await screen.findByRole("listbox", {
                name: searchCopy.resultsLabel,
            })
        ).toBeTruthy();
    });

    it("matches a title typed without accents or case", async () => {
        mocks.cards.mockReturnValue(
            list([
                {
                    slug: "revisao-de-acessos",
                    title: "Revisão de acessos",
                    lane: "tasks",
                    ready: true,
                    stageKey: null,
                    updatedAt: "2026-12-01T10:00:00.000Z",
                },
            ])
        );
        draw(false);

        press({ ctrlKey: true });
        const input = await screen.findByPlaceholderText(
            searchCopy.placeholder
        );
        fireEvent.change(input, { target: { value: "REVISAO" } });

        expect(await screen.findByText("Revisão de acessos")).toBeTruthy();
    });

    it("shows the empty board copy when no list has items", async () => {
        mocks.cards.mockReturnValue(list());
        draw(false);

        press({ ctrlKey: true });

        expect(await screen.findByText(searchCopy.emptyBoard)).toBeTruthy();
    });

    it("shows the loading copy while the lists load", async () => {
        mocks.cards.mockReturnValue({
            data: [],
            isLoading: true,
            error: null,
        });
        draw(false);

        press({ ctrlKey: true });

        expect(await screen.findByText(searchCopy.loading)).toBeTruthy();
    });

    it("opens the discovery and the cycle detail on select", async () => {
        mocks.cards.mockReturnValue(list());
        mocks.discoveries.mockReturnValue(
            list([
                {
                    id: "d1",
                    status: "done",
                    focus: "product",
                    context: "Melhorar a confiança",
                    counts: {
                        proposals: 1,
                        pending: 0,
                        accepted: 1,
                        discarded: 0,
                    },
                    createdAt: "2026-12-01T10:00:00.000Z",
                },
            ])
        );
        mocks.cycles.mockReturnValue(
            list([
                {
                    id: "c1",
                    status: "running",
                    items: [{ slug: "alpha", title: "Spec do ciclo" }],
                    startedAt: null,
                    createdAt: "2026-12-01T10:00:00.000Z",
                },
            ])
        );
        draw(false);

        press({ ctrlKey: true });
        fireEvent.click(await screen.findByText("Melhorar a confiança"));
        expect(mocks.push).toHaveBeenLastCalledWith(
            expect.stringContaining("/boards/b1/discoveries/d1")
        );

        press({ ctrlKey: true });
        fireEvent.click(await screen.findByText("Spec do ciclo"));
        expect(mocks.push).toHaveBeenLastCalledWith(
            expect.stringContaining("/boards/b1/cycles/c1")
        );
    });

    it("only closes when the selected item is the current page", async () => {
        mocks.pathname = "/pt-br/boards/b1/cards/busca-no-board";
        draw(false);

        press({ ctrlKey: true });
        fireEvent.click(await screen.findByText("Busca no board"));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it("lists the most recent items when the query is empty", async () => {
        draw(false);

        press({ ctrlKey: true });

        expect(await screen.findByText("Busca no board")).toBeTruthy();
        expect(screen.getByText(searchCopy.groups.cards)).toBeTruthy();
    });

    it("opens the first result with Enter after typing", async () => {
        draw(false);

        press({ ctrlKey: true });
        const input = await screen.findByPlaceholderText(
            searchCopy.placeholder
        );
        fireEvent.change(input, { target: { value: "busca" } });
        await screen.findByText("Busca no board");
        fireEvent.keyDown(input, { key: "Enter" });

        await waitFor(() =>
            expect(mocks.push).toHaveBeenCalledWith(
                expect.stringContaining("/boards/b1/cards/busca-no-board")
            )
        );
    });
});

describe("board search focus", () => {
    it("returns focus to the trigger after Escape", async () => {
        draw(false);
        const trigger = screen.getByRole("button", {
            name: searchCopy.triggerAria,
        });
        trigger.focus();

        fireEvent.click(trigger);
        const dialog = await screen.findByRole("dialog");
        fireEvent.keyDown(dialog, { key: "Escape" });

        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    it("returns focus to the element focused when the shortcut opened the search", async () => {
        render(
            <>
                <button type="button">Outro controle</button>
                <BoardSearchProvider boardId="b1" isApplePlatform={false}>
                    <BoardSearchTrigger boardsDictionary={boardsDictionary} />
                </BoardSearchProvider>
            </>
        );
        const other = screen.getByRole("button", { name: "Outro controle" });
        other.focus();

        press({ ctrlKey: true });
        await screen.findByRole("dialog");
        press({ ctrlKey: true });

        await waitFor(() => expect(document.activeElement).toBe(other));
    });

    it("closes without error when the previously focused element was removed", async () => {
        const Harness = () => {
            const [showEphemeral, setShowEphemeral] = useState(true);
            return (
                <>
                    {showEphemeral ? (
                        <button type="button">Efêmero</button>
                    ) : null}
                    <button
                        onClick={() => setShowEphemeral(false)}
                        type="button"
                    >
                        Remover
                    </button>
                    <BoardSearchProvider boardId="b1" isApplePlatform={false}>
                        <BoardSearchTrigger
                            boardsDictionary={boardsDictionary}
                        />
                    </BoardSearchProvider>
                </>
            );
        };
        render(<Harness />);
        const ephemeral = screen.getByRole("button", { name: "Efêmero" });
        ephemeral.focus();
        press({ ctrlKey: true });
        await screen.findByRole("dialog");
        fireEvent.click(
            screen.getByRole("button", { name: "Remover", hidden: true })
        );
        press({ ctrlKey: true });

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(document.activeElement).not.toBe(ephemeral);
    });
});
