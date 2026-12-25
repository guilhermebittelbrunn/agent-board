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
import { declaredDependents } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { useListBoardCards } from "../(hooks)/useListBoardCards";
import {
    buildRevertDeliveryFormSchema,
    type RevertDeliveryFormValues,
} from "../(validations)/revertDeliveryFormSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type RevertDeliveryDialogProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    onClose: () => void;
};

type RevertDialogCopy =
    BoardsDictionary["cardDetail"]["pullRequest"]["revert"]["dialog"];

function Dependents({
    boardId,
    slug,
    copy,
}: {
    boardId: string;
    slug: string;
    copy: RevertDialogCopy;
}) {
    const { data: cards, isLoading, error } = useListBoardCards(boardId);
    const dependents = declaredDependents(cards, slug);

    if (isLoading || error) {
        return (
            <output className="text-muted-foreground text-sm">
                {isLoading ? copy.dependentsLoading : copy.dependentsError}
            </output>
        );
    }
    if (dependents.length === 0) {
        return (
            <p className="text-muted-foreground text-sm">
                {copy.dependentsEmpty}
            </p>
        );
    }
    return (
        <div className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
            <p className="font-medium">
                {fillMessage(copy.dependentsTitle, {
                    count: dependents.length,
                })}
            </p>
            <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {dependents.map((dependent) => (
                    <li className="break-words" key={dependent.id}>
                        {dependent.title}
                    </li>
                ))}
            </ul>
            <p className="text-muted-foreground text-xs">
                {copy.dependentsNote}
            </p>
        </div>
    );
}

/** The reason stays in the form when the API refuses, for a retry. */
export function RevertDeliveryDialog({
    board,
    card,
    boardsDictionary,
    onClose,
}: RevertDeliveryDialogProps) {
    const { dictionary } = getDictionary();
    const copy = boardsDictionary.cardDetail.pullRequest.revert.dialog;
    const { revertDeliveryMutation } = useBoardCardCrud(board.id);
    const schema = useMemo(
        () => buildRevertDeliveryFormSchema(dictionary),
        [dictionary]
    );
    const form = useForm<RevertDeliveryFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { reason: "" },
    });
    const { isPending } = revertDeliveryMutation;
    const number = card.pullRequest?.number ?? "";

    return (
        <Dialog
            onOpenChange={(open) => {
                if (!(open || isPending)) {
                    onClose();
                }
            }}
            open
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {fillMessage(copy.title, { number })}
                    </DialogTitle>
                    <DialogDescription className="break-words">
                        {fillMessage(copy.description, {
                            number,
                            base: card.pullRequest?.baseRef ?? "",
                        })}
                    </DialogDescription>
                </DialogHeader>
                <Dependents boardId={board.id} copy={copy} slug={card.slug} />
                <Form {...form}>
                    <form
                        className="flex flex-col gap-4"
                        noValidate
                        onSubmit={form.handleSubmit(({ reason }) =>
                            revertDeliveryMutation.mutate(
                                { card, reason },
                                { onSuccess: onClose }
                            )
                        )}
                    >
                        <HookFormTextarea<RevertDeliveryFormValues>
                            className="min-h-24"
                            label={copy.reasonLabel}
                            name="reason"
                            placeholder={copy.reasonPlaceholder}
                        />
                        <DialogFooter>
                            <Button
                                disabled={isPending}
                                onClick={onClose}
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
