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
import type { BoardViewDTO, UploadedAttachmentDTO } from "@repo/sdk/src/types";
import { PaperclipIcon } from "lucide-react";
import { type DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useSpecDraftCrud } from "../(hooks)/useSpecDraftCrud";
import {
    ATTACHMENT_ACCEPT,
    ATTACHMENT_MAX_MB,
    attachmentFileError,
    buildNewSpecFormSchema,
    type NewSpecFormValues,
} from "../(validations)/newSpecSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    DraftAttachmentList,
    type DraftAttachmentStatus,
} from "./DraftAttachmentList";
import {
    clearDraftText,
    readDraftText,
    storeDraftText,
} from "./newSpecDraftStorage";
import { SimilarSpecs } from "./SimilarSpecs";

type PickedAttachment = {
    key: string;
    file: File;
    status: DraftAttachmentStatus;
    error: string | null;
    uploaded: UploadedAttachmentDTO | null;
};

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

let pickCounter = 0;
const nextKey = () => {
    pickCounter += 1;
    return `attachment-${pickCounter}`;
};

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
    const [attachments, setAttachments] = useState<PickedAttachment[]>([]);
    const [pickError, setPickError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { messageOf, uploadAttachmentMutation, createDraftMutation } =
        useSpecDraftCrud(board.id);
    const isBusy =
        form.formState.isSubmitting ||
        uploadAttachmentMutation.isPending ||
        createDraftMutation.isPending;
    const canSubmit = board.executor !== null && !isBusy;
    const keepsStoredDraft = initialText === undefined;

    const draftText = form.watch("text");
    const [isDragging, setIsDragging] = useState(false);
    const dragDepth = useRef(0);
    const canDrop = board.storageAvailable && !isBusy;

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
        setAttachments([]);
        setPickError(null);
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
        if (attachments.length > 0) {
            infoAlert(newSpecCopy.attachmentsNotKept);
        }
        setAttachments([]);
        setPickError(null);
    };

    const updateAttachment = (key: string, patch: Partial<PickedAttachment>) =>
        setAttachments((current) =>
            current.map((item) =>
                item.key === key ? { ...item, ...patch } : item
            )
        );

    const pickFiles = (files: FileList | null) => {
        const picked = Array.from(files ?? []);
        if (picked.length === 0) {
            return;
        }
        if (attachments.length + picked.length > ATTACHMENTS_PER_DRAFT) {
            setPickError(
                fillMessage(newSpecCopy.tooMany, {
                    count: ATTACHMENTS_PER_DRAFT,
                })
            );
            return;
        }
        const refusal = picked
            .map((file) => attachmentFileError(file, dictionary))
            .find((message) => message !== null);
        if (refusal) {
            setPickError(refusal);
            return;
        }
        setPickError(null);
        setAttachments((current) => [
            ...current,
            ...picked.map((file) => ({
                key: nextKey(),
                file,
                status: "pending" as const,
                error: null,
                uploaded: null,
            })),
        ]);
    };

    const carriesFiles = (event: DragEvent) =>
        canDrop && event.dataTransfer.types.includes("Files");

    const dropHandlers = {
        onDragEnter: (event: DragEvent) => {
            if (carriesFiles(event)) {
                dragDepth.current += 1;
                setIsDragging(true);
            }
        },
        onDragOver: (event: DragEvent) => {
            if (carriesFiles(event)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
            }
        },
        onDragLeave: (event: DragEvent) => {
            if (carriesFiles(event)) {
                dragDepth.current = Math.max(0, dragDepth.current - 1);
                setIsDragging(dragDepth.current > 0);
            }
        },
        onDrop: (event: DragEvent) => {
            if (carriesFiles(event)) {
                event.preventDefault();
                dragDepth.current = 0;
                setIsDragging(false);
                pickFiles(event.dataTransfer.files);
            }
        },
    };

    const uploadAll = async (): Promise<UploadedAttachmentDTO[] | null> => {
        const uploaded: UploadedAttachmentDTO[] = [];
        for (const item of attachments) {
            if (item.uploaded) {
                uploaded.push(item.uploaded);
                continue;
            }
            updateAttachment(item.key, { status: "uploading", error: null });
            try {
                const result = await uploadAttachmentMutation.mutateAsync(
                    item.file
                );
                updateAttachment(item.key, {
                    status: "uploaded",
                    uploaded: result,
                });
                uploaded.push(result);
            } catch (error) {
                updateAttachment(item.key, {
                    status: "error",
                    error: messageOf(error),
                });
                return null;
            }
        }
        return uploaded;
    };

    const onSubmit = async (values: NewSpecFormValues) => {
        const uploaded = await uploadAll();
        if (uploaded === null) {
            return;
        }
        try {
            const result = await createDraftMutation.mutateAsync({
                text: values.text,
                attachments: uploaded.map(({ path, name }) => ({ path, name })),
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
                {...dropHandlers}
            >
                {isDragging ? (
                    <div
                        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[inherit] border-2 border-signal border-dashed bg-signal/5"
                        data-testid="new-spec-drop-overlay"
                    >
                        <span className="rounded-md bg-background px-3 py-1.5 font-medium text-sm shadow-float">
                            {newSpecCopy.dropHint}
                        </span>
                    </div>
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
                                    <>
                                        <DraftAttachmentList
                                            boardsDictionary={boardsDictionary}
                                            items={attachments.map((item) => ({
                                                key: item.key,
                                                name: item.file.name,
                                                size: item.file.size,
                                                contentType: item.file.type,
                                                status: item.status,
                                                error: item.error,
                                            }))}
                                            locale={locale}
                                            onRemove={(key) =>
                                                setAttachments((current) =>
                                                    current.filter(
                                                        (item) =>
                                                            item.key !== key
                                                    )
                                                )
                                            }
                                        />
                                        <input
                                            accept={ATTACHMENT_ACCEPT}
                                            aria-hidden
                                            className="sr-only"
                                            multiple
                                            onChange={(event) => {
                                                pickFiles(event.target.files);
                                                event.target.value = "";
                                            }}
                                            ref={fileInputRef}
                                            tabIndex={-1}
                                            type="file"
                                        />
                                        <Button
                                            className="w-fit"
                                            disabled={
                                                isBusy ||
                                                attachments.length >=
                                                    ATTACHMENTS_PER_DRAFT
                                            }
                                            icon={<PaperclipIcon aria-hidden />}
                                            onClick={() =>
                                                fileInputRef.current?.click()
                                            }
                                            size="sm"
                                            type="button"
                                            variant="outline"
                                        >
                                            {newSpecCopy.attach}
                                        </Button>
                                        <p className="text-muted-foreground text-xs">
                                            {fillMessage(
                                                newSpecCopy.attachHint,
                                                {
                                                    count: ATTACHMENTS_PER_DRAFT,
                                                    size: ATTACHMENT_MAX_MB,
                                                }
                                            )}
                                        </p>
                                        {pickError ? (
                                            <p
                                                className="text-destructive text-sm"
                                                role="alert"
                                            >
                                                {pickError}
                                            </p>
                                        ) : null}
                                    </>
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
