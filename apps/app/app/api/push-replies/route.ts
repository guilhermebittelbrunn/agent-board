import { Client } from "@repo/sdk/src/client/index";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";

type ApiFailure = {
    response?: { status?: number; data?: { error?: { code?: unknown } } };
};

const failure = (code: string, status: number): Response =>
    Response.json({ error: { code } }, { status });

/**
 * The service worker cannot import the SDK or know the API's address, so it posts here, on
 * its own origin, and this handler relays the one-use token. No cookie is read: the token is
 * the only credential, and the API checks the person's role when it is spent.
 */
export async function POST(request: Request) {
    const url = process.env.NEXT_PUBLIC_API_URL;
    if (!url) {
        return failure(
            "PUSH_REPLY_UNAVAILABLE",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    const body: unknown = await request.json().catch(() => null);
    const token =
        typeof body === "object" && body !== null && "token" in body
            ? body.token
            : null;
    if (typeof token !== "string") {
        return failure("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST);
    }

    try {
        const data = await new Client({ url, project: "app" }).pushReply.accept(
            { token }
        );
        return Response.json({ data });
    } catch (error) {
        const { response } = error as ApiFailure;
        const code = response?.data?.error?.code;
        if (response?.status && typeof code === "string") {
            return failure(code, response.status);
        }
        return failure("PUSH_REPLY_UNAVAILABLE", HTTP_STATUS.BAD_GATEWAY);
    }
}
