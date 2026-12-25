"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemMedia,
    ItemTitle,
} from "@repo/design-system/components/ui/item";
import { useIsMobile } from "@repo/design-system/hooks/useMediaQuery";
import { cn } from "@repo/design-system/lib/utils";
import {
    describeNotification,
    type NotificationDTO,
} from "@repo/sdk/src/types";
import {
    BellIcon,
    CheckIcon,
    CpuIcon,
    type LucideIcon,
    RefreshCwIcon,
    SquareKanbanIcon,
    TelescopeIcon,
} from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { useShallow } from "zustand/react/shallow";
import { isModifiedClick } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useOpenDetail";
import { useDetailOpenMode } from "@/shared/lib/detailOpenPreference";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import {
    type NotificationLevel,
    type NotificationOrigin,
    type NotificationsCopy,
    notificationDetailTarget,
    notificationHref,
    notificationLevel,
    notificationOrigin,
} from "@/shared/lib/notifications";
import { useDetailOverlayBridgeStore } from "@/shared/stores/detailOverlayBridgeStore";

const ORIGIN_ICONS: Record<NotificationOrigin, LucideIcon> = {
    task: SquareKanbanIcon,
    discovery: TelescopeIcon,
    cycle: RefreshCwIcon,
    runner: CpuIcon,
    other: BellIcon,
};

const LEVEL_ICON_CLASSES: Record<NotificationLevel, string> = {
    info: "text-signal",
    warning: "text-warning",
    error: "text-destructive",
};

type NotificationItemProps = {
    notification: NotificationDTO;
    copy: NotificationsCopy;
    locale: string;
    markPending: boolean;
    onMarkRead: (id: string) => void;
    onNavigate: () => void;
};

export function NotificationItem({
    notification,
    copy,
    locale,
    markPending,
    onMarkRead,
    onNavigate,
}: NotificationItemProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const { title, body } = describeNotification(copy, notification);
    const level = notificationLevel(notification.type);
    const origin = notificationOrigin(notification.type);
    const OriginIcon = ORIGIN_ICONS[origin];
    const iconLabel = copy.iconLabel
        .replace("{origin}", copy.origin[origin])
        .replace("{level}", copy.levelName[level]);
    const href = notificationHref(locale, notification);
    const unread = notification.readAt === null;
    const bridge = useDetailOverlayBridgeStore(
        useShallow((state) => ({ boardId: state.boardId, open: state.open }))
    );
    const mode = useDetailOpenMode();
    const isMobile = useIsMobile();
    const detail = notificationDetailTarget(notification);

    const followLink = (event: MouseEvent) => {
        if (unread) {
            onMarkRead(notification.id);
        }
        if (
            detail &&
            href &&
            bridge.open &&
            bridge.boardId === detail.boardId &&
            mode !== "page" &&
            !isMobile &&
            !isModifiedClick(event)
        ) {
            event.preventDefault();
            bridge.open(detail.target, href);
        }
        onNavigate();
    };

    return (
        <Item
            className={cn("items-start", unread && "bg-muted/50")}
            data-unread={unread || undefined}
            size="sm"
        >
            <ItemMedia>
                <OriginIcon
                    aria-label={iconLabel}
                    className={cn("size-4", LEVEL_ICON_CLASSES[level])}
                    role="img"
                />
            </ItemMedia>
            <ItemContent className="min-w-0">
                <ItemTitle className="w-full">
                    {unread && (
                        <span className="size-2 shrink-0 rounded-full bg-primary">
                            <span className="sr-only">{copy.unread}</span>
                        </span>
                    )}
                    {href ? (
                        <Link
                            className="truncate underline-offset-4 hover:underline"
                            href={href}
                            onClick={followLink}
                        >
                            {title}
                        </Link>
                    ) : (
                        <span className="truncate">{title}</span>
                    )}
                </ItemTitle>
                <ItemDescription className="line-clamp-3 text-pretty">
                    {body}
                </ItemDescription>
                <time
                    className="text-muted-foreground text-xs"
                    dateTime={notification.createdAt}
                >
                    {formatDateTime(notification.createdAt)}
                </time>
            </ItemContent>
            {unread && (
                <ItemActions>
                    <Button
                        aria-label={copy.markRead}
                        disabled={markPending}
                        onClick={() => onMarkRead(notification.id)}
                        size="icon-sm"
                        title={copy.markRead}
                        variant="ghost"
                    >
                        <CheckIcon aria-hidden="true" />
                    </Button>
                </ItemActions>
            )}
        </Item>
    );
}
