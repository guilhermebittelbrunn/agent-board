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
    id: 99,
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

const RUN_URL = "https://github.com/acme/app/actions/runs/1/job/7";
const runs = [
    {
        id: 8,
        suiteId: 99,
        conclusion: "success",
        url: "https://github.com/acme/app/actions/runs/1/job/8",
    },
    { id: 7, suiteId: 99, conclusion: "failure", url: RUN_URL },
    {
        id: 9,
        suiteId: 5,
        conclusion: "failure",
        url: "https://github.com/other",
    },
];
const suiteCheck = {
    app: "ci",
    name: "ci",
    conclusion: "failure",
    headSha: SHA,
    at: AT,
};

const clientWith = (
    listCommitStatuses: () => Promise<unknown[]>,
    listCheckRuns: () => Promise<unknown[]> = () => Promise.resolve(runs)
) =>
    ({
        listCheckSuites: vi.fn().mockResolvedValue([suite]),
        listCommitStatuses: vi.fn(listCommitStatuses),
        listCheckRuns: vi.fn(listCheckRuns),
    }) as unknown as GithubClient;

describe("listHeadChecks links", () => {
    const none = () => Promise.resolve([]);

    it("points a suite with a failure at the run that failed", async () => {
        const [check] = await listHeadChecks(clientWith(none), REPO, SHA);

        expect(check.url).toBe(RUN_URL);
        expect(check).not.toHaveProperty("id");
    });

    it("points a suite without a failure at its first run by id", async () => {
        const client = clientWith(none, () =>
            Promise.resolve(
                runs.map((run) => ({ ...run, conclusion: "success" }))
            )
        );

        const [check] = await listHeadChecks(client, REPO, SHA);

        expect(check.url).toBe(
            "https://github.com/acme/app/actions/runs/1/job/7"
        );
    });

    it("leaves a suite with no run without a link", async () => {
        const client = clientWith(none, none);

        const [check] = await listHeadChecks(client, REPO, SHA);

        expect(check.url).toBeNull();
    });

    it("drops a run link that is not https", async () => {
        const client = clientWith(none, () =>
            Promise.resolve([
                {
                    id: 1,
                    suiteId: 99,
                    conclusion: "failure",
                    url: "http://github.com/x",
                },
            ])
        );

        const [check] = await listHeadChecks(client, REPO, SHA);

        expect(check.url).toBeNull();
    });

    it("does not read check runs again when the suites match the stored ones with a link", async () => {
        const client = clientWith(none);

        const checks = await listHeadChecks(client, REPO, SHA, [
            { ...suiteCheck, url: null },
        ]);

        expect(client.listCheckRuns).not.toHaveBeenCalled();
        expect(checks[0].url).toBeNull();
    });

    it("reads check runs once when a suite changed, or the stored link is unresolved", async () => {
        const client = clientWith(none);

        await listHeadChecks(client, REPO, SHA, [
            { ...suiteCheck, conclusion: "success", url: RUN_URL },
        ]);
        await listHeadChecks(client, REPO, SHA, [suiteCheck]);

        expect(client.listCheckRuns).toHaveBeenCalledTimes(2);
    });

    it("keeps the suites without a link when GitHub refuses the check runs", async () => {
        const client = clientWith(none, () =>
            Promise.reject(new GithubApiError("rate_limited"))
        );

        const checks = await listHeadChecks(client, REPO, SHA);

        expect(checks).toEqual([suiteCheck]);
    });
});

describe("listHeadChecks", () => {
    it("joins the suites with the commit statuses read as status checks", async () => {
        const checks = await listHeadChecks(
            clientWith(() => Promise.resolve([status])),
            REPO,
            SHA
        );

        expect(checks).toHaveLength(2);
        expect(checks[0]).toEqual({ ...suiteCheck, url: RUN_URL });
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

        expect(checks).toEqual([{ ...suiteCheck, url: RUN_URL }]);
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
