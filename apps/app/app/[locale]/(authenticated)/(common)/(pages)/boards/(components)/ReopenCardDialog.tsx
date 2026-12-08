"use client";

import { HookFormRadioGroup } from "@repo/design-system/components/form/hookform/hookformRadioGroup";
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
import {
    type CardReopenTarget,
    findStageConfig,
    reopenPlacement,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type ReopenCardFormValues = { target: CardReopenTarget };

type ReopenCardDialogProps = {
    card: CardDTO | null;
    board: Pick<BoardViewDTO, "config">;
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    onConfirm: (card: CardDTO, target: CardReopenTarget) => Promise<unknown>;
    onCancel: () => void;
};

/** The card goes back to the stage it left, or to Tasks; without that stage only Tasks is offered. */
export function ReopenCardDialog({
    card,
    board,
    isPending,
    boardsDictionary,
    onConfirm,
    onCancel,
}: ReopenCardDialogProps) {
    const copy = boardsDictionary.board.reopenDialog;
    const form = useForm<ReopenCardFormValues>({
        defaultValues: { target: "stage" },
    });
    const originStage = card
        ? (() => {
              const placement = reopenPlacement(card, board.config, "stage");
              return placement.lane === "stage"
                  ? findStageConfig(board.config, placement.stageKey)
                  : undefined;
          })()
        : undefined;

    useEffect(() => {
        form.reset({ target: originStage ? "stage" : "tasks" });
    }, [form, originStage]);

    const onSubmit = async (values: ReopenCardFormValues) => {
        if (card === null) {
            return;
        }
        try {
            await onConfirm(card, values.target);
        } catch {
            // The mutation already showed the error; the dialog stays open for a retry.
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
                    <DialogDescription>{copy.description}</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form
                        className="flex flex-col gap-4"
                        noValidate
                        onSubmit={form.handleSubmit(onSubmit)}
                    >
                        {originStage ||
                        card?.discard?.stageKey == null ? null : (
                            <p className="text-muted-foreground text-sm">
                                {copy.noStage}
                            </p>
                        )}
                        <HookFormRadioGroup<ReopenCardFormValues>
                            label={copy.target.label}
                            name="target"
                            options={[
                                ...(originStage
                                    ? [
                                          {
                                              value: "stage",
                                              label: fillMessage(
                                                  copy.target.stage,
                                                  { stage: originStage.column }
                                              ),
                                          },
                                      ]
                                    : []),
                                { value: "tasks", label: copy.target.tasks },
                            ]}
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
                            <Button loading={isPending} type="submit">
                                {copy.confirm}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
