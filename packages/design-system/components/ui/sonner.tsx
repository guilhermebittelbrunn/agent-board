"use client";

import {
    CircleCheckIcon,
    InfoIcon,
    Loader2Icon,
    OctagonXIcon,
    TriangleAlertIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
    // Resolved, never the raw preference: "system" would leave sonner guessing the palette.
    const { resolvedTheme } = useTheme();

    return (
        <Sonner
            className="toaster group"
            icons={{
                success: <CircleCheckIcon className="size-4 text-success" />,
                info: <InfoIcon className="size-4 text-signal" />,
                warning: <TriangleAlertIcon className="size-4 text-warning" />,
                error: <OctagonXIcon className="size-4 text-destructive" />,
                loading: <Loader2Icon className="size-4 animate-spin" />,
            }}
            position="bottom-right"
            style={
                {
                    "--normal-bg": "var(--popover)",
                    "--normal-text": "var(--popover-foreground)",
                    "--normal-border": "var(--border)",
                    "--border-radius": "var(--radius)",
                } as CSSProperties
            }
            theme={resolvedTheme === "dark" ? "dark" : "light"}
            toastOptions={{
                classNames: {
                    toast: "!shadow-float !text-sm !gap-2.5",
                    description: "!text-muted-foreground",
                },
            }}
            {...props}
        />
    );
};

export { Toaster };
