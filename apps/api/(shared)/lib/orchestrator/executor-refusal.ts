import type { StageExecutorRefusal } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";

export function executorRefusal(refusal: StageExecutorRefusal): {
    code: string;
    status: number;
} {
    if (refusal === "choice_unavailable") {
        return {
            code: "RUN_EXECUTOR_CHOICE_UNAVAILABLE",
            status: HTTP_STATUS.CONFLICT,
        };
    }
    if (refusal === "stage_not_served") {
        return {
            code: "RUN_NO_CREDENTIAL_FOR_STAGE",
            status: HTTP_STATUS.CONFLICT,
        };
    }
    return {
        code: "RUN_EXECUTOR_UNAVAILABLE",
        status: HTTP_STATUS.SERVICE_UNAVAILABLE,
    };
}
