import type { globalTranslations } from "@repo/internationalization/translations/global";
import { DELIVERY_REVERT_REASON_MAX } from "@repo/kanban-contract";
import { z } from "zod";
import { fillMessage } from "../(components)/boardConfigIssueMessage";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type RevertDeliveryFormValues = { reason: string };

export function buildRevertDeliveryFormSchema(dictionary: Dictionary) {
    const copy =
        dictionary.apps.app.pages.common.boards.cardDetail.pullRequest.revert
            .dialog;

    return z.object({
        reason: z
            .string()
            .trim()
            .max(DELIVERY_REVERT_REASON_MAX, {
                message: fillMessage(copy.reasonTooLong, {
                    max: DELIVERY_REVERT_REASON_MAX,
                }),
            }),
    });
}
