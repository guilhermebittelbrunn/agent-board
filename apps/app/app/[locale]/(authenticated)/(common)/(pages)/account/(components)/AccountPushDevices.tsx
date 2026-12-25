"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useCallback, useEffect, useState } from "react";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import {
    currentPushSubscription,
    pushDeviceIdOf,
    type WebPushSupport,
    webPushSupport,
} from "@/shared/lib/webPush";
import { useListPushSubscriptions } from "../(hooks)/useListPushSubscriptions";
import { usePushSubscriptionCrud } from "../(hooks)/usePushSubscriptionCrud";
import { PushDeviceList } from "./PushDeviceList";

export const PUSH_DEVICES_ANCHOR = "push-devices";

export function AccountPushDevices() {
    const { dictionary, locale } = getDictionary();
    const pushCopy =
        dictionary.apps.app.pages.common.account.notifications.push;
    const { data, isLoading, error } = useListPushSubscriptions();
    const { subscribeMutation, removeMutation } = usePushSubscriptionCrud();
    const [support, setSupport] = useState<WebPushSupport>("supported");
    const [thisDeviceId, setThisDeviceId] = useState<string | null>(null);

    const devices = data?.devices;
    const refreshThisDevice = useCallback(() => {
        currentPushSubscription()
            .then((subscription) =>
                subscription ? pushDeviceIdOf(subscription.endpoint) : null
            )
            .then(setThisDeviceId)
            .catch(() => setThisDeviceId(null));
    }, []);

    useEffect(() => {
        setSupport(webPushSupport());
        refreshThisDevice();
    }, [refreshThisDevice]);

    if (data && data.publicKey === null) {
        return null;
    }

    const subscribedHere =
        thisDeviceId !== null &&
        (devices?.some((device) => device.id === thisDeviceId) ?? false);

    const renderAction = () => {
        if (support === "needs-home-screen") {
            return pushCopy.homeScreen;
        }
        if (support === "unsupported") {
            return pushCopy.unsupported;
        }
        if (support === "denied") {
            return pushCopy.denied;
        }
        if (subscribedHere) {
            return pushCopy.thisDeviceOn;
        }
        const publicKey = data?.publicKey;
        return (
            <Button
                disabled={!publicKey || subscribeMutation.isPending}
                onClick={() => {
                    if (publicKey) {
                        subscribeMutation.mutate(publicKey, {
                            onSuccess: refreshThisDevice,
                        });
                    }
                }}
                type="button"
            >
                {subscribeMutation.isPending
                    ? pushCopy.subscribing
                    : pushCopy.subscribe}
            </Button>
        );
    };

    const renderDevices = () => {
        if (error) {
            return (
                <LoadErrorState
                    message={handleClientError(
                        new FormattedError(error, locale)
                    )}
                />
            );
        }
        if (isLoading || !devices) {
            return (
                <p className="text-muted-foreground text-sm">
                    {pushCopy.loading}
                </p>
            );
        }
        return (
            <PushDeviceList
                devices={devices}
                isRemoving={removeMutation.isPending}
                onRemove={(device) =>
                    removeMutation.mutate({
                        device,
                        isThisDevice: device.id === thisDeviceId,
                    })
                }
                thisDeviceId={thisDeviceId}
            />
        );
    };

    const action = renderAction();

    return (
        <div className="scroll-mt-20" id={PUSH_DEVICES_ANCHOR}>
            <SettingsSection
                description={pushCopy.description}
                headingLevel={3}
                title={pushCopy.title}
            >
                <div className="flex flex-col gap-4">
                    {typeof action === "string" ? (
                        <p
                            className="text-muted-foreground text-sm"
                            data-testid="push-support-message"
                        >
                            {action}
                        </p>
                    ) : (
                        <div>{action}</div>
                    )}
                    <div className="flex flex-col gap-2">
                        <h4 className="font-medium text-sm">
                            {pushCopy.devicesTitle}
                        </h4>
                        {renderDevices()}
                    </div>
                </div>
            </SettingsSection>
        </div>
    );
}
