import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";

type EmptyStateProps = {
    description: ReactNode;
    title?: string;
    action?: ReactNode;
    className?: string;
};

export function EmptyState({
    description,
    title,
    action,
    className,
}: EmptyStateProps) {
    if (!(title || action)) {
        return (
            <p
                className={cn(
                    "text-pretty rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm",
                    className
                )}
            >
                {description}
            </p>
        );
    }

    return (
        <div
            className={cn(
                "flex flex-col items-start gap-1 rounded-lg border border-dashed px-4 py-3",
                className
            )}
        >
            {title ? <p className="font-medium text-sm">{title}</p> : null}
            <p className="text-pretty text-muted-foreground text-sm">
                {description}
            </p>
            {action ? <div className="mt-2">{action}</div> : null}
        </div>
    );
}
