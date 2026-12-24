"use client";

import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@repo/design-system/components/ui/alert-dialog";
import { Button } from "@repo/design-system/components/ui/button";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type RemoveCycleItemDialogProps = {
    open: boolean;
    title: string;
    /** Titles of the items of the cycle that depend on the one leaving. */
    dependents: string[];
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    onConfirm: () => void;
    onCancel: () => void;
    onCloseAutoFocus: (event: Event) => void;
};

export function RemoveCycleItemDialog({
    open,
    title,
    dependents,
    isPending,
    boardsDictionary,
    onConfirm,
    onCancel,
    onCloseAutoFocus,
}: RemoveCycleItemDialogProps) {
    const removeCopy = boardsDictionary.cycles.detail.removeItem;

    return (
        <AlertDialog
            onOpenChange={(next) => {
                if (!(next || isPending)) {
                    onCancel();
                }
            }}
            open={open}
        >
            <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {fillMessage(removeCopy.title, { title })}
                    </AlertDialogTitle>
                    <AlertDialogDescription asChild>
                        <div className="flex flex-col gap-2 text-pretty">
                            <p>{removeCopy.description}</p>
                            {dependents.length > 0 ? (
                                <p className="text-foreground">
                                    {fillMessage(
                                        dependents.length === 1
                                            ? removeCopy.dependentOne
                                            : removeCopy.dependentMany,
                                        { list: dependents.join(", ") }
                                    )}
                                </p>
                            ) : null}
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isPending}>
                        {removeCopy.cancel}
                    </AlertDialogCancel>
                    <Button
                        loading={isPending}
                        onClick={onConfirm}
                        type="button"
                        variant="destructive"
                    >
                        {removeCopy.confirm}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
