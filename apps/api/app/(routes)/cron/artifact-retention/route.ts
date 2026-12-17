import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { expireArtifactImages } from "@/(shared)/lib/artifact-retention";
import { isBearer } from "@/(shared)/lib/cron-secret";
import { withFirestoreQuota } from "@/(shared)/lib/firestore-quota";
import { isStorageConfigured } from "@/(shared)/lib/storage";
import { env } from "@/env";

const refuse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** The clock that deletes the pictures of cards past their board's retention. Answers counts only, never board or card data. */
export const GET = withFirestoreQuota(async (req: NextRequest) => {
    const secret = env.CRON_SECRET;
    if (!secret) {
        return refuse("CRON_NOT_CONFIGURED", HTTP_STATUS.SERVICE_UNAVAILABLE);
    }
    if (!isBearer(req.headers.get("authorization"), secret)) {
        return refuse("CRON_UNAUTHORIZED", HTTP_STATUS.UNAUTHORIZED);
    }
    if (!isStorageConfigured()) {
        return refuse(
            "STORAGE_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    return Response.json({ data: await expireArtifactImages(new Date()) });
});
