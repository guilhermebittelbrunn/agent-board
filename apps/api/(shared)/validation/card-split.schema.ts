import {
    type CreateSplitDraftsInput,
    createSplitDraftsSchema,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";

export function parseCreateSplitDrafts(
    body: unknown
):
    | { ok: true; value: CreateSplitDraftsInput }
    | { ok: false; response: Response } {
    const parsed = createSplitDraftsSchema.safeParse(body);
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
