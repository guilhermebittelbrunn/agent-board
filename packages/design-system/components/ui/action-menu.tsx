"use client";

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@repo/design-system/components/ui/alert-dialog";
import { buttonVariants } from "@repo/design-system/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@repo/design-system/components/ui/dropdown-menu";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { type CSSProperties, type ReactNode, useRef, useState } from "react";

export type ActionMenuItem = {
    icon: ReactNode;
    key: string;
    label: string;
    style?: CSSProperties;
    onClick?: () => void;
};

export type ActionMenuDeleteLabels = {
    action?: string;
    /** Label of the button that closes the confirmation without deleting. */
    cancel?: string;
    confirmTitle?: string;
    confirmDescription?: string;
};

interface ActionsMenuProps {
    onEdit?: () => void;
    onDelete?: () => void;
    deleteLabels?: ActionMenuDeleteLabels;
    items?: ActionMenuItem[];
    className?: string;
    /** Names the trigger when a list renders one menu per row, e.g. "Actions for <name>". */
    triggerLabel?: string;
}

export function ActionsMenu({
    onEdit,
    onDelete,
    deleteLabels,
    items,
    className,
    triggerLabel,
}: ActionsMenuProps) {
    const { dictionary } = getDictionary();
    const translation = dictionary.components.actionMenu;
    const deleteAction = deleteLabels?.action ?? translation.delete;
    const deleteConfirmTitle =
        deleteLabels?.confirmTitle ?? translation.deleteConfirmTitle;
    const deleteConfirmDescription =
        deleteLabels?.confirmDescription ??
        translation.deleteConfirmDescription;

    const [confirmOpen, setConfirmOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const extraItems = items ?? [];

    return (
        <>
            <DropdownMenu modal={false}>
                <DropdownMenuTrigger
                    aria-label={triggerLabel ?? translation.trigger}
                    ref={triggerRef}
                    className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" }),
                        "text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground",
                        className
                    )}
                    type="button"
                >
                    <MoreHorizontalIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                    {onEdit ? (
                        <DropdownMenuItem onSelect={onEdit}>
                            <PencilIcon aria-hidden />
                            {translation.edit}
                        </DropdownMenuItem>
                    ) : null}
                    {extraItems.map((item) => (
                        <DropdownMenuItem
                            key={item.key}
                            onSelect={() => item.onClick?.()}
                            style={item.style}
                        >
                            {item.icon}
                            {item.label}
                        </DropdownMenuItem>
                    ))}
                    {onDelete ? (
                        <>
                            {onEdit || extraItems.length > 0 ? (
                                <DropdownMenuSeparator />
                            ) : null}
                            <DropdownMenuItem
                                onSelect={() => setConfirmOpen(true)}
                                variant="destructive"
                            >
                                <Trash2Icon aria-hidden />
                                {deleteAction}
                            </DropdownMenuItem>
                        </>
                    ) : null}
                </DropdownMenuContent>
            </DropdownMenu>
            {onDelete ? (
                <AlertDialog onOpenChange={setConfirmOpen} open={confirmOpen}>
                    <AlertDialogContent
                        {...(deleteConfirmDescription
                            ? {}
                            : { "aria-describedby": undefined })}
                        onCloseAutoFocus={(event) => {
                            // The dialog has no trigger of its own: it opens from a menu item
                            // that no longer exists, so focus goes back to the menu button.
                            event.preventDefault();
                            triggerRef.current?.focus();
                        }}
                        size="sm"
                    >
                        <AlertDialogHeader>
                            <AlertDialogTitle>{deleteConfirmTitle}</AlertDialogTitle>
                            {deleteConfirmDescription ? (
                                <AlertDialogDescription>
                                    {deleteConfirmDescription}
                                </AlertDialogDescription>
                            ) : null}
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>
                                {deleteLabels?.cancel ??
                                    translation.deleteConfirmCancel}
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={() => onDelete()}
                                variant="destructive"
                            >
                                {deleteLabels?.action ?? translation.deleteConfirmOk}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            ) : null}
        </>
    );
}
