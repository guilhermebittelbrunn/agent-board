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
import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import { ATTACHMENTS_PER_DRAFT } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { useAttachmentPicker } from "../(hooks)/useAttachmentPicker";
import { useSpecDraftCrud } from "../(hooks)/useSpecDraftCrud";
import {
    ATTACHMENT_ACCEPT,
    ATTACHMENT_MAX_MB,
    attachmentFileError,
    buildNewSpecFormSchema,
    type NewSpecFormValues,
} from "../(validations)/newSpecSchema";
import { AttachmentPicker, DropOverlay } from "./AttachmentPicker";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    clearDraftText,
    readDraftText,
    storeDraftText,
} from "./newSpecDraftStorage";
import { SimilarSpecs } from "./SimilarSpecs";

type NewSpecDialogProps = {
    board: BoardViewDTO;
    open: boolean;
    boardsDictionary: BoardsDictionary;
    onOpenChange: (open: boolean) => void;
    onCreated: (slug: string) => void;
    /** Opens with this text instead of the stored draft, and leaves the stored draft alone. */
    initialText?: string;
    onCloseAutoFocus?: (event: Event) => void;
    /** The card this request came from, left out of the similar list because the text cites it. */
    originSlug?: string;
};

const DRAFT_SAVE_DELAY_MS = 300;

/**
 * Starts a spec draft: free text plus up to five files. Files go up one at a time before
 * the draft is created, so a refused file never leaves a half-made card behind.
 */
export function NewSpecDialog({
    board,
    open,
    boardsDictionary,
    onOpenChange,
    onCreated,
    initialText,
    onCloseAutoFocus,
    originSlug,
}: NewSpecDialogProps) {
    const { dictionary, locale } = getDictionary();
    const newSpecCopy = boardsDictionary.drafts.newSpec;
    const schema = useMemo(
        () => buildNewSpecFormSchema(dictionary),
        [dictionary]
    );
    const form = useForm<NewSpecFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { text: "" },
    });
    const { infoAlert } = useAlert();
    const { createDraftMutation } = useSpecDraftCrud(board.id);
    const createBusy =
        form.formState.isSubmitting || createDraftMutation.isPending;
    const picker = useAttachmentPicker({
        boardId: board.id,
        max: ATTACHMENTS_PER_DRAFT,
        enabled: board.storageAvailable && !createBusy,
        fileError: (file) => attachmentFileError(file, dictionary),
        tooManyMessage: fillMessage(newSpecCopy.tooMany, {
            count: ATTACHMENTS_PER_DRAFT,
        }),
    });
    const { reset: resetAttachments } = picker;
    const isBusy = createBusy || picker.isUploading;
    const canSubmit = board.executor !== null && !isBusy;
    const keepsStoredDraft = initialText === undefined;

    const draftText = form.watch("text");

    useEffect(() => {
        if (open) {
            form.reset({
                text: initialText ?? readDraftText(board.id) ?? "",
            });
        }
    }, [open, board.id, form, initialText]);

    useEffect(() => {
        if (!(open && keepsStoredDraft)) {
            return;
        }
        const timer = window.setTimeout(
            () => storeDraftText(board.id, draftText),
            DRAFT_SAVE_DELAY_MS
        );
        return () => window.clearTimeout(timer);
    }, [open, board.id, draftText, keepsStoredDraft]);

    const reset = () => {
        form.reset({ text: "" });
        resetAttachments();
    };

    const discardDraft = () => {
        if (keepsStoredDraft) {
            clearDraftText(board.id);
        }
        reset();
    };

    const closeKeepingText = () => {
        if (keepsStoredDraft) {
            storeDraftText(board.id, form.getValues("text"));
        }
        if (picker.items.length > 0) {
            infoAlert(newSpecCopy.attachmentsNotKept);
        }
        resetAttachments();
    };

    const onSubmit = async (values: NewSpecFormValues) => {
        const uploaded = await picker.uploadAll();
        if (uploaded === null) {
            return;
        }
        try {
            const result = await createDraftMutation.mutateAsync({
                text: values.text,
                attachments: uploaded,
            });
            if (keepsStoredDraft) {
                clearDraftText(board.id);
            }
            reset();
            onCreated(result.card.slug);
        } catch {
            // The mutation already showed the error; the text and the files stay for a retry.
        }
    };

    return (
        <Dialog
            onOpenChange={(next) => {
                if (!(next || isBusy)) {
                    closeKeepingText();
                }
                if (!isBusy) {
                    onOpenChange(next);
                }
            }}
            open={open}
        >
            <DialogContent
                className="max-h-[90dvh] overflow-hidden sm:max-w-xl"
                onCloseAutoFocus={onCloseAutoFocus}
                {...picker.dropHandlers}
            >
                {picker.isDragging ? (
                    <DropOverlay
                        label={newSpecCopy.dropHint}
                        testId="new-spec-drop-overlay"
                    />
                ) : null}
                <div className="-m-5 grid max-h-[90dvh] gap-4 overflow-y-auto p-5">
                    <DialogHeader>
                        <DialogTitle>{newSpecCopy.title}</DialogTitle>
                        <DialogDescription>
                            {newSpecCopy.description}
                        </DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form
                            className="flex flex-col gap-4"
                            noValidate
                            onSubmit={form.handleSubmit(onSubmit)}
                        >
                            <HookFormTextarea<NewSpecFormValues>
                                className="min-h-32"
                                label={newSpecCopy.textLabel}
                                name="text"
                                placeholder={newSpecCopy.textPlaceholder}
                            />
                            <SimilarSpecs
                                board={board}
                                boardsDictionary={boardsDictionary}
                                originSlug={originSlug}
                                paused={isBusy}
                                text={draftText}
                            />
                            <section className="flex flex-col gap-2">
                                <h3 className="font-medium text-[13px]">
                                    {newSpecCopy.attachments}
                                </h3>
                                {board.storageAvailable ? (
                                    <AttachmentPicker
                                        accept={ATTACHMENT_ACCEPT}
                                        boardsDictionary={boardsDictionary}
                                        disabled={isBusy}
                                        hint={fillMessage(
                                            newSpecCopy.attachHint,
                                            {
                                                count: ATTACHMENTS_PER_DRAFT,
                                                size: ATTACHMENT_MAX_MB,
                                            }
                                        )}
                                        label={newSpecCopy.attach}
                                        locale={locale}
                                        max={ATTACHMENTS_PER_DRAFT}
                                        picker={picker}
                                    />
                                ) : (
                                    <p className="text-pretty text-muted-foreground text-xs">
                                        {newSpecCopy.attachmentsOff}
                                    </p>
                                )}
                            </section>
                            {board.executor === null ? (
                                <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                                    {boardsDictionary.board.noExecutor}
                                </p>
                            ) : null}
                            <DialogFooter>
                                {draftText.trim() === "" ? null : (
                                    <Button
                                        className="sm:mr-auto"
                                        disabled={isBusy}
                                        onClick={discardDraft}
                                        type="button"
                                        variant="ghost"
                                    >
                                        {newSpecCopy.discardDraft}
                                    </Button>
                                )}
                                <Button
                                    disabled={isBusy}
                                    onClick={() => {
                                        closeKeepingText();
                                        onOpenChange(false);
                                    }}
                                    type="button"
                                    variant="outline"
                                >
                                    {newSpecCopy.cancel}
                                </Button>
                                <Button
                                    disabled={!canSubmit}
                                    loading={isBusy}
                                    type="submit"
                                >
                                    {isBusy
                                        ? newSpecCopy.submitting
                                        : newSpecCopy.submit}
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </div>
            </DialogContent>
        </Dialog>
    );
}
