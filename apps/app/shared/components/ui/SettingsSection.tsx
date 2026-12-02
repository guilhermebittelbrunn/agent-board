"use client";

import { cn } from "@repo/design-system/lib/utils";
import { type ReactNode, useId } from "react";

const HEADING_TAG = { 2: "h2", 3: "h3" } as const;

type SettingsSectionProps = {
    title: string;
    description?: ReactNode;
    icon?: ReactNode;
    tone?: "default" | "destructive";
    /** 3 when the section sits under a sub-heading of the page, as in the account tabs. */
    headingLevel?: keyof typeof HEADING_TAG;
    children?: ReactNode;
};

export function SettingsSection({
    title,
    icon,
    description,
    tone = "default",
    headingLevel = 2,
    children,
}: SettingsSectionProps) {
    const titleId = useId();
    const Heading = HEADING_TAG[headingLevel];
    const isDestructive = tone === "destructive";

    return (
        <section
            aria-labelledby={titleId}
            className={cn(
                "flex flex-col gap-5 rounded-lg border bg-card p-4 text-card-foreground sm:p-5",
                isDestructive && "border-destructive/40"
            )}
            data-tone={tone}
        >
            <div className="flex flex-col gap-1">
                <Heading
                    className={cn(
                        "flex items-center gap-2 font-semibold text-sm leading-5 [&_svg]:size-4 [&_svg]:shrink-0",
                        isDestructive && "text-destructive"
                    )}
                    id={titleId}
                >
                    {icon}
                    {title}
                </Heading>
                {description ? (
                    <p className="text-muted-foreground text-sm">
                        {description}
                    </p>
                ) : null}
            </div>
            {children}
        </section>
    );
}
