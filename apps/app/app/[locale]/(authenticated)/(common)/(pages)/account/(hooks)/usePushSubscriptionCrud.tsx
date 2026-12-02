import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type {
    PushSubscriptionDTO,
    PushSubscriptionsDTO,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import {
    PushSubscribeError,
    subscribeThisDevice,
    unsubscribeThisDevice,
} from "@/shared/lib/webPush";

type RemoveInput = { device: PushSubscriptionDTO; isThisDevice: boolean };

export const usePushSubscriptionCrud = () => {
    const { successAlert, errorAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();
    const pushCopy =
        dictionary.apps.app.pages.common.account.notifications.push;

    const showError = (error: unknown) =>
        errorAlert(handleClientError(new FormattedError(error, locale)));

    const subscribeMutation = useMutation({
        mutationFn: async (publicKey: string) =>
            apiClient.pushSubscription.create(
                await subscribeThisDevice(publicKey)
            ),
        onSuccess: (device) => {
            queryClient.setQueryData<PushSubscriptionsDTO>(
                queryKeys.pushSubscriptions.list(),
                (current) =>
                    current && {
                        ...current,
                        devices: [
                            device,
                            ...current.devices.filter(
                                (candidate) => candidate.id !== device.id
                            ),
                        ],
                    }
            );
            successAlert(pushCopy.messages.subscribed);
        },
        onError: (error) => {
            if (error instanceof PushSubscribeError) {
                errorAlert(pushCopy.messages.subscribeFailed);
                return;
            }
            showError(error);
        },
    });

    const removeMutation = useMutation({
        mutationFn: async ({ device, isThisDevice }: RemoveInput) => {
            await apiClient.pushSubscription.delete(device.id);
            if (isThisDevice) {
                await unsubscribeThisDevice();
            }
        },
        onSuccess: (_result, { device }) => {
            queryClient.setQueryData<PushSubscriptionsDTO>(
                queryKeys.pushSubscriptions.list(),
                (current) =>
                    current && {
                        ...current,
                        devices: current.devices.filter(
                            (candidate) => candidate.id !== device.id
                        ),
                    }
            );
            successAlert(pushCopy.messages.removed);
        },
        onError: showError,
    });

    return { subscribeMutation, removeMutation };
};
