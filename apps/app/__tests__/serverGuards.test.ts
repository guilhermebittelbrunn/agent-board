import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirectMock, getServerApiClientMock } = vi.hoisted(() => ({
    redirectMock: vi.fn((path: string) => {
        throw new Error(`redirect:${path}`);
    }),
    getServerApiClientMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("@/lib/server/apiServerClient", () => ({
    getServerApiClient: () => getServerApiClientMock(),
}));

const LOCALE = "pt-br";
const UNAUTHORIZED = 401;
const SERVER_ERROR = 500;
const SERVICE_UNAVAILABLE = 503;

function givenSession(user: { uid: string } | null) {
    if (!user) {
        getServerApiClientMock.mockResolvedValue(null);
        return;
    }
    getServerApiClientMock.mockResolvedValue({
        authApi: { me: () => Promise.resolve(user) },
    });
}

/**
 * `getAppSessionUser` is wrapped in React `cache`: a fresh module per case guarantees the
 * session is resolved again instead of served from a memo.
 */
async function loadGuards() {
    vi.resetModules();
    const { requireSession } = await import("@/lib/server/authSession");
    return { requireSession };
}

beforeEach(() => {
    redirectMock.mockClear();
    getServerApiClientMock.mockReset();
});

describe("requireSession", () => {
    it("redirects an anonymous visitor to sign-in", async () => {
        givenSession(null);
        const { requireSession } = await loadGuards();

        await expect(requireSession(LOCALE)).rejects.toThrow(
            "redirect:/pt-br/sign-in"
        );
        expect(redirectMock).toHaveBeenCalledWith("/pt-br/sign-in");
    });

    it("returns the session user without redirecting", async () => {
        givenSession({ uid: "uid-alice" });
        const { requireSession } = await loadGuards();

        expect(await requireSession(LOCALE)).toEqual({ uid: "uid-alice" });
        expect(redirectMock).not.toHaveBeenCalled();
    });
});

describe("requireSession when the API cannot read Firestore", () => {
    const failingWith = (status: number, data: unknown) => {
        getServerApiClientMock.mockResolvedValue({
            authApi: {
                me: () =>
                    Promise.reject(
                        Object.assign(new Error("request failed"), {
                            response: { status, data },
                        })
                    ),
            },
        });
    };

    it("sends the visitor to the service unavailable page on FIRESTORE_QUOTA_EXCEEDED", async () => {
        failingWith(SERVICE_UNAVAILABLE, {
            error: { code: "FIRESTORE_QUOTA_EXCEEDED" },
        });
        const { requireSession } = await loadGuards();

        await expect(requireSession(LOCALE)).rejects.toThrow(
            "redirect:/pt-br/unavailable"
        );
    });

    it("keeps sending any other failure to sign-in", async () => {
        for (const [status, data] of [
            [SERVER_ERROR, ""],
            [UNAUTHORIZED, { error: { code: "AUTH_INVALID_TOKEN" } }],
            [SERVICE_UNAVAILABLE, { error: { code: "GITHUB_UNAVAILABLE" } }],
        ] as const) {
            failingWith(status, data);
            const { requireSession } = await loadGuards();

            await expect(requireSession(LOCALE)).rejects.toThrow(
                "redirect:/pt-br/sign-in"
            );
        }
    });

    it("answers no session to the root layout, so the unavailable page itself renders", async () => {
        failingWith(SERVICE_UNAVAILABLE, {
            error: { code: "FIRESTORE_QUOTA_EXCEEDED" },
        });
        vi.resetModules();
        const { getAppSessionUser } = await import("@/lib/server/authSession");

        expect(await getAppSessionUser()).toBeNull();
        expect(redirectMock).not.toHaveBeenCalled();
    });
});
