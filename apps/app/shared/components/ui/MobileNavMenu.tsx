"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { ModeToggle } from "@repo/design-system/components/ui/mode-toggle";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@repo/design-system/components/ui/sheet";
import { getDictionary } from "@repo/internationalization/client";
import { MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import NotificationsBell from "@/shared/components/notifications/NotificationsBell";
import RunnersStatus from "@/shared/components/runners/RunnersStatus";
import { useUnreadNotificationsCount } from "@/shared/hooks/useUnreadNotificationsCount";
import { BoardSectionNav } from "./BoardSectionNav";
import { BoardSettingsLink } from "./BoardSettingsLink";
import ProfileDropdown from "./ProfileDropdown";

export function MobileNavMenu({ boardId }: { boardId: string | null }) {
    const { dictionary } = getDictionary();
    const menuCopy = dictionary.apps.app.pages.common.boards.nav.mobileMenu;
    const [open, setOpen] = useState(false);
    const { count } = useUnreadNotificationsCount();
    const pathname = usePathname();

    const [openedAt, setOpenedAt] = useState(pathname);
    if (openedAt !== pathname) {
        setOpenedAt(pathname);
        setOpen(false);
    }

    return (
        <Sheet onOpenChange={setOpen} open={open}>
            <SheetTrigger asChild>
                <Button
                    aria-label={menuCopy.open}
                    className="fixed top-3 right-3 z-50 shadow-float md:hidden"
                    size="icon"
                    variant="outline"
                >
                    <MenuIcon aria-hidden className="size-4" />
                    {count > 0 && (
                        <span
                            aria-hidden
                            className="-top-0.5 -right-0.5 absolute size-2.5 rounded-full border-2 border-background bg-signal"
                            data-testid="mobile-menu-unread-dot"
                        />
                    )}
                </Button>
            </SheetTrigger>
            <SheetContent className="gap-2 p-0" side="right">
                <SheetHeader>
                    <SheetTitle>{menuCopy.title}</SheetTitle>
                    <SheetDescription className="sr-only">
                        {menuCopy.description}
                    </SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-4 px-4 pb-4">
                    {boardId ? (
                        <section aria-label={menuCopy.sections}>
                            <BoardSectionNav
                                boardId={boardId}
                                onNavigate={() => setOpen(false)}
                                orientation="vertical"
                            />
                        </section>
                    ) : null}
                    <section
                        aria-label={menuCopy.you}
                        className="flex items-center gap-1 border-t pt-4"
                    >
                        <RunnersStatus />
                        <NotificationsBell />
                        {boardId ? (
                            <BoardSettingsLink boardId={boardId} />
                        ) : null}
                        <ModeToggle triggerProps={{ size: "icon" }} />
                        <ProfileDropdown />
                    </section>
                </div>
            </SheetContent>
        </Sheet>
    );
}
