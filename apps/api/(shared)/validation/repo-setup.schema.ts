import { repoSetupOptionsSchema } from "@repo/kanban-contract";
import type { OpenRepoSetupRequest } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";
import { repositoryFullNameSchema } from "./board.schema";

const openRepoSetupSchema = z.object({
    repository: repositoryFullNameSchema,
    options: repoSetupOptionsSchema,
    choices: z.record(z.string(), z.enum(["keep", "preset"])).default({}),
});

export function parseOpenRepoSetup(
    body: unknown
):
    | { ok: true; value: OpenRepoSetupRequest }
    | { ok: false; response: Response } {
    const parsed = openRepoSetupSchema.safeParse(body);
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
