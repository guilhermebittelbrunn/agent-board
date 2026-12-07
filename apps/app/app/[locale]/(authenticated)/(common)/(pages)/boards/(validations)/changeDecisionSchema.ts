import type { globalTranslations } from "@repo/internationalization/translations/global";
import { MAX_DECISION_ANSWER } from "@repo/kanban-contract";
import { z } from "zod";
import { fillMessage } from "../(components)/boardConfigIssueMessage";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type ChangeDecisionFormValues = { answer: string };

export function buildChangeDecisionSchema(dictionary: Dictionary) {
    const validationCopy =
        dictionary.apps.app.pages.common.boards.cycles.detail.changeDecision
            .validation;

    return z.object({
        answer: z
            .string()
            .trim()
            .min(1, { message: validationCopy.required })
            .max(MAX_DECISION_ANSWER, {
                message: fillMessage(validationCopy.max, {
                    max: MAX_DECISION_ANSWER,
                }),
            }),
    });
}
