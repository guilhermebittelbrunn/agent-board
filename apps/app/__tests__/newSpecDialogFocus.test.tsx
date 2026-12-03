import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewSpecDialogHost } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialogHost";
import { useStageRunDialogStore } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/stageRunDialogStore";
import { runBoard } from "./runCardFixtures";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardDraft: { create: vi.fn(), uploadAttachment: vi.fn() },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({ successAlert: vi.fn(), errorAlert: vi.fn() }),
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const OPEN_LABEL = boardsDictionary.drafts.newSpec.open;

function Screen() {
    const openNewSpec = useStageRunDialogStore((state) => state.openNewSpec);
    return (
        <QueryClientProvider client={new QueryClient()}>
            <button onClick={openNewSpec} type="button">
                {OPEN_LABEL}
            </button>
            <NewSpecDialogHost
                board={{ ...runBoard(), id: "b" } as BoardViewDTO}
                boardsDictionary={boardsDictionary}
                cardHref={(slug) => `/cards/${slug}`}
            />
        </QueryClientProvider>
    );
}

const openFromButton = () => {
    const opener = screen.getByRole("button", { name: OPEN_LABEL });
    opener.focus();
    fireEvent.click(opener);
    return opener;
};

beforeEach(() => {
    useStageRunDialogStore.setState(
        useStageRunDialogStore.getInitialState(),
        true
    );
});
afterEach(cleanup);

describe("NewSpecDialogHost focus", () => {
    it("gives the focus back to the button that opened it after Esc", async () => {
        render(<Screen />);
        const opener = openFromButton();
        expect(screen.getByRole("dialog")).toBeTruthy();

        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(document.activeElement).toBe(opener);
    });

    it("gives the focus back to the button that opened it after Cancel", async () => {
        render(<Screen />);
        const opener = openFromButton();
        expect(screen.getByRole("dialog")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(document.activeElement).toBe(opener);
    });

    it("leaves the focus alone when the opener is gone", async () => {
        render(<Screen />);
        const opener = document.createElement("button");
        document.body.append(opener);
        opener.focus();
        act(() => useStageRunDialogStore.getState().openNewSpec());
        expect(screen.getByRole("dialog")).toBeTruthy();
        opener.remove();

        act(() => useStageRunDialogStore.getState().setNewSpecOpen(false));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(document.activeElement).not.toBe(opener);
        expect(useStageRunDialogStore.getState().newSpecOpener).toBeNull();
    });
});
