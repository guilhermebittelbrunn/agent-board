import type { StageExecutorRefusal } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";

/** The refusal of a run that only a local runner can take, as the response the route sends. */
export function executorRefusalResponse(
    refusal: StageExecutorRefusal
): Response {
    return refusal === "stage_not_served"
        ? Response.json(
              { error: { code: "RUN_NO_CREDENTIAL_FOR_STAGE" } },
              { status: HTTP_STATUS.CONFLICT }
          )
        : Response.json(
              { error: { code: "RUN_EXECUTOR_UNAVAILABLE" } },
              { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
          );
}
