import {
    checkLinkOf,
    commitStatusCheck,
    isFailureConclusion,
    type PullRequestCheck,
} from "@repo/kanban-contract";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type {
    GithubCheckRun,
    GithubCheckSuite,
    GithubClient,
    GithubRepositoryRef,
} from "@/(shared)/lib/github/github-client";
import {
    GithubApiError,
    githubErrorCode,
} from "@/(shared)/lib/github/github-errors";

/** The run that failed, or the first one by id when none failed; one link per suite. */
export function suiteRunLink(
    runs: GithubCheckRun[],
    suiteId: number
): string | null {
    const own = runs
        .filter((candidate) => candidate.suiteId === suiteId)
        .sort((first, second) => first.id - second.id);
    const run =
        own.find(
            (item) =>
                item.conclusion !== null && isFailureConclusion(item.conclusion)
        ) ?? own[0];
    return run === undefined ? null : checkLinkOf(run.url);
}

const sameSuite = (suite: GithubCheckSuite, check: PullRequestCheck) =>
    check.app === suite.app &&
    check.name === suite.name &&
    check.conclusion === suite.conclusion &&
    check.headSha === suite.headSha;

/** Empty when the links could not be read; a missing entry is a link not resolved yet. */
async function suiteLinks(
    client: GithubClient,
    head: { repo: GithubRepositoryRef; sha: string },
    suites: GithubCheckSuite[],
    stored: PullRequestCheck[]
): Promise<(string | null | undefined)[]> {
    if (suites.length === 0) {
        return [];
    }
    const storedSuites = stored.filter((check) => check.source !== "status");
    const unchanged =
        storedSuites.length === suites.length &&
        suites.every(
            (suite, index) =>
                sameSuite(suite, storedSuites[index]) &&
                storedSuites[index].url !== undefined
        );
    if (unchanged) {
        return storedSuites.map((check) => check.url);
    }
    try {
        const runs = await client.listCheckRuns(head.repo, head.sha);
        return suites.map((suite) => suiteRunLink(runs, suite.id));
    } catch (error) {
        if (!(error instanceof GithubApiError)) {
            throw error;
        }
        logEvent("github", "pull-request-check-runs-read-failed", {
            code: githubErrorCode(error).code,
        });
        return [];
    }
}

const suiteCheck = (
    suite: GithubCheckSuite,
    url: string | null | undefined
): PullRequestCheck => ({
    app: suite.app,
    name: suite.name,
    conclusion: suite.conclusion,
    headSha: suite.headSha,
    at: suite.at,
    ...(url === undefined ? {} : { url }),
});

/**
 * Check suites and commit statuses of a head, as the board shows them. A refusal on the statuses
 * (an installation without the commit statuses permission) leaves the suites alone. `stored` are the
 * checks already on the card: suite links are read from GitHub only when the suites changed.
 */
export async function listHeadChecks(
    client: GithubClient,
    repo: GithubRepositoryRef,
    sha: string,
    stored: PullRequestCheck[] = []
): Promise<PullRequestCheck[]> {
    const suites = await client.listCheckSuites(repo, sha);
    const links = await suiteLinks(client, { repo, sha }, suites, stored);
    const statuses = await client
        .listCommitStatuses(repo, sha)
        .catch((error: unknown) => {
            if (error instanceof GithubApiError && error.kind === "not_found") {
                return [];
            }
            throw error;
        });
    return [
        ...suites.map((suite, index) => suiteCheck(suite, links[index])),
        ...statuses.map(commitStatusCheck),
    ];
}
