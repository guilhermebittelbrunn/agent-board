import {
    discardCardSchema,
    isValidSlug,
    reopenCardSchema,
    type StartOnReleaseInput,
    startOnReleaseInputSchema,
} from "@repo/kanban-contract";
import type {
    DiscardCardRequest,
    MoveCardRequest,
    ReopenCardRequest,
    ReorderCardsRequest,
} from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";

const MAX_REORDER_SLUGS = 500;

const slugSchema = z.string().refine(isValidSlug);

const moveCardSchema = z.discriminatedUnion("lane", [
    z.object({ lane: z.literal("tasks") }),
    z.object({ lane: z.literal("done") }),
]);

const reorderCardsSchema = z.object({
    slugs: z
        .array(slugSchema)
        .min(1)
        .max(MAX_REORDER_SLUGS)
        .refine((slugs) => new Set(slugs).size === slugs.length),
});

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

const validationFailed = (): { ok: false; response: Response } => ({
    ok: false,
    response: Response.json(
        { error: { code: "VALIDATION_FAILED" } },
        { status: HTTP_STATUS.BAD_REQUEST }
    ),
});

export function parseMoveCard(body: unknown): Parsed<MoveCardRequest> {
    const parsed = moveCardSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseStartOnRelease(
    body: unknown
): Parsed<StartOnReleaseInput> {
    const parsed = startOnReleaseInputSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseDiscardCard(body: unknown): Parsed<DiscardCardRequest> {
    const parsed = discardCardSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseReopenCard(
    body: unknown
): Parsed<Required<ReopenCardRequest>> {
    const parsed = reopenCardSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseReorderCards(body: unknown): Parsed<ReorderCardsRequest> {
    const parsed = reorderCardsSchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

const REVISION_PARAM = /^\d{1,15}$/;
const revisionParamSchema = z
    .string()
    .regex(REVISION_PARAM)
    .transform(Number)
    .optional();

const cardListQuerySchema = z.object({
    revision: revisionParamSchema,
    since: z.iso.datetime().optional(),
});

const cardDetailQuerySchema = z.object({ revision: revisionParamSchema });

export type CardListQuery = z.infer<typeof cardListQuerySchema>;
export type CardDetailQuery = z.infer<typeof cardDetailQuerySchema>;

const queryParam = (params: URLSearchParams, key: string) =>
    params.get(key) ?? undefined;

export function parseCardListQuery(req: Request): Parsed<CardListQuery> {
    const params = new URL(req.url).searchParams;
    const parsed = cardListQuerySchema.safeParse({
        revision: queryParam(params, "revision"),
        since: queryParam(params, "since"),
    });
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}

export function parseCardDetailQuery(req: Request): Parsed<CardDetailQuery> {
    const params = new URL(req.url).searchParams;
    const parsed = cardDetailQuerySchema.safeParse({
        revision: queryParam(params, "revision"),
    });
    return parsed.success
        ? { ok: true, value: parsed.data }
        : validationFailed();
}
