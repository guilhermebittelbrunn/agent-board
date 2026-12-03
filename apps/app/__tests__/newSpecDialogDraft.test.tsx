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
import { NewSpecDialog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog";
import { runBoard, runCard } from "./runCardFixtures";

const { createMock, uploadMock, infoAlertMock } = vi.hoisted(() => ({
    createMock: vi.fn(),
    uploadMock: vi.fn(),
    infoAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardDraft: {
            create: (...args: unknown[]) => createMock(...args),
            uploadAttachment: (...args: unknown[]) => uploadMock(...args),
        },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: vi.fn(),
        errorAlert: vi.fn(),
        infoAlert: infoAlertMock,
    }),
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const newSpecCopy = boardsDictionary.drafts.newSpec;
const DRAFT_KEY = "agent-board:new-task-draft:b";
const DEBOUNCE_MS = 1000;

const board = {
    ...runBoard(),
    id: "b",
    storageAvailable: true,
} as BoardViewDTO;

function Harness({ open, onClose }: { open: boolean; onClose: () => void }) {
    return (
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: {
                        queries: { retry: false },
                        mutations: { retry: false },
                    },
                })
            }
        >
            <NewSpecDialog
                board={board}
                boardsDictionary={boardsDictionary}
                onCreated={vi.fn()}
                onOpenChange={(next) => !next && onClose()}
                open={open}
            />
        </QueryClientProvider>
    );
}

const requestField = () =>
    screen.getByLabelText(newSpecCopy.textLabel) as HTMLTextAreaElement;

const typeRequest = (text: string) =>
    fireEvent.change(requestField(), { target: { value: text } });

beforeEach(() => {
    window.localStorage.clear();
    createMock.mockReset();
    infoAlertMock.mockReset();
});
afterEach(() => {
    vi.useRealTimers();
    cleanup();
});

describe("NewSpecDialog draft", () => {
    it("restores the saved text when the dialog opens again", () => {
        window.localStorage.setItem(DRAFT_KEY, "texto guardado");
        render(<Harness onClose={vi.fn()} open />);

        expect(requestField().value).toBe("texto guardado");
    });

    it("saves the text after the typing pauses", () => {
        vi.useFakeTimers();
        render(<Harness onClose={vi.fn()} open />);

        typeRequest("em andamento");
        expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();

        act(() => {
            vi.advanceTimersByTime(DEBOUNCE_MS);
        });
        expect(window.localStorage.getItem(DRAFT_KEY)).toBe("em andamento");
    });

    it("shows the discard button only when there is text", () => {
        render(<Harness onClose={vi.fn()} open />);
        expect(
            screen.queryByRole("button", { name: newSpecCopy.discardDraft })
        ).toBeNull();

        typeRequest("algo");
        expect(
            screen.getByRole("button", { name: newSpecCopy.discardDraft })
        ).not.toBeNull();
    });

    it("clears the field and the stored text on discard", () => {
        window.localStorage.setItem(DRAFT_KEY, "descartar isto");
        render(<Harness onClose={vi.fn()} open />);

        fireEvent.click(
            screen.getByRole("button", { name: newSpecCopy.discardDraft })
        );

        expect(requestField().value).toBe("");
        expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    });

    it("clears the stored text once the task is created", async () => {
        createMock.mockResolvedValue({
            card: runCard("nova", { lane: "drafts" }),
            run: { id: "r1" },
        });
        window.localStorage.setItem(DRAFT_KEY, "pedido");
        render(<Harness onClose={vi.fn()} open />);

        fireEvent.click(
            screen.getByRole("button", { name: "Começar a tarefa" })
        );

        await waitFor(() =>
            expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()
        );
    });

    it("keeps the text when the dialog closes and warns when files were attached", () => {
        uploadMock.mockResolvedValue({ path: "p", name: "a.txt" });
        const onClose = vi.fn();
        render(<Harness onClose={onClose} open />);

        typeRequest("mantém isto");
        const input = document.querySelector(
            'input[type="file"]'
        ) as HTMLInputElement;
        fireEvent.change(input, {
            target: {
                files: [new File(["x"], "a.txt", { type: "text/plain" })],
            },
        });
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(window.localStorage.getItem(DRAFT_KEY)).toBe("mantém isto");
        expect(infoAlertMock).toHaveBeenCalledWith(
            newSpecCopy.attachmentsNotKept
        );
    });

    it("does not warn about attachments when none were picked", () => {
        render(<Harness onClose={vi.fn()} open />);
        typeRequest("só texto");
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(infoAlertMock).not.toHaveBeenCalled();
    });
});
