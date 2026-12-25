"use client";

import { ModeToggle } from "@repo/design-system/components/ui/mode-toggle";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BrowserNotificationsBridge } from "@/shared/components/notifications/BrowserNotificationsBridge";
import NotificationsBell from "@/shared/components/notifications/NotificationsBell";
import RunnersStatus from "@/shared/components/runners/RunnersStatus";
import { BoardSectionNav } from "@/shared/components/ui/BoardSectionNav";
import { BoardSettingsLink } from "@/shared/components/ui/BoardSettingsLink";
import { BrandMark } from "@/shared/components/ui/BrandMark";
import { MobileNavMenu } from "@/shared/components/ui/MobileNavMenu";
import { PAGE_GUTTER_CLASS } from "@/shared/components/ui/pageLayout";
import { withLocalePath } from "@/shared/lib/localePath";
import ProfileDropdown from "./ProfileDropdown";

export default function Navbar() {
    const { dictionary, locale } = getDictionary();
    const params = useParams<{ id?: string }>();
    const boardId = typeof params?.id === "string" ? params.id : null;

    return (
        <nav
            className={cn(
                "sticky top-0 z-40 grid h-14 shrink-0 grid-cols-[auto_1fr_auto] items-center gap-3 border-b bg-background/85 backdrop-blur-md supports-backdrop-filter:bg-background/70",
                PAGE_GUTTER_CLASS
            )}
            data-panel-navbar=""
        >
            <BrowserNotificationsBridge />
            <Link
                className="-mx-2 flex h-10 min-w-0 items-center rounded-md px-2 transition-colors hover:bg-accent"
                href={withLocalePath(locale, "/boards")}
            >
                <BrandMark />
                <span className="sr-only">
                    {dictionary.apps.app.pages.navbar.homeLinkLabel}
                </span>
            </Link>
            <div className="hidden justify-self-center md:block">
                {boardId ? <BoardSectionNav boardId={boardId} /> : null}
            </div>
            <div className="hidden shrink-0 items-center justify-end gap-1 md:flex">
                <RunnersStatus />
                <NotificationsBell />
                {boardId ? <BoardSettingsLink boardId={boardId} /> : null}
                <ModeToggle triggerProps={{ size: "icon" }} />
                <ProfileDropdown />
            </div>
            <MobileNavMenu boardId={boardId} />
        </nav>
    );
}
