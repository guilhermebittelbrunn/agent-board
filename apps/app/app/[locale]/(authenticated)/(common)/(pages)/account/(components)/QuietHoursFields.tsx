"use client";

import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { HookFormSelect } from "@repo/design-system/components/form/hookform/hookformSelect";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { getDictionary } from "@repo/internationalization/client";
import { resolveBrowserTimeZone } from "@repo/shared/utils/helpers/auth-request-headers";
import { useEffect, useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import type { AccountNotificationsFormValues } from "../(validations)/accountFormSchema";

export function QuietHoursFields() {
    const { dictionary } = getDictionary();
    const quietCopy =
        dictionary.apps.app.pages.common.account.notifications.quietHours;
    const { enabled, timeZone } = useWatch<
        AccountNotificationsFormValues,
        "quietHours"
    >({ name: "quietHours" });
    const { resetField } = useFormContext<AccountNotificationsFormValues>();

    // Turning it off drops what was typed and not saved, so turning it on again shows the saved times.
    useEffect(() => {
        if (!enabled) {
            resetField("quietHours.start");
            resetField("quietHours.end");
            resetField("quietHours.timeZone");
        }
    }, [enabled, resetField]);

    // The saved zone and the browser's may be missing from the runtime's list (`UTC` is).
    const zoneOptions = useMemo(
        () =>
            [
                ...new Set([
                    ...Intl.supportedValuesOf("timeZone"),
                    timeZone,
                    resolveBrowserTimeZone(),
                ]),
            ]
                .filter((zone): zone is string => Boolean(zone))
                .map((zone) => ({ value: zone, label: zone })),
        [timeZone]
    );

    return (
        <SettingsSection
            description={quietCopy.description}
            headingLevel={3}
            title={quietCopy.title}
        >
            <div className="flex flex-col gap-4">
                <HookFormSwitch<AccountNotificationsFormValues>
                    label={quietCopy.enabled}
                    name="quietHours.enabled"
                />
                {enabled && (
                    <>
                        <div className="grid grid-cols-2 items-start gap-3">
                            <HookFormInput<AccountNotificationsFormValues>
                                controllerProps={{
                                    rules: { deps: ["quietHours.end"] },
                                }}
                                label={quietCopy.start}
                                name="quietHours.start"
                                type="time"
                            />
                            <HookFormInput<AccountNotificationsFormValues>
                                label={quietCopy.end}
                                name="quietHours.end"
                                type="time"
                            />
                        </div>
                        <p className="text-muted-foreground text-sm">
                            {quietCopy.overnightHint}
                        </p>
                        <HookFormSelect<AccountNotificationsFormValues>
                            label={quietCopy.timeZone}
                            name="quietHours.timeZone"
                            options={zoneOptions}
                            searchable
                        />
                    </>
                )}
            </div>
        </SettingsSection>
    );
}
