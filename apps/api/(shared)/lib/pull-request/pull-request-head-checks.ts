import {
    commitStatusCheck,
    type PullRequestCheck,
} from "@repo/kanban-contract";
import type {
    GithubClient,
    GithubRepositoryRef,
} from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";

/**
 * Check suites and commit statuses of a head, as the board shows them. A refusal on the statuses
 * (an installation without the commit statuses permission) leaves the suites alone.
 */
export async function listHeadChecks(
    client: GithubClient,
    repo: GithubRepositoryRef,
    sha: string
): Promise<PullRequestCheck[]> {
    const suites = await client.listCheckSuites(repo, sha);
    const statuses = await client
        .listCommitStatuses(repo, sha)
        .catch((error: unknown) => {
            if (error instanceof GithubApiError && error.kind === "not_found") {
                return [];
            }
            throw error;
        });
    return [...suites, ...statuses.map(commitStatusCheck)];
}
