"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { ModeToggle } from "@repo/design-system/components/ui/mode-toggle";
import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@repo/design-system/components/ui/sheet";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { HouseIcon, MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";
import NotificationsBell from "@/shared/components/notifications/NotificationsBell";
import RunnersStatus from "@/shared/components/runners/RunnersStatus";
import { useUnreadNotificationsCount } from "@/shared/hooks/useUnreadNotificationsCount";
import { BoardSectionNav } from "./BoardSectionNav";
import { BoardSettingsLink } from "./BoardSettingsLink";
import ProfileDropdown from "./ProfileDropdown";

export function MobileNavMenu({ boardId }: { boardId: string | null }) {
    const { dictionary, locale } = getDictionary();
    const menuCopy = dictionary.apps.app.pages.common.boards.nav.mobileMenu;
    const [open, setOpen] = useState(false);
    const { count } = useUnreadNotificationsCount();
    const pathname = usePathname();
    const boardsListUrl = COMMON_ROUTES(dictionary, locale).boards.list.url;
    const isOnBoardsList = pathname === boardsListUrl;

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
            <SheetContent
                className="w-18 gap-0 overflow-y-auto overscroll-contain p-0"
                showCloseButton={false}
                side="right"
            >
                <SheetHeader className="sr-only">
                    <SheetTitle>{menuCopy.title}</SheetTitle>
                    <SheetDescription>{menuCopy.description}</SheetDescription>
                </SheetHeader>
                <div className="flex flex-col items-center gap-2 px-2 py-3">
                    <SheetClose asChild>
                        <Button
                            aria-label={dictionary.components.dialog.close}
                            size="icon-lg"
                            variant="ghost"
                        >
                            <XIcon aria-hidden />
                        </Button>
                    </SheetClose>
                    <Link
                        aria-current={isOnBoardsList ? "page" : undefined}
                        aria-label={
                            dictionary.apps.app.pages.navbar.homeLinkLabel
                        }
                        className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                            isOnBoardsList && "bg-accent text-foreground"
                        )}
                        href={boardsListUrl}
                        onClick={() => setOpen(false)}
                    >
                        <HouseIcon aria-hidden className="size-5" />
                    </Link>
                    {boardId ? (
                        <section
                            aria-label={menuCopy.sections}
                            className="border-t pt-2"
                        >
                            <BoardSectionNav
                                boardId={boardId}
                                onNavigate={() => setOpen(false)}
                                orientation="vertical"
                            />
                        </section>
                    ) : null}
                    <section
                        aria-label={menuCopy.you}
                        className="flex flex-col items-center gap-2 border-t pt-3 *:min-h-10 *:min-w-10"
                    >
                        <RunnersStatus compact />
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
