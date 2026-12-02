import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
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
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mocks.push }),
    usePathname: () => "/pt-br/boards/b1",
}));
vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (iso: string) => `em ${iso}`,
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({
            data: { config: { stages: [] } },
            isLoading: false,
            error: null,
        }),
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
});
