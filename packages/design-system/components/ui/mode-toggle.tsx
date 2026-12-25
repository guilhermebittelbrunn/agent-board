"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { flushSync } from "react-dom";
import { Button } from "./button";

type ModeToggleProps = {
    triggerProps?: React.ComponentProps<typeof Button>;
};

const ICON_SWAP =
    "size-4 transition-[opacity,transform,filter] duration-200 ease-out";

export const ModeToggle = ({ triggerProps }: ModeToggleProps) => {
    const { resolvedTheme, setTheme } = useTheme();
    const { dictionary } = getDictionary();
    const modeToggleCopy = dictionary.components.modeToggle;
    const trigger = triggerProps ?? {};

    const toggle = () => {
        const next = resolvedTheme === "dark" ? "light" : "dark";
        const reducesMotion = window.matchMedia?.(
            "(prefers-reduced-motion: reduce)"
        ).matches;
        if (!document.startViewTransition || reducesMotion) {
            setTheme(next);
            return;
        }
        document.startViewTransition(() => flushSync(() => setTheme(next)));
    };

    return (
        <Button
            {...trigger}
            className={cn(
                "relative shrink-0 text-muted-foreground hover:text-foreground",
                trigger.className
            )}
            onClick={toggle}
            size={trigger.size ?? "icon-sm"}
            type="button"
            variant={trigger.variant ?? "ghost"}
        >
            <MoonIcon
                aria-hidden
                data-slot="mode-toggle-icon"
                className={cn(
                    ICON_SWAP,
                    "dark:-rotate-45 scale-100 opacity-100 dark:scale-75 dark:opacity-0 dark:blur-[2px]"
                )}
            />
            <SunIcon
                aria-hidden
                data-slot="mode-toggle-icon"
                className={cn(
                    ICON_SWAP,
                    "absolute rotate-45 scale-75 opacity-0 blur-[2px] dark:rotate-0 dark:scale-100 dark:opacity-100 dark:blur-none"
                )}
            />
            {/* resolvedTheme is undefined on the server, so the label follows the <html> class instead of JS state to avoid a hydration mismatch. */}
            <span className="sr-only dark:hidden">{modeToggleCopy.useDark}</span>
            <span className="sr-only hidden dark:inline">
                {modeToggleCopy.useLight}
            </span>
        </Button>
    );
};
