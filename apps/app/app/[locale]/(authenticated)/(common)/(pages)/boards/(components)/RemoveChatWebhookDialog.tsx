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
import { getDictionary } from "@repo/internationalization/client";

type RemoveChatWebhookDialogProps = {
    open: boolean;
    isPending: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    onCloseAutoFocus: (event: Event) => void;
};

export function RemoveChatWebhookDialog({
    open,
    isPending,
    onConfirm,
    onCancel,
    onCloseAutoFocus,
}: RemoveChatWebhookDialogProps) {
    const { dictionary } = getDictionary();
    const removeCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook
            .removeDialog;

    return (
        <Dialog
            onOpenChange={(nextOpen) => {
                if (!(nextOpen || isPending)) {
                    onCancel();
                }
            }}
            open={open}
        >
            <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>{removeCopy.title}</DialogTitle>
                    <DialogDescription>
                        {removeCopy.description}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button
                        disabled={isPending}
                        onClick={onCancel}
                        type="button"
                        variant="outline"
                    >
                        {removeCopy.cancel}
                    </Button>
                    <Button
                        loading={isPending}
                        onClick={onConfirm}
                        type="button"
                        variant="destructive"
                    >
                        {isPending ? removeCopy.removing : removeCopy.confirm}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
