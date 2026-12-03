"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { Checkbox } from "@repo/design-system/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { Label } from "@repo/design-system/components/ui/label";
import { useEffect, useId, useState } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type PauseDispatchesDialogProps = {
    open: boolean;
    isPending: boolean;
    runningCount: number;
    boardsDictionary: BoardsDictionary;
    onConfirm: (stopRuns: boolean) => void;
    onCancel: () => void;
};

export function PauseDispatchesDialog({
    open,
    isPending,
    runningCount,
    boardsDictionary,
    onConfirm,
    onCancel,
}: PauseDispatchesDialogProps) {
    const dialogCopy = boardsDictionary.board.dispatchPause.dialog;
    const checkboxId = useId();
    const [stopRuns, setStopRuns] = useState(false);

    useEffect(() => {
        if (!open) {
            setStopRuns(false);
        }
    }, [open]);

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
                    <DialogTitle>{dialogCopy.title}</DialogTitle>
                    <DialogDescription>
                        {dialogCopy.description}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex items-start gap-3">
                    <Checkbox
                        checked={stopRuns}
                        className="mt-0.5"
                        id={checkboxId}
                        onCheckedChange={(next) => setStopRuns(next === true)}
                    />
                    <div className="flex flex-col gap-1">
                        <Label htmlFor={checkboxId}>
                            {dialogCopy.stopRuns}
                        </Label>
                        {runningCount > 0 ? (
                            <p className="text-muted-foreground text-sm">
                                {runningCount === 1
                                    ? dialogCopy.stopRunsHintOne
                                    : fillMessage(dialogCopy.stopRunsHint, {
                                          count: runningCount,
                                      })}
                            </p>
                        ) : null}
                    </div>
                </div>
                <DialogFooter>
                    <Button onClick={onCancel} type="button" variant="outline">
                        {dialogCopy.cancel}
                    </Button>
                    <Button
                        loading={isPending}
                        onClick={() => onConfirm(stopRuns)}
                        type="button"
                        variant={stopRuns ? "destructive" : "default"}
                    >
                        {dialogCopy.confirm}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
