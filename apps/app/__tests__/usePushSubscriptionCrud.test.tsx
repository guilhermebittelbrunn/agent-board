import type {
    PushSubscriptionDTO,
    PushSubscriptionsDTO,
} from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePushSubscriptionCrud } from "@/app/[locale]/(authenticated)/(common)/(pages)/account/(hooks)/usePushSubscriptionCrud";
import { queryKeys } from "@/shared/lib/queryKeys";

const {
    createMock,
    deleteMock,
    subscribeThisDeviceMock,
    unsubscribeThisDeviceMock,
    successAlertMock,
    errorAlertMock,
} = vi.hoisted(() => ({
    createMock: vi.fn(),
    deleteMock: vi.fn(),
    subscribeThisDeviceMock: vi.fn(),
    unsubscribeThisDeviceMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        pushSubscription: {
            create: (...args: unknown[]) => createMock(...args),
            delete: (...args: unknown[]) => deleteMock(...args),
        },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));
vi.mock("@/shared/lib/webPush", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/shared/lib/webPush")>()),
    subscribeThisDevice: (...args: unknown[]) =>
        subscribeThisDeviceMock(...args),
    unsubscribeThisDevice: (...args: unknown[]) =>
        unsubscribeThisDeviceMock(...args),
}));

const { PushSubscribeError } = await import("@/shared/lib/webPush");
const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);

const pushCopy =
    globalTranslations["pt-br"].apps.app.pages.common.account.notifications
        .push;
const KEY = queryKeys.pushSubscriptions.list();
const LIMIT_REACHED = 409;
const NOT_FOUND = 404;
const REQUEST = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: "p", auth: "a" },
};

const device = (id: string): PushSubscriptionDTO => ({
    id,
    browser: "Chrome",
    os: "Android",
    deviceType: "mobile",
    createdAt: "2026-12-02T12:00:00.000Z",
});

const apiError = (status: number, code: string) =>
    Object.assign(new Error(code), {
        isAxiosError: true,
        response: { status, data: { error: { code } } },
    });

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

const cached = () => queryClient.getQueryData<PushSubscriptionsDTO>(KEY);

beforeEach(() => {
    for (const mock of [
        createMock,
        deleteMock,
        subscribeThisDeviceMock,
        unsubscribeThisDeviceMock,
        successAlertMock,
        errorAlertMock,
    ]) {
        mock.mockReset();
    }
    unsubscribeThisDeviceMock.mockResolvedValue(undefined);
    queryClient = new QueryClient({
        defaultOptions: { mutations: { retry: false } },
    });
    queryClient.setQueryData<PushSubscriptionsDTO>(KEY, {
        publicKey: "public",
        devices: [device("a"), device("b")],
    });
});

describe("usePushSubscriptionCrud", () => {
    it("subscribes the browser, posts its JSON and puts the device first in the cache", async () => {
        subscribeThisDeviceMock.mockResolvedValue(REQUEST);
        createMock.mockResolvedValue(device("c"));
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        await act(async () => {
            await result.current.subscribeMutation.mutateAsync("public");
        });

        expect(subscribeThisDeviceMock).toHaveBeenCalledWith("public");
        expect(createMock).toHaveBeenCalledWith(REQUEST);
        expect(cached()?.devices.map((item) => item.id)).toEqual([
            "c",
            "a",
            "b",
        ]);
        expect(successAlertMock).toHaveBeenCalledWith(
            pushCopy.messages.subscribed
        );
    });

    it("does not duplicate a device that subscribes again", async () => {
        subscribeThisDeviceMock.mockResolvedValue(REQUEST);
        createMock.mockResolvedValue(device("a"));
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        await act(async () => {
            await result.current.subscribeMutation.mutateAsync("public");
        });

        expect(cached()?.devices.map((item) => item.id)).toEqual(["a", "b"]);
    });

    it("shows the translated API error code when the API refuses", async () => {
        subscribeThisDeviceMock.mockResolvedValue(REQUEST);
        createMock.mockRejectedValue(
            apiError(LIMIT_REACHED, "PUSH_SUBSCRIPTION_LIMIT_REACHED")
        );
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        act(() => {
            result.current.subscribeMutation.mutate("public");
        });

        await waitFor(() => expect(errorAlertMock).toHaveBeenCalled());
        expect(errorAlertMock).toHaveBeenCalledWith(
            globalTranslations["pt-br"].packages.utils.apiErrors
                .PUSH_SUBSCRIPTION_LIMIT_REACHED
        );
        expect(cached()?.devices).toHaveLength(2);
    });

    it("shows the generic subscribe failure when the browser refuses, without calling the API", async () => {
        subscribeThisDeviceMock.mockRejectedValue(new PushSubscribeError());
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        act(() => {
            result.current.subscribeMutation.mutate("public");
        });

        await waitFor(() =>
            expect(errorAlertMock).toHaveBeenCalledWith(
                pushCopy.messages.subscribeFailed
            )
        );
        expect(createMock).not.toHaveBeenCalled();
    });

    it("removes another device from the cache without touching the local subscription", async () => {
        deleteMock.mockResolvedValue(undefined);
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        await act(async () => {
            await result.current.removeMutation.mutateAsync({
                device: device("a"),
                isThisDevice: false,
            });
        });

        expect(deleteMock).toHaveBeenCalledWith("a");
        expect(cached()?.devices.map((item) => item.id)).toEqual(["b"]);
        expect(unsubscribeThisDeviceMock).not.toHaveBeenCalled();
        expect(successAlertMock).toHaveBeenCalledWith(
            pushCopy.messages.removed
        );
    });

    it("cancels the local subscription when it removes this device", async () => {
        deleteMock.mockResolvedValue(undefined);
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        await act(async () => {
            await result.current.removeMutation.mutateAsync({
                device: device("b"),
                isThisDevice: true,
            });
        });

        expect(unsubscribeThisDeviceMock).toHaveBeenCalledTimes(1);
    });

    it("keeps the device in the cache and shows the error when the removal fails", async () => {
        deleteMock.mockRejectedValue(
            apiError(NOT_FOUND, "PUSH_SUBSCRIPTION_NOT_FOUND")
        );
        const { result } = renderHook(() => usePushSubscriptionCrud(), {
            wrapper,
        });

        act(() => {
            result.current.removeMutation.mutate({
                device: device("a"),
                isThisDevice: false,
            });
        });

        await waitFor(() => expect(errorAlertMock).toHaveBeenCalled());
        expect(cached()?.devices).toHaveLength(2);
    });
});
