"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { PanelRightCloseIcon, PanelRightOpenIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import {
    storeDetailHistoryCollapsed,
    useDetailHistoryCollapsed,
} from "@/shared/lib/detailHistoryPreference";

/** The history column beside a detail in the modal; from `md` up it folds into a narrow rail. */
export function DetailHistoryAside({ children }: { children: ReactNode }) {
    const collapsed = useDetailHistoryCollapsed();
    const contentId = useId();
    const historyCopy =
        getDictionary().dictionary.apps.app.pages.common.boards.detailMode
            .history;
    const Icon = collapsed ? PanelRightOpenIcon : PanelRightCloseIcon;

    return (
        <aside
            className={cn(
                "relative min-w-0 md:sticky md:top-0 md:self-start motion-safe:md:transition-[width] motion-safe:md:duration-200 motion-safe:md:ease-out",
                collapsed ? "md:w-8" : "md:w-[22rem]"
            )}
        >
            <Button
                aria-controls={contentId}
                aria-expanded={!collapsed}
                aria-label={
                    collapsed ? historyCopy.expand : historyCopy.collapse
                }
                className="-left-3 absolute top-4 z-10 hidden rounded-full bg-background md:inline-flex"
                onClick={() => storeDetailHistoryCollapsed(!collapsed)}
                size="icon-sm"
                type="button"
                variant="outline"
            >
                <Icon aria-hidden />
            </Button>
            <div className={cn(collapsed && "md:hidden")} id={contentId}>
                {children}
            </div>
        </aside>
    );
}
