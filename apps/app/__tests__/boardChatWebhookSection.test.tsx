import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    type BoardChatWebhookDTO,
    DEFAULT_CHAT_WEBHOOK_EVENTS,
} from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardChatWebhookSection } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardChatWebhookSection";

const {
    findMock,
    saveMock,
    removeMock,
    sendTestMock,
    successAlertMock,
    errorAlertMock,
} = vi.hoisted(() => ({
    findMock: vi.fn(),
    saveMock: vi.fn(),
    removeMock: vi.fn(),
    sendTestMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardChatWebhook: {
            find: (...args: unknown[]) => findMock(...args),
            save: (...args: unknown[]) => saveMock(...args),
            remove: (...args: unknown[]) => removeMock(...args),
            sendTest: (...args: unknown[]) => sendTestMock(...args),
        },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn() }),
    useParams: () => ({ locale: "pt-br" }),
}));

const settingsCopy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.settings;
const chatCopy = settingsCopy.chatWebhook;
const eventCopy =
    globalTranslations["pt-br"].apps.app.pages.common.account.notifications
        .types;
const URL_FIELD = new RegExp(`^${chatCopy.url}`);
const URL_WITH_TOKEN = "https://discord.com/api/webhooks/1/fake-token";

const ALL_EVENTS = 13;
const DEFAULT_ON = 5;

const EMPTY: BoardChatWebhookDTO = {
    encryptionEnabled: true,
    configured: false,
    events: [...DEFAULT_CHAT_WEBHOOK_EVENTS],
    lastError: null,
};
const CONFIGURED: BoardChatWebhookDTO = { ...EMPTY, configured: true };
const REFUSED = {
    at: "2026-12-01T10:00:00.000Z",
    reason: "http",
    status: 404,
} as const;

/** A request still in flight when the assertions read the screen. */
const pending = Promise.race<never>([]);

const renderSection = () =>
    render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { queries: { retry: false } },
                })
            }
        >
            <BoardChatWebhookSection board={{ id: "b1" }} />
        </QueryClientProvider>
    );

const button = (name: string) => screen.getByRole("button", { name });
const urlField = () =>
    screen.getByLabelText(URL_FIELD, {
        selector: "input",
    }) as HTMLInputElement;
const checked = (label: string) =>
    screen.getByRole("switch", { name: label }).getAttribute("aria-checked");

beforeEach(() => {
    vi.clearAllMocks();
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
});
afterEach(cleanup);

describe("BoardChatWebhookSection", () => {
    it("starts with the five default events, the privacy note and no test", async () => {
        findMock.mockResolvedValue(EMPTY);
        renderSection();

        expect(await screen.findByText(chatCopy.notConfigured)).toBeTruthy();
        const group = screen.getByRole("group", { name: chatCopy.events });
        const switches = within(group).getAllByRole("switch");
        expect(switches).toHaveLength(ALL_EVENTS);
        expect(
            switches.filter(
                (item) => item.getAttribute("aria-checked") === "true"
            )
        ).toHaveLength(DEFAULT_ON);
        expect(checked(eventCopy.waiting_input.label)).toBe("true");
        expect(checked(eventCopy.stage_finished.label)).toBe("false");
        expect(screen.getByText(chatCopy.privacy)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: chatCopy.test })
        ).toBeNull();
    });

    it("clears the URL after saving, also when only the URL changed", async () => {
        findMock.mockResolvedValue(CONFIGURED);
        saveMock.mockResolvedValue(CONFIGURED);
        renderSection();
        await screen.findByText(chatCopy.configured);
        expect(button(chatCopy.save)).toHaveProperty("disabled", true);

        fireEvent.change(urlField(), { target: { value: URL_WITH_TOKEN } });
        fireEvent.click(button(chatCopy.save));

        await waitFor(() => expect(urlField().value).toBe(""));
        expect(saveMock).toHaveBeenCalledWith("b1", {
            url: URL_WITH_TOKEN,
            events: [...DEFAULT_CHAT_WEBHOOK_EVENTS],
        });
        expect(successAlertMock).toHaveBeenCalledWith(chatCopy.saved);
    });

    it("asks for at least one event before calling the API", async () => {
        findMock.mockResolvedValue({ ...CONFIGURED, events: ["pr_opened"] });
        renderSection();
        await screen.findByText(chatCopy.configured);

        fireEvent.click(
            screen.getByRole("switch", { name: eventCopy.pr_opened.label })
        );
        fireEvent.click(button(chatCopy.save));

        expect(await screen.findByText(chatCopy.eventsRequired)).toBeTruthy();
        expect(saveMock).not.toHaveBeenCalled();
    });

    it("shows a refused test with its code and keeps the edit in progress", async () => {
        findMock.mockResolvedValue(CONFIGURED);
        sendTestMock.mockResolvedValue({ accepted: false, lastError: REFUSED });
        renderSection();
        await screen.findByText(chatCopy.configured);
        fireEvent.change(urlField(), { target: { value: URL_WITH_TOKEN } });

        fireEvent.click(button(chatCopy.test));

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toContain("HTTP 404");
        expect(urlField().value).toBe(URL_WITH_TOKEN);
        expect(errorAlertMock).toHaveBeenCalledWith(chatCopy.testRefused);
    });

    it("removes only after the confirmation", async () => {
        findMock.mockResolvedValueOnce(CONFIGURED).mockResolvedValue(EMPTY);
        removeMock.mockResolvedValue(undefined);
        renderSection();
        await screen.findByText(chatCopy.configured);

        fireEvent.click(button(chatCopy.remove));
        expect(removeMock).not.toHaveBeenCalled();
        fireEvent.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: chatCopy.removeDialog.confirm,
            })
        );

        expect(await screen.findByText(chatCopy.notConfigured)).toBeTruthy();
        expect(removeMock).toHaveBeenCalledWith("b1");
    });

    it("hides the form without the key and still lets the webhook be removed", async () => {
        findMock.mockResolvedValue({
            ...CONFIGURED,
            encryptionEnabled: false,
        });
        renderSection();

        expect(await screen.findByText(chatCopy.disabled)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: chatCopy.save })
        ).toBeNull();
        expect(
            screen.queryByRole("button", { name: chatCopy.test })
        ).toBeNull();
        expect(button(chatCopy.remove)).toBeTruthy();
    });

    it("shows a spinner while the webhook is being read", () => {
        findMock.mockReturnValue(pending);
        renderSection();

        expect(screen.getByRole("status")).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: chatCopy.save })
        ).toBeNull();
    });

    it.each([
        ["timeout", "não respondeu em 5 segundos"],
        ["network", "não conseguiu falar com o Discord"],
        ["secret_unreadable", "não abre mais com a chave"],
    ] as const)(
        "explains a %s failure without a code",
        async (reason, text) => {
            findMock.mockResolvedValue({
                ...CONFIGURED,
                lastError: { ...REFUSED, reason, status: null },
            });
            renderSection();

            const alert = await screen.findByRole("alert");
            expect(alert.textContent).toContain(text);
            expect(alert.textContent).not.toContain("HTTP");
        }
    );

    it("locks save and remove while a test is running", async () => {
        findMock.mockResolvedValue(CONFIGURED);
        sendTestMock.mockReturnValue(pending);
        renderSection();
        await screen.findByText(chatCopy.configured);
        fireEvent.change(urlField(), { target: { value: URL_WITH_TOKEN } });
        expect(button(chatCopy.save)).toHaveProperty("disabled", false);

        fireEvent.click(button(chatCopy.test));

        await waitFor(() =>
            expect(button(chatCopy.save)).toHaveProperty("disabled", true)
        );
        expect(button(chatCopy.remove)).toHaveProperty("disabled", true);
        expect(urlField().value).toBe(URL_WITH_TOKEN);
    });

    it("gives the focus back to the remove button when the dialog is cancelled", async () => {
        findMock.mockResolvedValue(CONFIGURED);
        renderSection();
        await screen.findByText(chatCopy.configured);

        button(chatCopy.remove).focus();
        fireEvent.click(button(chatCopy.remove));
        fireEvent.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: chatCopy.removeDialog.cancel,
            })
        );

        await waitFor(() =>
            expect(document.activeElement).toBe(button(chatCopy.remove))
        );
    });

    it("moves the focus to the status line after removing", async () => {
        findMock.mockResolvedValueOnce(CONFIGURED).mockResolvedValue(EMPTY);
        removeMock.mockResolvedValue(undefined);
        renderSection();
        await screen.findByText(chatCopy.configured);

        fireEvent.click(button(chatCopy.remove));
        fireEvent.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: chatCopy.removeDialog.confirm,
            })
        );

        await waitFor(() =>
            expect(document.activeElement).toBe(
                screen.getByText(chatCopy.notConfigured)
            )
        );
    });

    it("shows the load error", async () => {
        findMock.mockRejectedValue(new Error("boom"));
        renderSection();

        expect(await screen.findByText("boom")).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: chatCopy.save })
        ).toBeNull();
    });
});
