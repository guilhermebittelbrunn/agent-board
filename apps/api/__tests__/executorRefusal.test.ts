import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { describe, expect, it } from "vitest";
import { executorRefusal } from "@/(shared)/lib/orchestrator/executor-refusal";

describe("executorRefusal", () => {
    it.each([
        [
            "choice_unavailable",
            "RUN_EXECUTOR_CHOICE_UNAVAILABLE",
            HTTP_STATUS.CONFLICT,
        ],
        [
            "stage_not_served",
            "RUN_NO_CREDENTIAL_FOR_STAGE",
            HTTP_STATUS.CONFLICT,
        ],
        [
            "no_executor",
            "RUN_EXECUTOR_UNAVAILABLE",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
        ],
        [
            "runner_outdated",
            "RUN_EXECUTOR_UNAVAILABLE",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
        ],
    ] as const)("maps %s to %s", (refusal, code, status) => {
        expect(executorRefusal(refusal)).toEqual({ code, status });
    });
});
