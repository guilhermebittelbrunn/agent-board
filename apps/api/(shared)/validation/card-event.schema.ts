import {
    type AnswerQuestionsInput,
    answerQuestionsInputSchema,
    cardCommentCreateInputSchema,
    cardCommentEditSchema,
    type MarkInfraPendingInput,
    markInfraPendingInputSchema,
    type SuggestionTargetInput,
    suggestionTargetSchema,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { z } from "zod";

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

const validationFailed = (): { ok: false; response: Response } => ({
    ok: false,
    response: Response.json(
        { error: { code: "VALIDATION_FAILED" } },
        { status: HTTP_STATUS.BAD_REQUEST }
    ),
});

export function parseCreateCardComment(
    body: unknown
): Parsed<z.infer<typeof cardCommentCreateInputSchema>> {
    const parsed = cardCommentCreateInputSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseCardCommentEdit(
    body: unknown
): Parsed<z.infer<typeof cardCommentEditSchema>> {
    const parsed = cardCommentEditSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseAnswerQuestions(
    body: unknown
): Parsed<AnswerQuestionsInput> {
    const parsed = answerQuestionsInputSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseMarkInfraPending(
    body: unknown
): Parsed<MarkInfraPendingInput> {
    const parsed = markInfraPendingInputSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseSuggestionTarget(
    body: unknown
): Parsed<SuggestionTargetInput> {
    const parsed = suggestionTargetSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}
