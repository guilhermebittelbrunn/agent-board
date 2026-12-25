import {
    type AccountDTO,
    DEFAULT_NOTIFICATION_PREFERENCES,
    NOTIFICATION_TYPES,
} from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { updateNotificationsMutateMock, pushListMock } = vi.hoisted(() => ({
    updateNotificationsMutateMock: vi.fn(),
    pushListMock: vi.fn(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(hooks)/useListPushSubscriptions",
    () => ({ useListPushSubscriptions: () => pushListMock() })
);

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

const switchName = (type: { label: string }, channel: "app" | "push") =>
    `${type.label}: ${notificationsCopy.channels[channel]}`;
const DEVICE = { id: "d1" };
const listOf = (devices: unknown[], publicKey: string | null = "key") => ({
    data: { publicKey, devices },
    error: null,
});
const pushSwitch = () =>
    screen.queryByRole("switch", {
        name: switchName(notificationsCopy.types.stage_failed, "push"),
    });
const quietSwitch = () =>
    screen.queryByRole("switch", {
        name: notificationsCopy.quietHours.enabled,
    });
const save = () =>
    fireEvent.click(
        screen.getByRole("button", { name: notificationsCopy.save })
    );
const sentNotifications = async () => {
    await waitFor(() =>
        expect(updateNotificationsMutateMock).toHaveBeenCalledTimes(1)
    );
    return updateNotificationsMutateMock.mock.calls[0]?.[0].preferences
        .notifications;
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
        pushListMock.mockReturnValue(listOf([DEVICE]));
        vi.stubGlobal("Notification", FakeNotice);
    });

    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it("põe o aviso de runner fora do ar logo depois da etapa que falhou, ligado por padrão", () => {
        render(<AccountNotificationsForm account={account} />);

        const rows = screen.getAllByRole("listitem");
        const failed = screen.getByRole("switch", {
            name: switchName(notificationsCopy.types.stage_failed, "app"),
        });
        const runnerOffline = screen.getByRole("switch", {
            name: switchName(notificationsCopy.types.runner_offline, "app"),
        });
        expect(rows.findIndex((row) => row.contains(runnerOffline))).toBe(
            rows.findIndex((row) => row.contains(failed)) + 1
        );
        expect(runnerOffline.getAttribute("aria-checked")).toBe("true");
    });

    it("oferece o aviso de review na PR, ligado por padrão", () => {
        render(<AccountNotificationsForm account={account} />);

        const review = screen.getByRole("switch", {
            name: switchName(notificationsCopy.types.pr_reviewed, "app"),
        });
        expect(review.getAttribute("aria-checked")).toBe("true");
    });

    it("tem uma linha para cada tipo de aviso", () => {
        render(<AccountNotificationsForm account={account} />);

        for (const type of NOTIFICATION_TYPES) {
            expect(
                screen.getByRole("switch", {
                    name: switchName(notificationsCopy.types[type], "app"),
                })
            ).toBeTruthy();
        }
    });

    it("salva os interruptores da conta com o que a pessoa mudou", async () => {
        render(<AccountNotificationsForm account={account} />);

        fireEvent.click(
            screen.getByRole("switch", {
                name: switchName(notificationsCopy.types.pr_merged, "app"),
            })
        );
        fireEvent.click(
            screen.getByRole("button", { name: notificationsCopy.save })
        );

        await waitFor(() =>
            expect(updateNotificationsMutateMock).toHaveBeenCalledTimes(1)
        );
        const switches = Object.fromEntries(
            Object.entries(DEFAULT_NOTIFICATION_PREFERENCES).filter(
                ([key]) => key !== "push" && key !== "quietHours"
            )
        );
        expect(updateNotificationsMutateMock.mock.calls[0]?.[0]).toEqual({
            preferences: {
                notifications: {
                    ...switches,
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

    describe("push column", () => {
        it.each([
            ["loading", { data: undefined, error: null }, false, false],
            ["a server without push", listOf([], null), false, false],
            ["a failed read", { data: undefined, error: {} }, false, false],
            ["an account without devices", listOf([]), false, true],
            ["an account with a device", listOf([DEVICE]), true, true],
        ])("handles %s", (_name, result, hasPush, hasQuiet) => {
            pushListMock.mockReturnValue(result);

            render(<AccountNotificationsForm account={account} />);

            expect(pushSwitch() !== null).toBe(hasPush);
            expect(quietSwitch() !== null).toBe(hasQuiet);
        });

        it("explains how to activate, with a link to the devices section", () => {
            pushListMock.mockReturnValue(listOf([]));

            render(<AccountNotificationsForm account={account} />);

            expect(
                screen
                    .getByRole("link", {
                        name: notificationsCopy.noDevice.link,
                    })
                    .getAttribute("href")
            ).toBe("#push-devices");
        });

        it("disables push with the bell off and keeps the choice", async () => {
            render(<AccountNotificationsForm account={account} />);
            const bell = screen.getByRole("switch", {
                name: switchName(notificationsCopy.types.pr_conflict, "app"),
            });
            const push = () =>
                screen.getByRole("switch", {
                    name: switchName(
                        notificationsCopy.types.pr_conflict,
                        "push"
                    ),
                }) as HTMLButtonElement;

            fireEvent.click(bell);
            expect(push().disabled).toBe(true);
            expect(push().getAttribute("aria-checked")).toBe("true");
            fireEvent.click(bell);
            expect(push().disabled).toBe(false);

            save();

            const sent = await sentNotifications();
            expect(sent).not.toHaveProperty("push");
            expect(sent).not.toHaveProperty("quietHours");
        });

        it("shows the error of an equal start and end without sending", async () => {
            render(<AccountNotificationsForm account={account} />);

            fireEvent.click(quietSwitch() as HTMLElement);
            fireEvent.change(
                screen.getByLabelText(notificationsCopy.quietHours.end),
                { target: { value: "22:00" } }
            );
            save();

            await screen.findByText(
                notificationsCopy.quietHours.validation.sameTime
            );
            expect(updateNotificationsMutateMock).not.toHaveBeenCalled();
        });

        it("drops an unsaved time when quiet hours are turned off", () => {
            render(<AccountNotificationsForm account={account} />);
            const end = () =>
                screen.getByLabelText(
                    notificationsCopy.quietHours.end
                ) as HTMLInputElement;

            fireEvent.click(quietSwitch() as HTMLElement);
            fireEvent.change(end(), { target: { value: "09:00" } });
            fireEvent.click(quietSwitch() as HTMLElement);
            fireEvent.click(quietSwitch() as HTMLElement);

            expect(end().value).toBe("07:00");
        });

        it("clears the equal-times error when the start is what gets fixed", async () => {
            render(<AccountNotificationsForm account={account} />);
            const sameTime = () =>
                screen.queryByText(
                    notificationsCopy.quietHours.validation.sameTime
                );

            fireEvent.click(quietSwitch() as HTMLElement);
            fireEvent.change(
                screen.getByLabelText(notificationsCopy.quietHours.end),
                { target: { value: "22:00" } }
            );
            save();
            await waitFor(() => expect(sameTime()).not.toBeNull());

            fireEvent.change(
                screen.getByLabelText(notificationsCopy.quietHours.start),
                { target: { value: "21:00" } }
            );

            await waitFor(() => expect(sameTime()).toBeNull());
        });

        it("keeps an unsaved edit when the account is read again", () => {
            const { rerender } = render(
                <AccountNotificationsForm account={account} />
            );
            const merged = () =>
                screen.getByRole("switch", {
                    name: switchName(notificationsCopy.types.pr_merged, "app"),
                });

            fireEvent.click(merged());
            // A new avatar URL, the same preferences object, as the query cache shares it.
            rerender(
                <AccountNotificationsForm
                    account={{ ...account, avatarUrl: "signed-again" }}
                />
            );

            expect(merged().getAttribute("aria-checked")).toBe("true");
        });

        it("shows the push column on the first device without dropping an unsaved edit", () => {
            pushListMock.mockReturnValue(listOf([]));
            const { rerender } = render(
                <AccountNotificationsForm account={account} />
            );
            const merged = () =>
                screen.getByRole("switch", {
                    name: switchName(notificationsCopy.types.pr_merged, "app"),
                });
            fireEvent.click(merged());

            pushListMock.mockReturnValue(listOf([DEVICE]));
            rerender(<AccountNotificationsForm account={account} />);

            expect(pushSwitch()).not.toBeNull();
            expect(merged().getAttribute("aria-checked")).toBe("true");
        });
    });
});
