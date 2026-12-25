"use client";

import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import type { NotificationType } from "@repo/sdk/src/types";
import { useWatch } from "react-hook-form";
import type { AccountNotificationsFormValues } from "../(validations)/accountFormSchema";
import { PUSH_DEVICES_ANCHOR } from "./AccountPushDevices";
import { fill } from "./PushDeviceList";

const TYPE_ORDER: NotificationType[] = [
    "stage_failed",
    "runner_offline",
    "waiting_input",
    "pr_opened",
    "pr_conflict",
    "pr_reviewed",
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

/** What the push column can show, decided by the account's devices and the server's key. */
export type PushColumn = "loading" | "hidden" | "no-device" | "ready";

/** The switch is 18px tall; the pseudo element grows what a finger can hit. */
const SWITCH_HIT_AREA =
    "relative after:absolute after:-inset-3 after:content-['']";

type TypeRowProps = {
    type: NotificationType;
    pushColumn: PushColumn;
    columns: string;
};

function TypeRow({ type, pushColumn, columns }: TypeRowProps) {
    const { dictionary } = getDictionary();
    const notificationsCopy =
        dictionary.apps.app.pages.common.account.notifications;
    const typeCopy = notificationsCopy.types[type];
    const appOn = useWatch<AccountNotificationsFormValues, typeof type>({
        name: type,
    });
    const switchName = (channel: string) =>
        fill(notificationsCopy.switchLabel, { type: typeCopy.label, channel });

    return (
        <li className={cn("grid min-h-11 items-center gap-x-3 py-2", columns)}>
            <span className="text-sm">{typeCopy.label}</span>
            <div className="flex justify-center">
                <HookFormSwitch<AccountNotificationsFormValues>
                    aria-label={switchName(notificationsCopy.channels.app)}
                    className={SWITCH_HIT_AREA}
                    description={typeCopy.description}
                    name={type}
                />
            </div>
            {pushColumn === "loading" && (
                <Skeleton className="h-[1.15rem] w-8 justify-self-center" />
            )}
            {pushColumn === "ready" && (
                <div className="flex justify-center">
                    <HookFormSwitch<AccountNotificationsFormValues>
                        aria-label={switchName(notificationsCopy.channels.push)}
                        className={SWITCH_HIT_AREA}
                        disabled={!appOn}
                        name={`push.${type}`}
                    />
                </div>
            )}
        </li>
    );
}

export function NotificationTypeSwitches({
    pushColumn,
}: {
    pushColumn: PushColumn;
}) {
    const { dictionary } = getDictionary();
    const notificationsCopy =
        dictionary.apps.app.pages.common.account.notifications;
    const withPush = pushColumn === "loading" || pushColumn === "ready";
    const columns = withPush
        ? "grid-cols-[minmax(0,1fr)_3.5rem_5rem]"
        : "grid-cols-[minmax(0,1fr)_3.5rem]";

    return (
        <div className="flex flex-col gap-2">
            {pushColumn === "no-device" && (
                <p className="text-muted-foreground text-sm">
                    {notificationsCopy.noDevice.text}{" "}
                    <a
                        className="rounded-sm text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                        href={`#${PUSH_DEVICES_ANCHOR}`}
                    >
                        {notificationsCopy.noDevice.link}
                    </a>
                </p>
            )}
            {/* Each switch carries its column in its own name, so this row is visual only. */}
            <div
                aria-hidden="true"
                className={cn(
                    "grid items-end gap-x-3 text-center text-muted-foreground text-xs",
                    columns
                )}
            >
                <span />
                <span>{notificationsCopy.channels.app}</span>
                {withPush && <span>{notificationsCopy.channels.push}</span>}
            </div>
            <ul className="flex flex-col divide-y">
                {TYPE_ORDER.map((type) => (
                    <TypeRow
                        columns={columns}
                        key={type}
                        pushColumn={pushColumn}
                        type={type}
                    />
                ))}
            </ul>
        </div>
    );
}
