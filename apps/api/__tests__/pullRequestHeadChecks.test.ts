import { describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import { listHeadChecks } from "@/(shared)/lib/pull-request/pull-request-head-checks";

const REPO = {
    installationId: 1,
    owner: "agent-board-demo",
    name: "sample-app",
};
const SHA = "sha-1";
const AT = "2026-11-27T10:00:00.000Z";

const suite = {
    app: "ci",
    name: "ci",
    conclusion: "failure" as const,
    headSha: SHA,
    at: AT,
};
const status = {
    context: "Vercel – app",
    state: "pending",
    description: "Building",
    headSha: SHA,
    at: AT,
};

const clientWith = (listCommitStatuses: () => Promise<unknown[]>) =>
    ({
        listCheckSuites: vi.fn().mockResolvedValue([suite]),
        listCommitStatuses: vi.fn(listCommitStatuses),
    }) as unknown as GithubClient;

describe("listHeadChecks", () => {
    it("joins the suites with the commit statuses read as status checks", async () => {
        const checks = await listHeadChecks(
            clientWith(() => Promise.resolve([status])),
            REPO,
            SHA
        );

        expect(checks).toHaveLength(2);
        expect(checks[0]).toEqual(suite);
        expect(checks[1]).toMatchObject({
            app: "Vercel – app",
            conclusion: "in_progress",
            source: "status",
            description: "Building",
        });
    });

    it("keeps the suites when the installation cannot read commit statuses", async () => {
        const checks = await listHeadChecks(
            clientWith(() => Promise.reject(new GithubApiError("not_found"))),
            REPO,
            SHA
        );

        expect(checks).toEqual([suite]);
    });

    it.each(["rate_limited", "unavailable", "credentials_rejected"] as const)(
        "does not decide on the suites alone when the status read fails with %s",
        async (kind) => {
            await expect(
                listHeadChecks(
                    clientWith(() => Promise.reject(new GithubApiError(kind))),
                    REPO,
                    SHA
                )
            ).rejects.toMatchObject({ kind });
        }
    );

    it("lets an error that is not from GitHub through", async () => {
        await expect(
            listHeadChecks(
                clientWith(() => Promise.reject(new Error("socket hang up"))),
                REPO,
                SHA
            )
        ).rejects.toThrow("socket hang up");
    });
});
