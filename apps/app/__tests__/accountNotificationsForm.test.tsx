import {
    type AccountDTO,
    DEFAULT_NOTIFICATION_PREFERENCES,
} from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { updateNotificationsMutateMock } = vi.hoisted(() => ({
    updateNotificationsMutateMock: vi.fn(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(hooks)/useAccountMutations",
    () => ({
        useAccountMutations: () => ({
            updateNotificationsMutation: {
                mutate: updateNotificationsMutateMock,
                isPending: false,
            },
        }),
    })
);

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br" }),
}));

const { AccountNotificationsForm } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountNotificationsForm"
);
const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);

const notificationsCopy =
    globalTranslations["pt-br"].apps.app.pages.common.account.notifications;

const account = {
    id: "account-1",
    preferences: {
        theme: "system",
        locale: "pt-br",
        notifications: {
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            stage_failed: false,
        },
    },
} as unknown as AccountDTO;

const FakeNotice = {
    permission: "default" as NotificationPermission,
    requestPermission: vi.fn(() => Promise.resolve("granted")),
};

describe("AccountNotificationsForm", () => {
    beforeEach(() => {
        // The switch primitive measures itself; jsdom has no ResizeObserver.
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
        vi.clearAllMocks();
        FakeNotice.permission = "default";
        vi.stubGlobal("Notification", FakeNotice);
    });

    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it("põe o aviso de runner fora do ar logo depois da etapa que falhou, ligado por padrão", () => {
        render(<AccountNotificationsForm account={account} />);

        const switches = screen.getAllByRole("switch");
        const failedAt = switches.indexOf(
            screen.getByRole("switch", {
                name: notificationsCopy.types.stage_failed.label,
            })
        );
        const runnerOffline = screen.getByRole("switch", {
            name: notificationsCopy.types.runner_offline.label,
        });
        expect(switches.indexOf(runnerOffline)).toBe(failedAt + 1);
        expect(runnerOffline.getAttribute("aria-checked")).toBe("true");
    });

    it("oferece o aviso de review na PR, ligado por padrão", () => {
        render(<AccountNotificationsForm account={account} />);

        const review = screen.getByRole("switch", {
            name: notificationsCopy.types.pr_reviewed.label,
        });
        expect(review.getAttribute("aria-checked")).toBe("true");
    });

    it("salva os interruptores da conta com o que a pessoa mudou", async () => {
        render(<AccountNotificationsForm account={account} />);

        fireEvent.click(
            screen.getByRole("switch", {
                name: notificationsCopy.types.pr_merged.label,
            })
        );
        fireEvent.click(
            screen.getByRole("button", { name: notificationsCopy.save })
        );

        await waitFor(() =>
            expect(updateNotificationsMutateMock).toHaveBeenCalledTimes(1)
        );
        expect(updateNotificationsMutateMock.mock.calls[0]?.[0]).toEqual({
            preferences: {
                notifications: {
                    ...DEFAULT_NOTIFICATION_PREFERENCES,
                    stage_failed: false,
                    pr_merged: true,
                },
            },
        });
    });

    it("pede a permissão do navegador pelo botão e mostra o resultado", async () => {
        render(<AccountNotificationsForm account={account} />);

        expect(
            screen.getByTestId("browser-notification-permission").textContent
        ).toBe(notificationsCopy.permission.default);
        fireEvent.click(
            screen.getByRole("button", {
                name: notificationsCopy.permission.request,
            })
        );

        await waitFor(() =>
            expect(
                screen.getByTestId("browser-notification-permission")
                    .textContent
            ).toBe(notificationsCopy.permission.granted)
        );
        expect(FakeNotice.requestPermission).toHaveBeenCalledTimes(1);
    });

    it("desliga o interruptor do navegador quando ele não mostra avisos", () => {
        vi.unstubAllGlobals();
        Reflect.deleteProperty(window, "Notification");

        render(<AccountNotificationsForm account={account} />);

        expect(
            screen.getByTestId("browser-notification-permission").textContent
        ).toBe(notificationsCopy.permission.unsupported);
        expect(
            (
                screen.getByRole("switch", {
                    name: notificationsCopy.browser,
                }) as HTMLButtonElement
            ).disabled
        ).toBe(true);
    });
});
