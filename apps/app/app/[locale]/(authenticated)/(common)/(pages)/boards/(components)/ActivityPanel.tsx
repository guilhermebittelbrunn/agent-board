"use client";

import { cn } from "@repo/design-system/lib/utils";
import { type ReactNode, useEffect, useRef } from "react";

const PLACEMENT_CLASS = {
    aside: "max-h-[70dvh] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-10rem)]",
    stacked: "max-h-[70dvh]",
    side: "max-h-[70dvh] md:max-h-[calc(90dvh-8rem)]",
} as const;

type ActivityPanelProps = {
    title: string;
    children: ReactNode;
    footer?: ReactNode;
    /** The list scrolls to its end whenever this value changes. */
    scrollKey: string | number;
    /**
     * `aside` sticks beside the main column from `lg` up; `stacked` always flows below it;
     * `side` fills a side rail that already sticks, from `md` up.
     */
    placement?: "aside" | "stacked" | "side";
};

export function ActivityPanel({
    title,
    children,
    footer,
    scrollKey,
    placement = "aside",
}: ActivityPanelProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const pendingHashRef = useRef<string | null>(null);
    const appliedHashRef = useRef<{ key: string | number; id: string } | null>(
        null
    );

    useEffect(() => {
        const element = scrollRef.current;
        if (!element) {
            return;
        }
        // StrictMode runs the effect twice for the same key; the repeat must land on the same target.
        const applied = appliedHashRef.current;
        if (applied && applied.key === scrollKey) {
            document
                .getElementById(applied.id)
                ?.scrollIntoView({ block: "center" });
            return;
        }
        appliedHashRef.current = null;
        // Only the hash the page opened with is a deep link; one set later by an in-page
        // anchor was already scrolled to by the browser and must not hijack the next update.
        if (pendingHashRef.current === null) {
            pendingHashRef.current = window.location.hash.slice(1);
        }
        const target = pendingHashRef.current
            ? document.getElementById(pendingHashRef.current)
            : null;
        if (target && element.contains(target)) {
            appliedHashRef.current = { key: scrollKey, id: target.id };
            pendingHashRef.current = "";
            target.scrollIntoView({ block: "center" });
            return;
        }
        element.scrollTop = element.scrollHeight;
    }, [scrollKey]);

    return (
        <section
            className={cn(
                "flex min-h-80 min-w-0 flex-col rounded-xl border bg-card",
                PLACEMENT_CLASS[placement]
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
