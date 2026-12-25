import {
    type PullRequestCheck,
    type PullRequestSnapshot,
    resolveMergeability,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type {
    GithubClient,
    GithubPullRequest,
    GithubRepositoryRef,
} from "@/(shared)/lib/github/github-client";
import {
    GithubApiError,
    githubErrorCode,
} from "@/(shared)/lib/github/github-errors";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { listHeadChecks } from "./pull-request-head-checks";

export type PullRequestSyncResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: string; status: number };

export const repositoryOf = (
    board: Pick<BoardDTO, "repository">
): GithubRepositoryRef => ({
    installationId: board.repository.installationId,
    owner: board.repository.owner,
    name: board.repository.name,
});

export async function readSnapshot(
    client: GithubClient,
    repo: GithubRepositoryRef,
    remote: GithubPullRequest,
    stored: PullRequestCheck[]
): Promise<PullRequestSnapshot> {
    const open = remote.state === "open";
    const behindBy =
        open && remote.mergeable !== false
            ? await client.compareBehindBy(repo, remote.baseRef, remote.headSha)
            : null;
    const checks = open
        ? await listHeadChecks(client, repo, remote.headSha, stored)
        : null;
    return {
        state: remote.state,
        draft: remote.draft,
        title: remote.title,
        headSha: remote.headSha,
        commits: remote.commits,
        nodeId: remote.nodeId,
        mergeability: resolveMergeability({
            mergeable: remote.mergeable,
            mergeableState: remote.mergeableState,
            behindBy,
        }),
        behindBy,
        closedAt: remote.closedAt,
        closedByLogin: remote.closedByLogin,
        mergeCommitSha: remote.mergeCommitSha,
        checks,
    };
}

export function syncFailure(
    input: { board: Pick<BoardDTO, "id">; card: CardRecord; force: boolean },
    error: unknown
): PullRequestSyncResult {
    if (!(error instanceof GithubApiError)) {
        throw error;
    }
    logEvent("github", "pull-request-sync-failed", {
        boardId: input.board.id,
        cardId: input.card.id,
        kind: error.kind,
    });
    if (!input.force) {
        return { ok: true, card: input.card };
    }
    const { code, status } = githubErrorCode(error);
    return { ok: false, code, status };
}
