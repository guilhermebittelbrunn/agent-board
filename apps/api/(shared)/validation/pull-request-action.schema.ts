import type { PullRequestActionRequest } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";

const pullRequestActionSchema = z.object({
    expectedHeadSha: z.string().regex(/^[0-9a-f]{40}$/),
});

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

export function parsePullRequestAction(
    body: unknown
): Parsed<PullRequestActionRequest> {
    const parsed = pullRequestActionSchema.safeParse(body);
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
