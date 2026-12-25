import { z } from "zod";
import { MAX_MARKDOWN } from "./agentContract";
import { cardCommentCreateSchema } from "./cardEvent";

/** Each picture an agent opens takes room in its session, so one comment carries few. */
export const COMMENT_ATTACHMENTS_MAX = 3;
const MAX_PATH = 200;
const MAX_NAME = 200;

export const attachmentLinkSchema = z.object({
    path: z.string().min(1).max(MAX_PATH),
    name: z.string().trim().min(1).max(MAX_NAME),
});
export type AttachmentLink = z.infer<typeof attachmentLinkSchema>;

export const commentAttachmentsSchema = z
    .array(attachmentLinkSchema)
    .max(COMMENT_ATTACHMENTS_MAX);

export const cardCommentCreateInputSchema = cardCommentCreateSchema
    .extend({
        markdown: z.string().trim().max(MAX_MARKDOWN).default(""),
        attachments: commentAttachmentsSchema.default([]),
    })
    .refine((value) => value.markdown !== "" || value.attachments.length > 0, {
        path: ["markdown"],
    });

/** Whether an empty text is acceptable depends on the comment having pictures, which only the route knows. */
export const cardCommentEditSchema = z.object({
    markdown: z.string().trim().max(MAX_MARKDOWN),
});
