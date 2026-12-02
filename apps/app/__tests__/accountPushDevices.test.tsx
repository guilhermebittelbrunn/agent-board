import type { PushSubscriptionsDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
    listState,
    subscribeMutateMock,
    removeMutateMock,
    supportMock,
    currentSubscriptionMock,
    crudState,
} = vi.hoisted(() => ({
    listState: {
        data: undefined as unknown,
        isLoading: false,
        error: null as unknown,
    },
    subscribeMutateMock: vi.fn(),
    removeMutateMock: vi.fn(),
    supportMock: vi.fn(),
    currentSubscriptionMock: vi.fn(),
    crudState: { subscribing: false },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(hooks)/useListPushSubscriptions",
    () => ({ useListPushSubscriptions: () => listState })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(hooks)/usePushSubscriptionCrud",
    () => ({
        usePushSubscriptionCrud: () => ({
            subscribeMutation: {
                mutate: subscribeMutateMock,
                isPending: crudState.subscribing,
            },
            removeMutation: { mutate: removeMutateMock, isPending: false },
        }),
    })
);
vi.mock("@/shared/lib/webPush", () => ({
    webPushSupport: () => supportMock(),
    currentPushSubscription: () => currentSubscriptionMock(),
    pushDeviceIdOf: (endpoint: string) =>
        Promise.resolve(endpoint.split("/").pop() ?? ""),
}));
vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => `em ${value}`,
}));

const { AccountPushDevices } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountPushDevices"
);
const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);

const pushCopy =
    globalTranslations["pt-br"].apps.app.pages.common.account.notifications
        .push;

const device = (id: string, overrides = {}) => ({
    id,
    browser: "Chrome",
    os: "Android",
    deviceType: "mobile" as const,
    createdAt: "2026-12-02T12:00:00.000Z",
    ...overrides,
});

const givenList = (data: PushSubscriptionsDTO | undefined) => {
    listState.data = data;
};

beforeEach(() => {
    vi.clearAllMocks();
    listState.data = undefined;
    listState.isLoading = false;
    listState.error = null;
    crudState.subscribing = false;
    supportMock.mockReturnValue("supported");
    currentSubscriptionMock.mockResolvedValue(null);
});

afterEach(() => {
    cleanup();
});

describe("AccountPushDevices", () => {
    it("renders nothing when the API has no VAPID key", () => {
        givenList({ publicKey: null, devices: [] });

        const { container } = render(<AccountPushDevices />);

        expect(container.innerHTML).toBe("");
    });

    it("shows the loading text while the list is read", () => {
        listState.isLoading = true;

        render(<AccountPushDevices />);

        expect(screen.getByText(pushCopy.loading)).toBeTruthy();
    });

    it("shows the translated error when the list fails", () => {
        listState.error = Object.assign(
            new Error("PUSH_SUBSCRIPTION_NOT_FOUND"),
            {
                isAxiosError: true,
                response: {
                    status: 404,
                    data: { error: { code: "PUSH_SUBSCRIPTION_NOT_FOUND" } },
                },
            }
        );

        render(<AccountPushDevices />);

        expect(
            screen.getByText(
                globalTranslations["pt-br"].packages.utils.apiErrors
                    .PUSH_SUBSCRIPTION_NOT_FOUND
            )
        ).toBeTruthy();
    });

    it("offers the button and subscribes with the API's public key", async () => {
        givenList({ publicKey: "public-key", devices: [] });

        render(<AccountPushDevices />);
        fireEvent.click(
            await screen.findByRole("button", { name: pushCopy.subscribe })
        );

        expect(subscribeMutateMock).toHaveBeenCalledWith("public-key", {
            onSuccess: expect.any(Function),
        });
        expect(screen.getByText(pushCopy.devicesEmpty)).toBeTruthy();
    });

    it("disables the button and says it is activating while the mutation runs", () => {
        givenList({ publicKey: "public-key", devices: [] });
        crudState.subscribing = true;

        render(<AccountPushDevices />);

        const button = screen.getByRole("button", {
            name: pushCopy.subscribing,
        }) as HTMLButtonElement;
        expect(button.disabled).toBe(true);
    });

    it("explains the Home Screen on iOS Safari, without a button", () => {
        givenList({ publicKey: "public-key", devices: [] });
        supportMock.mockReturnValue("needs-home-screen");

        render(<AccountPushDevices />);

        expect(screen.getByText(pushCopy.homeScreen)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: pushCopy.subscribe })
        ).toBeNull();
    });

    it("says the browser does not receive notices when it has no support", () => {
        givenList({ publicKey: "public-key", devices: [] });
        supportMock.mockReturnValue("unsupported");

        render(<AccountPushDevices />);

        expect(screen.getByText(pushCopy.unsupported)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: pushCopy.subscribe })
        ).toBeNull();
    });

    it("asks to unblock the site when the permission is denied, and still lists the devices", () => {
        givenList({ publicKey: "public-key", devices: [device("other")] });
        supportMock.mockReturnValue("denied");

        render(<AccountPushDevices />);

        expect(screen.getByText(pushCopy.denied)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: pushCopy.subscribe })
        ).toBeNull();
        expect(screen.getByText("Chrome no Android")).toBeTruthy();
    });

    it("marks this device and hides the button when the local subscription is in the list", async () => {
        givenList({
            publicKey: "public-key",
            devices: [
                device("mine"),
                device("other", { browser: null, os: null }),
            ],
        });
        currentSubscriptionMock.mockResolvedValue({
            endpoint: "https://fcm.googleapis.com/fcm/send/mine",
        });

        render(<AccountPushDevices />);

        expect(await screen.findByText(pushCopy.thisDeviceOn)).toBeTruthy();
        expect(screen.getByText(pushCopy.thisDevice)).toBeTruthy();
        expect(screen.getByText(pushCopy.unknownBrowser)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: pushCopy.subscribe })
        ).toBeNull();
    });

    it("offers the button again when the local subscription is not in the list", async () => {
        givenList({ publicKey: "public-key", devices: [device("other")] });
        currentSubscriptionMock.mockResolvedValue({
            endpoint: "https://fcm.googleapis.com/fcm/send/gone",
        });

        render(<AccountPushDevices />);

        await waitFor(() => expect(currentSubscriptionMock).toHaveBeenCalled());
        expect(
            screen.getByRole("button", { name: pushCopy.subscribe })
        ).toBeTruthy();
    });

    it("asks to confirm and then removes the chosen device", async () => {
        givenList({ publicKey: "public-key", devices: [device("other")] });

        render(<AccountPushDevices />);
        fireEvent.click(
            screen.getByRole("button", {
                name: pushCopy.removeLabel.replace(
                    "{device}",
                    "Chrome no Android"
                ),
            })
        );
        const dialog = await screen.findByRole("alertdialog");
        expect(removeMutateMock).not.toHaveBeenCalled();
        fireEvent.click(
            within(dialog).getByRole("button", {
                name: pushCopy.removeDialog.confirm,
            })
        );

        expect(removeMutateMock).toHaveBeenCalledWith({
            device: expect.objectContaining({ id: "other" }),
            isThisDevice: false,
        });
    });
});
