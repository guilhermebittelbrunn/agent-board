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
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import {
    buildDiscardProposalSchema,
    type DiscardProposalFormValues,
} from "../(validations)/discardProposalSchema";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type DiscardProposalDialogProps = {
    proposal: DiscoveryProposalDTO | null;
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    onConfirm: (
        proposal: DiscoveryProposalDTO,
        reason: string
    ) => Promise<unknown>;
    onCancel: () => void;
};

/** Discarding asks why: the reason is what the next discoveries of the board read. */
export function DiscardProposalDialog({
    proposal,
    isPending,
    boardsDictionary,
    onConfirm,
    onCancel,
}: DiscardProposalDialogProps) {
    const { dictionary } = getDictionary();
    const copy = boardsDictionary.discoveries.discard;
    const schema = useMemo(
        () => buildDiscardProposalSchema(dictionary),
        [dictionary]
    );
    const form = useForm<DiscardProposalFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { reason: "" },
    });

    useEffect(() => {
        if (proposal === null) {
            form.reset({ reason: "" });
        }
    }, [form, proposal]);

    const onSubmit = async (values: DiscardProposalFormValues) => {
        if (proposal === null) {
            return;
        }
        try {
            await onConfirm(proposal, values.reason);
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
            open={proposal !== null}
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{copy.title}</DialogTitle>
                    <DialogDescription>
                        {proposal?.title ?? copy.description}
                    </DialogDescription>
                </DialogHeader>
                <p className="text-muted-foreground text-sm">
                    {copy.description}
                </p>
                <Form {...form}>
                    <form
                        className="flex flex-col gap-4"
                        noValidate
                        onSubmit={form.handleSubmit(onSubmit)}
                    >
                        <HookFormTextarea<DiscardProposalFormValues>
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
