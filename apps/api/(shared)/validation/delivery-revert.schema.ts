import { revertDeliverySchema } from "@repo/kanban-contract";
import type { RevertDeliveryRequest } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

export function parseRevertDelivery(
    body: unknown
): Parsed<RevertDeliveryRequest> {
    const parsed = revertDeliverySchema.safeParse(body);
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
