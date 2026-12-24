"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { PaperclipIcon } from "lucide-react";
import { useRef } from "react";
import type { AttachmentPickerState } from "../(hooks)/useAttachmentPicker";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { DraftAttachmentList } from "./DraftAttachmentList";

type AttachmentPickerProps = {
    picker: AttachmentPickerState;
    accept: string;
    max: number;
    label: string;
    hint: string;
    disabled: boolean;
    locale: string;
    boardsDictionary: BoardsDictionary;
};

/** The picked files, the button that adds more and the reason a pick was turned away. */
export function AttachmentPicker({
    picker,
    accept,
    max,
    label,
    hint,
    disabled,
    locale,
    boardsDictionary,
}: AttachmentPickerProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    return (
        <>
            <DraftAttachmentList
                boardsDictionary={boardsDictionary}
                items={picker.items}
                locale={locale}
                onRemove={picker.remove}
            />
            <input
                accept={accept}
                aria-hidden
                className="sr-only"
                multiple
                onChange={(event) => {
                    picker.pick(event.target.files);
                    event.target.value = "";
                }}
                ref={inputRef}
                tabIndex={-1}
                type="file"
            />
            <Button
                className="pointer-coarse:min-h-11 w-fit"
                disabled={disabled || picker.count >= max}
                icon={<PaperclipIcon aria-hidden />}
                onClick={() => inputRef.current?.click()}
                size="sm"
                type="button"
                variant="outline"
            >
                {label}
            </Button>
            <p className="text-muted-foreground text-xs">{hint}</p>
            {picker.pickError ? (
                <p className="text-destructive text-sm" role="alert">
                    {picker.pickError}
                </p>
            ) : null}
        </>
    );
}

export function DropOverlay({
    label,
    testId,
}: {
    label: string;
    testId: string;
}) {
    return (
        <div
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[inherit] border-2 border-signal border-dashed bg-signal/5"
            data-testid={testId}
        >
            <span className="rounded-md bg-background px-3 py-1.5 font-medium text-sm shadow-float">
                {label}
            </span>
        </div>
    );
}
