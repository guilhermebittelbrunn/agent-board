"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Button } from "@repo/design-system/components/ui/button";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import {
    type AccountDTO,
    DEFAULT_NOTIFICATION_PREFERENCES,
    type PushSubscriptionsDTO,
} from "@repo/sdk/src/types";
import { resolveBrowserTimeZone } from "@repo/shared/utils/helpers/auth-request-headers";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import {
    type BrowserNotificationPermission,
    browserNotificationPermission,
    requestBrowserNotificationPermission,
} from "@/shared/lib/browserNotifications";
import { useAccountMutations } from "../(hooks)/useAccountMutations";
import { useListPushSubscriptions } from "../(hooks)/useListPushSubscriptions";
import {
    type AccountNotificationsFormValues,
    buildAccountNotificationsSchema,
    notificationsFormValues,
    toNotificationsRequest,
} from "../(validations)/accountFormSchema";
import {
    NotificationTypeSwitches,
    type PushColumn,
} from "./NotificationTypeSwitches";
import { QuietHoursFields } from "./QuietHoursFields";

function pushColumnOf(
    list: PushSubscriptionsDTO | undefined,
    failed: boolean
): PushColumn {
    if (!list) {
        return failed ? "hidden" : "loading";
    }
    if (list.publicKey === null) {
        return "hidden";
    }
    return list.devices.length === 0 ? "no-device" : "ready";
}

type AccountNotificationsFormProps = {
    account: AccountDTO | undefined;
};

export function AccountNotificationsForm({
    account,
}: AccountNotificationsFormProps) {
    const { dictionary } = getDictionary();
    const notificationsCopy =
        dictionary.apps.app.pages.common.account.notifications;
    const { updateNotificationsMutation } = useAccountMutations();
    const [permission, setPermission] =
        useState<BrowserNotificationPermission>("default");

    useEffect(() => {
        setPermission(browserNotificationPermission());
    }, []);

    const { data: pushList, error: pushError } = useListPushSubscriptions();
    const pushColumn = pushColumnOf(pushList, Boolean(pushError));
    const hasQuietHours = pushColumn === "no-device" || pushColumn === "ready";

    const schema = useMemo(
        () => buildAccountNotificationsSchema(dictionary),
        [dictionary]
    );

    const form = useForm<AccountNotificationsFormValues>({
        resolver: zodResolver(schema),
        defaultValues: notificationsFormValues(
            DEFAULT_NOTIFICATION_PREFERENCES,
            ""
        ),
    });

    // Not `account`: its signed avatar URL changes on every read, which would drop unsaved edits.
    const saved = account?.preferences.notifications;

    useEffect(() => {
        if (saved) {
            form.reset(
                notificationsFormValues(saved, resolveBrowserTimeZone() ?? "")
            );
        }
    }, [saved, form]);

    const askPermission = async () => {
        setPermission(await requestBrowserNotificationPermission());
    };

    return (
        <Form {...form}>
            <form
                className="flex w-full flex-1 flex-col gap-6"
                onSubmit={form.handleSubmit((values) =>
                    updateNotificationsMutation.mutate({
                        preferences: {
                            notifications: toNotificationsRequest(
                                values,
                                saved ?? DEFAULT_NOTIFICATION_PREFERENCES
                            ),
                        },
                    })
                )}
            >
                <SettingsSection
                    description={
                        pushColumn === "loading" || pushColumn === "ready"
                            ? notificationsCopy.typesDescriptionPush
                            : notificationsCopy.typesDescription
                    }
                    headingLevel={3}
                    title={notificationsCopy.typesTitle}
                >
                    <NotificationTypeSwitches pushColumn={pushColumn} />
                </SettingsSection>
                {hasQuietHours && <QuietHoursFields />}
                <SettingsSection
                    description={
                        hasQuietHours
                            ? `${notificationsCopy.browserDescription} ${notificationsCopy.browserQuietNote}`
                            : notificationsCopy.browserDescription
                    }
                    headingLevel={3}
                    title={notificationsCopy.browserTitle}
                >
                    <div className="flex flex-col gap-3">
                        <HookFormSwitch<AccountNotificationsFormValues>
                            disabled={permission === "unsupported"}
                            label={notificationsCopy.browser}
                            name="browser"
                        />
                        <div className="flex flex-wrap items-center gap-3">
                            <p
                                className="text-muted-foreground text-sm"
                                data-testid="browser-notification-permission"
                            >
                                {notificationsCopy.permission[permission]}
                            </p>
                            {permission === "default" && (
                                <Button
                                    onClick={askPermission}
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                >
                                    {notificationsCopy.permission.request}
                                </Button>
                            )}
                        </div>
                    </div>
                </SettingsSection>
                <Footer
                    confirmLabel={notificationsCopy.save}
                    isLoading={updateNotificationsMutation.isPending}
                    showBack={false}
                    sticky={false}
                />
            </form>
        </Form>
    );
}
