import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";
import { normalizeArtifactPath } from "../lib/card-events";

const MAX_ARTIFACT_PATH = 1024;

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

const artifactContentQuerySchema = z.object({
    path: z
        .string()
        .max(MAX_ARTIFACT_PATH)
        .transform((value, ctx) => {
            const normalized = normalizeArtifactPath(value);
            if (normalized === null) {
                ctx.addIssue({ code: "custom" });
                return z.NEVER;
            }
            return normalized;
        })
        .optional(),
});

export type ArtifactContentQuery = z.infer<typeof artifactContentQuerySchema>;

export function parseArtifactContentQuery(
    req: Request
): Parsed<ArtifactContentQuery> {
    const parsed = artifactContentQuerySchema.safeParse({
        path: new URL(req.url).searchParams.get("path") ?? undefined,
    });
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
