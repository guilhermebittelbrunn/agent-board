"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { CheckIcon, CopyIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

const COPY_FEEDBACK_MS = 2000;

type CopyState = "idle" | "copied" | "failed";

type CommandLineLabels = {
    copy: string;
    copied: string;
    copyFailed: string;
    copyAria: string;
};

const COPY_ICON = {
    idle: <CopyIcon aria-hidden />,
    copied: <CheckIcon aria-hidden className="text-success" />,
    failed: <XIcon aria-hidden className="text-destructive" />,
} as const;

export function RunnerCommandLine({
    command,
    boardsDictionary,
    labels,
    multiline = false,
}: {
    command: string;
    boardsDictionary: BoardsDictionary;
    labels?: CommandLineLabels;
    multiline?: boolean;
}) {
    const registerCopy = boardsDictionary.credentials.register;
    const copyLabels = labels ?? {
        copy: registerCopy.copy,
        copied: registerCopy.copied,
        copyFailed: registerCopy.copyFailed,
        copyAria: fillMessage(registerCopy.copyAria, { command }),
    };
    const [copyState, setCopyState] = useState<CopyState>("idle");

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(command);
            setCopyState("copied");
        } catch {
            setCopyState("failed");
        }
        setTimeout(() => setCopyState("idle"), COPY_FEEDBACK_MS);
    };

    const label = {
        idle: copyLabels.copy,
        copied: copyLabels.copied,
        failed: copyLabels.copyFailed,
    }[copyState];

    return (
        <div
            className={cn(
                "flex min-w-0 gap-1 rounded-md border bg-muted/60 py-1 pr-1 pl-3",
                multiline ? "items-start" : "items-center"
            )}
        >
            <code
                className={cn(
                    "min-w-0 flex-1 rounded-xs py-1 font-mono text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    multiline
                        ? "max-h-64 overflow-y-auto whitespace-pre-wrap break-words"
                        : "overflow-x-auto whitespace-nowrap"
                )}
                // biome-ignore lint/a11y/noNoninteractiveTabindex: on a narrow screen the command scrolls sideways, and only a focusable box can be scrolled from the keyboard.
                tabIndex={0}
                translate="no"
            >
                {command}
            </code>
            <Button
                aria-label={copyLabels.copyAria}
                className={cn(
                    "shrink-0 text-muted-foreground hover:text-foreground",
                    copyState === "failed" && "max-w-48 whitespace-normal"
                )}
                onClick={copy}
                size="xs"
                type="button"
                variant="ghost"
            >
                {COPY_ICON[copyState]}
                <span className="hidden sm:inline">{label}</span>
            </Button>
            <output aria-live="polite" className="sr-only">
                {copyState === "idle" ? "" : label}
            </output>
        </div>
    );
}
