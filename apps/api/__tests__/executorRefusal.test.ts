import { describe, expect, it } from "vitest";
import { executorRefusalResponse } from "@/(shared)/lib/orchestrator/executor-refusal";

const CONFLICT = 409;
const SERVICE_UNAVAILABLE = 503;

describe("executorRefusalResponse", () => {
    it("answers 409 RUN_NO_CREDENTIAL_FOR_STAGE when no credential serves the stage", async () => {
        const response = executorRefusalResponse("stage_not_served");

        expect(response.status).toBe(CONFLICT);
        expect(await response.json()).toEqual({
            error: { code: "RUN_NO_CREDENTIAL_FOR_STAGE" },
        });
    });

    it("answers 503 RUN_EXECUTOR_UNAVAILABLE when the runner is outdated", async () => {
        const response = executorRefusalResponse("runner_outdated");

        expect(response.status).toBe(SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: "RUN_EXECUTOR_UNAVAILABLE" },
        });
    });
});
