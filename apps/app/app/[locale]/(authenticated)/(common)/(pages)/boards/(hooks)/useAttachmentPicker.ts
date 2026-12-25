"use client";

import type { AttachmentLink } from "@repo/kanban-contract";
import type { UploadedAttachmentDTO } from "@repo/sdk/src/types";
import {
    type ClipboardEvent,
    type DragEvent,
    useCallback,
    useRef,
    useState,
} from "react";
import type {
    DraftAttachmentItem,
    DraftAttachmentStatus,
} from "../(components)/DraftAttachmentList";
import { useSpecDraftCrud } from "./useSpecDraftCrud";

type PickedAttachment = {
    key: string;
    file: File;
    status: DraftAttachmentStatus;
    error: string | null;
    /** Listed with its reason, never uploaded and not counted against the limit. */
    refused: boolean;
    uploaded: UploadedAttachmentDTO | null;
};

type UseAttachmentPickerInput = {
    boardId: string;
    max: number;
    /** Off: pasting and dropping do nothing. */
    enabled: boolean;
    fileError: (file: File) => string | null;
    tooManyMessage: string;
    /** `true` lists a refused file beside its reason; otherwise one refused file turns the whole pick away. */
    listRefused?: boolean;
};

let pickCounter = 0;
const nextKey = () => {
    pickCounter += 1;
    return `attachment-${pickCounter}`;
};

/** Files picked, pasted or dropped, uploaded one at a time when the person submits. */
export function useAttachmentPicker({
    boardId,
    max,
    enabled,
    fileError,
    tooManyMessage,
    listRefused = false,
}: UseAttachmentPickerInput) {
    const [picked, setPicked] = useState<PickedAttachment[]>([]);
    const [pickError, setPickError] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const dragDepth = useRef(0);
    const { messageOf, uploadAttachmentMutation } = useSpecDraftCrud(boardId);
    const count = picked.filter((item) => !item.refused).length;
    const canPick = enabled && !isUploading;

    const update = (key: string, patch: Partial<PickedAttachment>) =>
        setPicked((current) =>
            current.map((item) =>
                item.key === key ? { ...item, ...patch } : item
            )
        );

    const pick = (files: FileList | File[] | null) => {
        const next = Array.from(files ?? []).map((file) => {
            const error = fileError(file);
            return {
                key: nextKey(),
                file,
                status: error ? ("error" as const) : ("pending" as const),
                error,
                refused: error !== null,
                uploaded: null,
            };
        });
        if (next.length === 0) {
            return;
        }
        const added = listRefused
            ? next.filter((item) => !item.refused).length
            : next.length;
        if (count + added > max) {
            setPickError(tooManyMessage);
            return;
        }
        const refusal = next.find((item) => item.refused);
        if (refusal && !listRefused) {
            setPickError(refusal.error);
            return;
        }
        setPickError(null);
        setPicked((current) => [
            ...current.filter((item) => !item.refused),
            ...next,
        ]);
    };

    /** A clipboard with text pastes the text: editors put both on it. */
    const onPaste = (event: ClipboardEvent) => {
        const { files, types } = event.clipboardData;
        if (!canPick || types.includes("text/plain") || files.length === 0) {
            return;
        }
        event.preventDefault();
        pick(Array.from(files));
    };

    const carriesFiles = (event: DragEvent) =>
        canPick && event.dataTransfer.types.includes("Files");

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
                pick(event.dataTransfer.files);
            }
        },
    };

    const remove = (key: string) =>
        setPicked((current) => current.filter((item) => item.key !== key));

    const reset = useCallback(() => {
        setPicked([]);
        setPickError(null);
    }, []);

    const uploadEach = async (): Promise<AttachmentLink[] | null> => {
        const links: AttachmentLink[] = [];
        for (const item of picked.filter((entry) => !entry.refused)) {
            let { uploaded } = item;
            if (!uploaded) {
                update(item.key, { status: "uploading", error: null });
                try {
                    uploaded = await uploadAttachmentMutation.mutateAsync(
                        item.file
                    );
                    update(item.key, { status: "uploaded", uploaded });
                } catch (error) {
                    update(item.key, {
                        status: "error",
                        error: messageOf(error),
                    });
                    return null;
                }
            }
            links.push({ path: uploaded.path, name: uploaded.name });
        }
        return links;
    };

    /** `null` when a file failed: what already went up is kept for the next try. */
    const uploadAll = async () => {
        setIsUploading(true);
        try {
            return await uploadEach();
        } finally {
            setIsUploading(false);
        }
    };

    const items: DraftAttachmentItem[] = picked.map((item) => ({
        key: item.key,
        name: item.file.name,
        size: item.file.size,
        contentType: item.file.type,
        status: item.status,
        error: item.error,
    }));

    return {
        items,
        count,
        pickError,
        isDragging,
        isUploading,
        pick,
        onPaste,
        dropHandlers,
        remove,
        uploadAll,
        reset,
    };
}

export type AttachmentPickerState = ReturnType<typeof useAttachmentPicker>;
