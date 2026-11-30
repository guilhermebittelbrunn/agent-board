import { cn } from "@repo/design-system/lib/utils";
import { CircleAlertIcon } from "lucide-react";

export type LoadErrorStateProps = {
    message: string;
    className?: string;
};

export function LoadErrorState({ message, className }: LoadErrorStateProps) {
    return (
        <div
            className={cn(
                "flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center",
                className
            )}
        >
            <CircleAlertIcon
                aria-hidden
                className="size-5 text-muted-foreground"
            />
            <p className="max-w-sm text-muted-foreground text-sm">{message}</p>
        </div>
    );
}
