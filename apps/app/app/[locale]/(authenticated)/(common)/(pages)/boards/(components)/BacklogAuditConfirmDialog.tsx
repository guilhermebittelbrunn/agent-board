"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BacklogAuditConfirmDialogProps = {
    open: boolean;
    command: string;
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    onConfirm: () => void;
    onCancel: () => void;
};

export function BacklogAuditConfirmDialog({
    open,
    command,
    isPending,
    boardsDictionary,
    onConfirm,
    onCancel,
}: BacklogAuditConfirmDialogProps) {
    const confirmCopy = boardsDictionary.board.backlogAudit.confirm;

    return (
        <Dialog
            onOpenChange={(next) => {
                if (!next) {
                    onCancel();
                }
            }}
            open={open}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{confirmCopy.title}</DialogTitle>
                    <DialogDescription>
                        {fillMessage(confirmCopy.description, { command })}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button onClick={onCancel} type="button" variant="outline">
                        {confirmCopy.cancel}
                    </Button>
                    <Button
                        loading={isPending}
                        onClick={onConfirm}
                        type="button"
                    >
                        {confirmCopy.confirm}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
