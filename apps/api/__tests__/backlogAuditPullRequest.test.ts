import { PULL_REQUEST_SYNC_INTERVAL_MS } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BacklogAuditRecord } from "@/(shared)/mappers/backlog-audit.mapper";

const { clientMock, updateMock, createMock, findOpenMock, getMock } =
    vi.hoisted(() => ({
        clientMock: { current: null as object | null },
        updateMock: vi.fn(),
        createMock: vi.fn(),
        findOpenMock: vi.fn(),
        getMock: vi.fn(),
    }));

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => clientMock.current,
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", async () => {
    const { GithubApiError: ApiError } = await import(
        "@/(shared)/lib/github/github-errors"
    );
    return {
        fitPullRequestBody: (body: string, footer: string) => body + footer,
        boardUrlOf: () => null,
        openOrAdopt: async (
            client: {
                createPullRequest: (...args: unknown[]) => Promise<unknown>;
                findOpenPullRequest: (...args: unknown[]) => Promise<unknown>;
            },
            repo: unknown,
            input: unknown
        ) => {
            try {
                return {
                    pullRequest: await client.createPullRequest(repo, input),
                    openedByBoard: true,
                };
            } catch (error) {
                if (
                    !(error instanceof ApiError) ||
                    error.kind !== "unprocessable"
                ) {
                    throw error;
                }
                const existing = await client.findOpenPullRequest(
                    repo,
                    (input as { head: string }).head
                );
                if (existing === null) {
                    throw error;
                }
                return { pullRequest: existing, openedByBoard: false };
            }
        },
    };
});
vi.mock("@/(shared)/repositories/backlog-audit.repository", () => ({
    backlogAuditRepository: {
        updatePullRequest: (...args: unknown[]) => updateMock(...args),
    },
}));

const { openAuditPullRequest, refreshAuditPullRequest } = await import(
    "@/(shared)/lib/backlog-audit/backlog-audit-pull-request"
);
const { GithubApiError } = await import("@/(shared)/lib/github/github-errors");

const NOW = new Date("2026-12-07T12:00:00.000Z");
const PR_NUMBER = 57;
const {
    UNPROCESSABLE_ENTITY: UNPROCESSABLE,
    FORBIDDEN,
    BAD_GATEWAY,
} = HTTP_STATUS;
const ONE_SECOND_MS = 1000;
const FIVE_SECONDS_MS = 5000;
const REPOSITORY = { installationId: 1, owner: "o", name: "n" };
const board = {
    id: "b1",
    config: { baseBranch: "main" },
    repository: REPOSITORY,
} as never;
const GITHUB_PR = {
    number: PR_NUMBER,
    url: "https://github.com/o/n/pull/57",
    state: "open",
};

beforeEach(() => {
    for (const mock of [updateMock, createMock, findOpenMock, getMock]) {
        mock.mockReset();
    }
    clientMock.current = {
        createPullRequest: createMock,
        findOpenPullRequest: findOpenMock,
        getPullRequest: getMock,
    };
});

describe("openAuditPullRequest", () => {
    const open = () =>
        openAuditPullRequest(
            board,
            { branch: "specs/backlog-audit-x" },
            "## R",
            NOW
        );

    it("opens a ready pull request from the audit branch to the base", async () => {
        createMock.mockResolvedValue(GITHUB_PR);

        expect(await open()).toEqual({
            status: "pr_open",
            pullRequest: {
                number: PR_NUMBER,
                url: GITHUB_PR.url,
                state: "open",
                openedByBoard: true,
            },
            pullRequestError: null,
        });
        expect(createMock).toHaveBeenCalledWith(
            REPOSITORY,
            expect.objectContaining({
                head: "specs/backlog-audit-x",
                base: "main",
                draft: false,
                title: "docs(specs): audit the backlog (2026-12-07)",
            })
        );
    });

    it("adopts the pull request that already exists for the branch", async () => {
        createMock.mockRejectedValue(
            new GithubApiError("unprocessable", UNPROCESSABLE)
        );
        findOpenMock.mockResolvedValue(GITHUB_PR);

        expect(await open()).toMatchObject({
            status: "pr_open",
            pullRequest: { number: PR_NUMBER, openedByBoard: false },
        });
    });

    it("ends without a pull request when GitHub finds nothing to compare", async () => {
        createMock.mockRejectedValue(
            new GithubApiError("unprocessable", UNPROCESSABLE)
        );
        findOpenMock.mockResolvedValue(null);

        expect(await open()).toEqual({
            status: "finished",
            pullRequest: null,
            pullRequestError: null,
        });
    });

    it("fails with the GitHub error code on any other error", async () => {
        createMock.mockRejectedValue(
            new GithubApiError("rate_limited", FORBIDDEN)
        );

        expect(await open()).toEqual({
            status: "failed",
            pullRequest: null,
            pullRequestError: "GITHUB_RATE_LIMITED",
        });
    });

    it("fails when the GitHub App is not configured", async () => {
        clientMock.current = null;

        expect(await open()).toMatchObject({
            status: "failed",
            pullRequestError: "GITHUB_APP_NOT_CONFIGURED",
        });
    });
});

describe("refreshAuditPullRequest", () => {
    const audit = (
        overrides: Partial<BacklogAuditRecord> = {}
    ): BacklogAuditRecord =>
        ({
            id: "a1",
            boardId: "b1",
            status: "pr_open",
            pullRequest: {
                number: PR_NUMBER,
                url: GITHUB_PR.url,
                state: "open",
                openedByBoard: true,
            },
            pullRequestCheckedAt: new Date(
                NOW.getTime() - PULL_REQUEST_SYNC_INTERVAL_MS - ONE_SECOND_MS
            ).toISOString(),
            ...overrides,
        }) as BacklogAuditRecord;

    it("frees the audit once the pull request was merged", async () => {
        getMock.mockResolvedValue({ ...GITHUB_PR, state: "merged" });

        const refreshed = await refreshAuditPullRequest(board, audit(), NOW);

        expect(refreshed).toMatchObject({
            status: "finished",
            pullRequest: { state: "merged" },
        });
        expect(updateMock).toHaveBeenCalledWith(
            "a1",
            expect.objectContaining({ status: "finished", checkedAt: NOW })
        );
    });

    it("keeps waiting while the pull request is still open", async () => {
        getMock.mockResolvedValue(GITHUB_PR);

        expect(
            await refreshAuditPullRequest(board, audit(), NOW)
        ).toMatchObject({
            status: "pr_open",
        });
    });

    it("does not call GitHub twice within a minute", async () => {
        const recent = audit({
            pullRequestCheckedAt: new Date(
                NOW.getTime() - FIVE_SECONDS_MS
            ).toISOString(),
        });

        expect(await refreshAuditPullRequest(board, recent, NOW)).toBe(recent);
        expect(getMock).not.toHaveBeenCalled();
    });

    it("leaves an audit that is not waiting on a pull request alone", async () => {
        const running = audit({ status: "running", pullRequest: null });

        expect(await refreshAuditPullRequest(board, running, NOW)).toBe(
            running
        );
        expect(getMock).not.toHaveBeenCalled();
    });

    it("keeps the audit as it was when GitHub fails", async () => {
        getMock.mockRejectedValue(
            new GithubApiError("unavailable", BAD_GATEWAY)
        );
        const waiting = audit();

        expect(await refreshAuditPullRequest(board, waiting, NOW)).toBe(
            waiting
        );
        expect(updateMock).not.toHaveBeenCalled();
    });
});
