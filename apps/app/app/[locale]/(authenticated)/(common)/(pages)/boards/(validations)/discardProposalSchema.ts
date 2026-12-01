import type { globalTranslations } from "@repo/internationalization/translations/global";
import { DISCARD_REASON_MAX } from "@repo/kanban-contract";
import { z } from "zod";
import { fillMessage } from "../(components)/boardConfigIssueMessage";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type DiscardProposalFormValues = { reason: string };

export function buildDiscardProposalSchema(dictionary: Dictionary) {
    const reasonCopy =
        dictionary.apps.app.pages.common.boards.discoveries.discard.reason;

    return z.object({
        reason: z
            .string()
            .trim()
            .min(1, { message: reasonCopy.required })
            .max(DISCARD_REASON_MAX, {
                message: fillMessage(reasonCopy.tooLong, {
                    max: DISCARD_REASON_MAX,
                }),
            }),
    });
}
