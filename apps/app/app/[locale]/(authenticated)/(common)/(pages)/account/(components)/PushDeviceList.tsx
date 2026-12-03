"use client";

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@repo/design-system/components/ui/alert-dialog";
import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import type { PushSubscriptionDTO } from "@repo/sdk/src/types";
import { useState } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";

type PushDeviceListProps = {
    devices: PushSubscriptionDTO[];
    thisDeviceId: string | null;
    isRemoving: boolean;
    onRemove: (device: PushSubscriptionDTO) => void;
};

const fill = (template: string, values: Record<string, string>): string =>
    Object.entries(values).reduce(
        (message, [name, value]) => message.replaceAll(`{${name}}`, value),
        template
    );

export function PushDeviceList({
    devices,
    thisDeviceId,
    isRemoving,
    onRemove,
}: PushDeviceListProps) {
    const { dictionary } = getDictionary();
    const pushCopy =
        dictionary.apps.app.pages.common.account.notifications.push;
    const formatDateTime = useFormatDisplayDateTime();
    const [toRemove, setToRemove] = useState<PushSubscriptionDTO | null>(null);

    const labelOf = (device: PushSubscriptionDTO): string => {
        const browser = device.browser ?? pushCopy.unknownBrowser;
        return device.os
            ? fill(pushCopy.deviceLabel, { browser, os: device.os })
            : fill(pushCopy.deviceLabelNoOs, { browser });
    };

    if (devices.length === 0) {
        return (
            <p className="rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm">
                {pushCopy.devicesEmpty}
            </p>
        );
    }

    return (
        <>
            <ul className="flex flex-col divide-y rounded-lg border bg-background">
                {devices.map((device) => (
                    <li
                        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        key={device.id}
                    >
                        <div className="flex min-w-0 flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-medium text-sm">
                                    {labelOf(device)}
                                </span>
                                {device.id === thisDeviceId ? (
                                    <Badge variant="secondary">
                                        {pushCopy.thisDevice}
                                    </Badge>
                                ) : null}
                            </div>
                            <span className="text-muted-foreground text-xs">
                                {fill(pushCopy.since, {
                                    date: formatDateTime(device.createdAt),
                                })}
                            </span>
                        </div>
                        <Button
                            aria-label={fill(pushCopy.removeLabel, {
                                device: labelOf(device),
                            })}
                            onClick={() => setToRemove(device)}
                            size="sm"
                            type="button"
                            variant="outline"
                        >
                            {pushCopy.remove}
                        </Button>
                    </li>
                ))}
            </ul>
            <AlertDialog
                onOpenChange={(open) => {
                    if (!open) {
                        setToRemove(null);
                    }
                }}
                open={toRemove !== null}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {pushCopy.removeDialog.title}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {fill(pushCopy.removeDialog.description, {
                                device: toRemove ? labelOf(toRemove) : "",
                            })}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            {pushCopy.removeDialog.cancel}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isRemoving}
                            onClick={() => {
                                if (toRemove) {
                                    onRemove(toRemove);
                                }
                            }}
                            variant="destructive"
                        >
                            {pushCopy.removeDialog.confirm}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
