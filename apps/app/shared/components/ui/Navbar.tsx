"use client";

import { ModeToggle } from "@repo/design-system/components/ui/mode-toggle";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import Link from "next/link";
import NotificationsBell from "@/shared/components/notifications/NotificationsBell";
import RunnersStatus from "@/shared/components/runners/RunnersStatus";
import { BrandMark } from "@/shared/components/ui/BrandMark";
import { PAGE_GUTTER_CLASS } from "@/shared/components/ui/pageLayout";
import { withLocalePath } from "@/shared/lib/localePath";
import ProfileDropdown from "./ProfileDropdown";

export default function Navbar() {
    const { dictionary, locale } = getDictionary();

    return (
        <nav
            className={cn(
                "sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/85 backdrop-blur-md supports-backdrop-filter:bg-background/70",
                PAGE_GUTTER_CLASS
            )}
            data-panel-navbar=""
        >
            <Link
                aria-label={dictionary.apps.app.pages.navbar.homeLinkLabel}
                className="-mx-2 flex h-9 min-w-0 items-center rounded-md px-2 transition-colors hover:bg-accent"
                href={withLocalePath(locale, "/boards")}
            >
                <BrandMark />
            </Link>
            <div className="flex shrink-0 items-center justify-end gap-1">
                <RunnersStatus />
                <NotificationsBell />
                <ModeToggle triggerProps={{ size: "icon" }} />
                <ProfileDropdown />
            </div>
        </nav>
    );
}
