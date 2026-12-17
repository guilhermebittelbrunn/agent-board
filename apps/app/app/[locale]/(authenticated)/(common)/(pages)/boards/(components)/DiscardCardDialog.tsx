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
import type { DiscardRequest } from "./discardCards";

type DiscardCardDialogProps = {
    request: DiscardRequest | null;
    board: Pick<BoardViewDTO, "config">;
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    onConfirm: (cards: CardDTO[], reason: string) => Promise<unknown>;
    onCancel: () => void;
};

type DiscardDialogCopy = BoardsDictionary["board"]["discardDialog"];

function description(
    copy: DiscardDialogCopy,
    stage: string | undefined,
    count: number
): string {
    if (count > 1) {
        return stage
            ? fillMessage(copy.descriptionViaMany, { stage, count })
            : copy.descriptionMany;
    }
    return stage
        ? fillMessage(copy.descriptionVia, { stage })
        : copy.description;
}

/** Discarding asks why; the reason stays in the form when the API refuses, for a retry. */
export function DiscardCardDialog({
    request,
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
        form.reset({ reason: request?.initialReason ?? "" });
    }, [form, request]);

    const cards = request?.cards ?? [];
    const many = cards.length > 1;

    const onSubmit = async (values: DiscardCardFormValues) => {
        if (request === null) {
            return;
        }
        try {
            await onConfirm(request.cards, values.reason);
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
            open={request !== null}
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {many
                            ? fillMessage(copy.titleMany, {
                                  count: cards.length,
                              })
                            : fillMessage(copy.title, {
                                  title: cards[0]?.title ?? "",
                              })}
                    </DialogTitle>
                    <DialogDescription>
                        {description(copy, recordStage?.column, cards.length)}
                    </DialogDescription>
                </DialogHeader>
                {request?.outcome ? (
                    <output className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                        <p className="font-medium">
                            {fillMessage(copy.partial, {
                                discarded: request.outcome.discarded,
                                total: request.outcome.total,
                            })}
                        </p>
                        <ul className="flex flex-col gap-1 text-xs">
                            {request.outcome.refused.map((refusal) => (
                                <li key={refusal.card.id}>
                                    {fillMessage(copy.refusedItem, {
                                        title: refusal.card.title,
                                        reason: refusal.message,
                                    })}
                                </li>
                            ))}
                        </ul>
                    </output>
                ) : null}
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
