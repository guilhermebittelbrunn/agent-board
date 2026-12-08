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
import { type BoardConfig, holdsCycleLock } from "@repo/kanban-contract";
import type { CardDTO, CycleDecisionDTO, CycleDTO } from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import {
    buildChangeDecisionSchema,
    type ChangeDecisionFormValues,
} from "../(validations)/changeDecisionSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { decisionReturn } from "./cycleDecisionReturn";
import { stageColumnName } from "./stageColumnName";

type ChangeDecisionDialogProps = {
    decision: CycleDecisionDTO | null;
    decisions: readonly CycleDecisionDTO[];
    cycle: Pick<CycleDTO, "items" | "status">;
    cards: readonly CardDTO[];
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
    isPending: boolean;
    onConfirm: (decision: CycleDecisionDTO, answer: string) => Promise<unknown>;
    onCancel: () => void;
};

/** Asks for the new answer and says, before confirming, where the spec goes back to. */
export function ChangeDecisionDialog({
    decision,
    decisions,
    cycle,
    cards,
    config,
    boardsDictionary,
    isPending,
    onConfirm,
    onCancel,
}: ChangeDecisionDialogProps) {
    const { dictionary } = getDictionary();
    const copy = boardsDictionary.cycles.detail.changeDecision;
    const schema = useMemo(
        () => buildChangeDecisionSchema(dictionary),
        [dictionary]
    );
    const form = useForm<ChangeDecisionFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { answer: "" },
    });

    useEffect(() => {
        form.reset({ answer: decision?.review?.answer ?? "" });
    }, [form, decision]);

    const onSubmit = async (values: ChangeDecisionFormValues) => {
        if (decision === null) {
            return;
        }
        try {
            await onConfirm(decision, values.answer);
        } catch {
            // The mutation already showed the error; the answer stays for a retry.
        }
    };

    const notes = () => {
        if (decision === null) {
            return [];
        }
        const spec =
            cycle.items.find((item) => item.slug === decision.slug)?.title ??
            decision.slug;
        const stageName = (key: string | null) =>
            stageColumnName(config, key, boardsDictionary) ?? key ?? "";
        const back = decisionReturn({
            config,
            decision,
            decisions,
            card: cards.find((card) => card.slug === decision.slug),
        });
        return [
            fillMessage(
                holdsCycleLock(cycle) ? copy.returnLater : copy.returnNow,
                {
                    spec,
                    stage: stageName(back.stageKey),
                }
            ),
            ...(back.redoStageKeys.length > 0
                ? [
                      fillMessage(copy.redo, {
                          stages: back.redoStageKeys.map(stageName).join(", "),
                      }),
                  ]
                : []),
            ...(back.earlierStageKey === null
                ? []
                : [
                      fillMessage(copy.earlier, {
                          spec,
                          stage: stageName(back.earlierStageKey),
                      }),
                  ]),
        ];
    };

    return (
        <Dialog
            onOpenChange={(open) => {
                if (!(open || isPending)) {
                    onCancel();
                }
            }}
            open={decision !== null}
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{copy.title}</DialogTitle>
                    <DialogDescription>{copy.original}</DialogDescription>
                </DialogHeader>
                <p className="whitespace-pre-wrap break-words rounded-md bg-muted px-3 py-2 text-sm">
                    {decision?.decision}
                </p>
                <Form {...form}>
                    <form
                        className="flex flex-col gap-4"
                        noValidate
                        onSubmit={form.handleSubmit(onSubmit)}
                    >
                        <HookFormTextarea<ChangeDecisionFormValues>
                            className="min-h-24"
                            label={copy.answerLabel}
                            name="answer"
                            placeholder={copy.answerPlaceholder}
                        />
                        <ul className="flex flex-col gap-1 text-pretty text-muted-foreground text-sm">
                            {notes().map((note) => (
                                <li key={note}>{note}</li>
                            ))}
                        </ul>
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
