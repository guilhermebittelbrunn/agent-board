"use client";

import { cn } from "@repo/design-system/lib/utils";
import { type ReactNode, useEffect, useRef } from "react";

type ActivityPanelProps = {
    title: string;
    children: ReactNode;
    footer?: ReactNode;
    /** The list scrolls to its end whenever this value changes. */
    scrollKey: string | number;
    /** `aside` sticks beside the main column from `lg` up; `stacked` always flows below it. */
    placement?: "aside" | "stacked";
};

export function ActivityPanel({
    title,
    children,
    footer,
    scrollKey,
    placement = "aside",
}: ActivityPanelProps) {
    const scrollRef = useRef<HTMLDivElement>(null);

    // biome-ignore lint/correctness/useExhaustiveDependencies: scrollKey is the trigger, not a value read inside
    useEffect(() => {
        const element = scrollRef.current;
        if (element) {
            element.scrollTop = element.scrollHeight;
        }
    }, [scrollKey]);

    return (
        <section
            className={cn(
                "flex min-h-80 min-w-0 flex-col rounded-xl border bg-card",
                placement === "aside"
                    ? "max-h-[70dvh] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-10rem)]"
                    : "max-h-[70dvh]"
            )}
        >
            <h2 className="border-b px-4 py-3 font-semibold text-sm tracking-tight">
                {title}
            </h2>
            <div
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"
                ref={scrollRef}
            >
                {children}
            </div>
            {footer ? <div className="border-t p-3">{footer}</div> : null}
        </section>
    );
}
