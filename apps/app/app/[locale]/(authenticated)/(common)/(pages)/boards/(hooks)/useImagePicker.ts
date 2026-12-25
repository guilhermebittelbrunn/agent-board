"use client";

import { getDictionary } from "@repo/internationalization/client";
import {
    ARTIFACT_IMAGE_TYPES,
    COMMENT_ATTACHMENTS_MAX,
} from "@repo/kanban-contract";
import { fillMessage } from "../(components)/boardConfigIssueMessage";
import { commentImageError } from "../(validations)/cardEventSchemas";
import { ATTACHMENT_MAX_MB } from "../(validations)/newSpecSchema";
import { useAttachmentPicker } from "./useAttachmentPicker";

/** The picker of a comment or a stage request: a few pictures, each refusal beside its file. */
export function useImagePicker(boardId: string, enabled: boolean) {
    const { dictionary } = getDictionary();
    const copy = dictionary.apps.app.pages.common.boards.imageAttachments;
    const picker = useAttachmentPicker({
        boardId,
        max: COMMENT_ATTACHMENTS_MAX,
        enabled,
        listRefused: true,
        fileError: (file) => commentImageError(file, dictionary),
        tooManyMessage: fillMessage(copy.tooMany, {
            count: COMMENT_ATTACHMENTS_MAX,
        }),
    });
    return {
        picker,
        fieldProps: {
            accept: ARTIFACT_IMAGE_TYPES.join(","),
            max: COMMENT_ATTACHMENTS_MAX,
            label: copy.attach,
            hint: fillMessage(copy.hint, {
                count: COMMENT_ATTACHMENTS_MAX,
                size: ATTACHMENT_MAX_MB,
            }),
        },
        dropHint: copy.dropHint,
    };
}
