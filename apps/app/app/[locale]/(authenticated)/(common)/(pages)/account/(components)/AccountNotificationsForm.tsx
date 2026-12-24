"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Button } from "@repo/design-system/components/ui/button";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import {
    type AccountDTO,
    DEFAULT_NOTIFICATION_PREFERENCES,
    type NotificationType,
} from "@repo/sdk/src/types";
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
import {
    type AccountNotificationsFormValues,
    buildAccountNotificationsSchema,
} from "../(validations)/accountFormSchema";

const TYPE_ORDER: NotificationType[] = [
    "stage_failed",
    "runner_offline",
    "waiting_input",
    "pr_opened",
    "pr_conflict",
    "card_released",
    "discovery_finished",
    "cycle_finished",
    "cycle_schedule_failed",
    "stage_finished",
    "card_moved",
    "retry_scheduled",
    "pr_merged",
    "base_checks_failed",
];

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

    const schema = useMemo(() => buildAccountNotificationsSchema(), []);

    const form = useForm<AccountNotificationsFormValues>({
        resolver: zodResolver(schema),
        defaultValues: DEFAULT_NOTIFICATION_PREFERENCES,
    });

    useEffect(() => {
        if (account) {
            form.reset(account.preferences.notifications);
        }
    }, [account, form]);

    const askPermission = async () => {
        setPermission(await requestBrowserNotificationPermission());
    };

    return (
        <Form {...form}>
            <form
                className="flex w-full flex-1 flex-col gap-6"
                onSubmit={form.handleSubmit((values) =>
                    updateNotificationsMutation.mutate({
                        preferences: { notifications: values },
                    })
                )}
            >
                <SettingsSection
                    description={notificationsCopy.typesDescription}
                    headingLevel={3}
                    title={notificationsCopy.typesTitle}
                >
                    <div className="flex flex-col gap-4">
                        {TYPE_ORDER.map((type) => (
                            <HookFormSwitch<AccountNotificationsFormValues>
                                description={
                                    notificationsCopy.types[type].description
                                }
                                key={type}
                                label={notificationsCopy.types[type].label}
                                name={type}
                            />
                        ))}
                    </div>
                </SettingsSection>
                <SettingsSection
                    description={notificationsCopy.browserDescription}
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
