"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { STICKY_ACTION_BAR_CLASS } from "@/shared/components/ui/pageLayout";

export type PageFormFooterProps = {
    cancelLabel: string;
    submitLabel: string;
    onCancel: () => void;
    isSubmitting?: boolean;
    submitDisabled?: boolean;
    className?: string;
};

/**
 * Sticky action bar for forms (cancel + submit). Place **inside** `<form>` so submit works without `form="…"`.
 * Styling matches {@link Container} footer strip.
 */
export function PageFormFooter({
    cancelLabel,
    submitLabel,
    onCancel,
    isSubmitting = false,
    submitDisabled = false,
    className,
}: PageFormFooterProps) {
    return (
        <div
            className={cn(STICKY_ACTION_BAR_CLASS, className)}
            data-sticky-action-bar=""
        >
            <Button onClick={onCancel} type="button" variant="outline">
                {cancelLabel}
            </Button>
            <Button
                disabled={submitDisabled}
                loading={isSubmitting}
                type="submit"
            >
                {submitLabel}
            </Button>
        </div>
    );
}
