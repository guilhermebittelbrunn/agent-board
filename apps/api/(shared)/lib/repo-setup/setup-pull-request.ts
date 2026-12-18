import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import type { GithubClient } from "../github/github-client";

const PR_POLL_INTERVAL_MS = 15_000;

/** Reads the pull request at most every 15 s and records a merge or a close that happened on GitHub. */
export async function refreshRepoSetupPullRequest(
    client: GithubClient,
    setup: RepoSetupRecord,
    now: Date
): Promise<RepoSetupRecord> {
    const watching =
        setup.status === "ready" || setup.status === "check_failed";
    if (!(watching && setup.pullRequest)) {
        return setup;
    }
    const checkedAt = setup.prCheckedAt ? Date.parse(setup.prCheckedAt) : 0;
    if (now.getTime() - checkedAt < PR_POLL_INTERVAL_MS) {
        return setup;
    }
    const { installationId, owner, name } = setup.repository;
    const pullRequest = await client.getPullRequest(
        { installationId, owner, name },
        setup.pullRequest.number
    );
    const status =
        pullRequest.state === "open" ? setup.status : pullRequest.state;
    await repoSetupRepository.save(setup.id, { status, prCheckedAt: now }, now);
    return (await repoSetupRepository.findById(setup.id)) ?? setup;
}
