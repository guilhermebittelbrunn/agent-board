"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormTextarea } from "@repo/design-system/components/form/hookform/hookformTextarea";
import { Button } from "@repo/design-system/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import { findDiscardStage } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import {
    buildDiscardCardFormSchema,
    type DiscardCardFormValues,
} from "../(validations)/discardCardFormSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type DiscardCardDialogProps = {
    card: CardDTO | null;
    board: Pick<BoardViewDTO, "config">;
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    onConfirm: (card: CardDTO, reason: string) => Promise<unknown>;
    onCancel: () => void;
};

/** Discarding asks why; the reason stays in the form when the API refuses, for a retry. */
export function DiscardCardDialog({
    card,
    board,
    isPending,
    boardsDictionary,
    onConfirm,
    onCancel,
}: DiscardCardDialogProps) {
    const { dictionary } = getDictionary();
    const copy = boardsDictionary.board.discardDialog;
    const schema = useMemo(
        () => buildDiscardCardFormSchema(dictionary),
        [dictionary]
    );
    const form = useForm<DiscardCardFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { reason: "" },
    });
    const recordStage = findDiscardStage(board.config);

    useEffect(() => {
        if (card === null) {
            form.reset({ reason: "" });
        }
    }, [form, card]);

    const onSubmit = async (values: DiscardCardFormValues) => {
        if (card === null) {
            return;
        }
        try {
            await onConfirm(card, values.reason);
        } catch {
            // The mutation already showed the error; the reason stays for a retry.
        }
    };

    return (
        <Dialog
            onOpenChange={(open) => {
                if (!(open || isPending)) {
                    onCancel();
                }
            }}
            open={card !== null}
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {fillMessage(copy.title, { title: card?.title ?? "" })}
                    </DialogTitle>
                    <DialogDescription>
                        {recordStage
                            ? fillMessage(copy.descriptionVia, {
                                  stage: recordStage.column,
                              })
                            : copy.description}
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form
                        className="flex flex-col gap-4"
                        noValidate
                        onSubmit={form.handleSubmit(onSubmit)}
                    >
                        <HookFormTextarea<DiscardCardFormValues>
                            className="min-h-24"
                            label={copy.reason.label}
                            name="reason"
                            placeholder={copy.reason.placeholder}
                        />
                        <DialogFooter>
                            <Button
                                disabled={isPending}
                                onClick={onCancel}
                                type="button"
                                variant="outline"
                            >
                                {copy.cancel}
                            </Button>
                            <Button
                                loading={isPending}
                                type="submit"
                                variant="destructive"
                            >
                                {copy.confirm}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
