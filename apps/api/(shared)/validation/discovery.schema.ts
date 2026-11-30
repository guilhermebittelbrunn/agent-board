import {
    type AcceptProposalInput,
    acceptProposalSchema,
    type CreateDiscoveryInput,
    createDiscoverySchema,
    type DiscardProposalInput,
    type DiscoverySettingsInput,
    discardProposalSchema,
    discoverySettingsSchema,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { z } from "zod";

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

function parseWith<T>(schema: z.ZodType<T>, body: unknown): Parsed<T> {
    const parsed = schema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : {
              ok: false,
              response: Response.json(
                  { error: { code: "VALIDATION_FAILED" } },
                  { status: HTTP_STATUS.BAD_REQUEST }
              ),
          };
}

export const parseCreateDiscovery = (
    body: unknown
): Parsed<CreateDiscoveryInput> => parseWith(createDiscoverySchema, body);

export const parseAcceptProposal = (
    body: unknown
): Parsed<AcceptProposalInput> => parseWith(acceptProposalSchema, body);

export const parseDiscardProposal = (
    body: unknown
): Parsed<DiscardProposalInput> => parseWith(discardProposalSchema, body);

export const parseDiscoverySettings = (
    body: unknown
): Parsed<DiscoverySettingsInput> => parseWith(discoverySettingsSchema, body);
