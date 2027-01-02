import {
    type BranchChangedFile,
    type BranchFileStatus,
    MAX_BRANCH_CHANGED_FILES,
} from "@repo/kanban-contract";
import type { BoardDTO, CardBranchChangesDTO } from "@repo/sdk/src/types";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { CardBranchChangesRecord } from "@/(shared)/mappers/card-branch-changes.mapper";
import {
    type CardBranchChangesInput,
    cardBranchChangesRepository,
} from "@/(shared)/repositories/card-branch-changes.repository";
import type { GithubChangedFile, GithubClient } from "../github/github-client";
import { presentBranchChanges } from "./branch-changes-present";

export function branchFileStatusOf(status: string): BranchFileStatus {
    switch (status) {
        case "added":
        case "copied":
            return "added";
        case "removed":
            return "removed";
        case "renamed":
            return "renamed";
        default:
            return "modified";
    }
}

const toChangedFile = (file: GithubChangedFile): BranchChangedFile => {
    const status = branchFileStatusOf(file.status);
    return {
        path: file.filename,
        previousPath: status === "renamed" ? file.previousFilename : null,
        status,
        additions: file.additions,
        deletions: file.deletions,
    };
};

const sum = (files: BranchChangedFile[], key: "additions" | "deletions") =>
    files.reduce((total, file) => total + file[key], 0);

type ReadInput = {
    board: Pick<BoardDTO, "id" | "repository" | "config">;
    card: Pick<CardRecord, "id" | "branch" | "pullRequest" | "cycleWork">;
    client: GithubClient;
};

const missing = (
    base: string,
    branch: string | null
): CardBranchChangesDTO => ({
    status: "missing",
    base,
    branch,
});

type PullRequestHead = NonNullable<CardRecord["pullRequest"]>;

type Reading = {
    input: ReadInput;
    base: string;
    persist: (
        record: Omit<CardBranchChangesInput, "boardId" | "cardId">
    ) => Promise<CardBranchChangesDTO>;
};

async function readMergedPullRequest(
    { input: { board, client }, base, persist }: Reading,
    pullRequest: PullRequestHead
): Promise<CardBranchChangesDTO> {
    const [listed, stats] = await Promise.all([
        client.listPullRequestFiles(board.repository, pullRequest.number),
        client.getPullRequestDiffStats(board.repository, pullRequest.number),
    ]);
    const files = listed.slice(0, MAX_BRANCH_CHANGED_FILES).map(toChangedFile);
    const headSha = pullRequest.headSha as string;
    return persist({
        base,
        head: headSha,
        headSha,
        etag: null,
        source: "pull_request",
        additions: stats.additions,
        deletions: stats.deletions,
        changedFiles: stats.changedFiles,
        totalsExact: true,
        truncated: stats.changedFiles > files.length,
        files,
    });
}

async function readByCompare(
    { input: { board, card, client }, base, persist }: Reading,
    pullRequest: PullRequestHead | null,
    cached: CardBranchChangesRecord | null
): Promise<CardBranchChangesDTO> {
    const head = pullRequest
        ? (pullRequest.headSha as string)
        : (card.branch as string);
    const etag =
        !pullRequest && cached?.head === head && cached.base === base
            ? cached.etag
            : null;
    const result = await client.compareChanges(
        board.repository,
        base,
        head,
        etag
    );
    if (result.kind === "not_modified" && cached) {
        return presentBranchChanges(cached, board.repository, card);
    }
    if (result.kind !== "ok") {
        return missing(base, card.branch);
    }

    const files = result.files.map(toChangedFile);
    const cut = result.files.length >= MAX_BRANCH_CHANGED_FILES;
    const stats =
        cut && pullRequest
            ? await client.getPullRequestDiffStats(
                  board.repository,
                  pullRequest.number
              )
            : null;
    return persist({
        base,
        head,
        headSha: pullRequest ? head : result.headSha,
        etag: pullRequest ? null : result.etag,
        source: "compare",
        additions: stats?.additions ?? sum(files, "additions"),
        deletions: stats?.deletions ?? sum(files, "deletions"),
        changedFiles: stats?.changedFiles ?? files.length,
        totalsExact: !cut || stats !== null,
        truncated: cut,
        files,
    });
}

/**
 * Reads what the card branch changed against the base. With a pull request the stored entry
 * is keyed by its head sha, so reopening on the same head asks GitHub nothing; without one the
 * head is only known by branch name and the read is a conditional request on the stored ETag.
 */
export async function readCardBranchChanges(
    input: ReadInput
): Promise<CardBranchChangesDTO> {
    const { board, card } = input;
    const pullRequest = card.pullRequest?.headSha ? card.pullRequest : null;
    const base =
        card.pullRequest?.baseRef ??
        card.cycleWork?.branch ??
        board.config.baseBranch;
    if (!(pullRequest || card.branch)) {
        return missing(base, card.branch);
    }

    const stored = await cardBranchChangesRepository.findByCardId(card.id);
    const cached = stored?.boardId === board.id ? stored : null;
    if (
        pullRequest &&
        cached?.headSha === pullRequest.headSha &&
        cached.base === base
    ) {
        return presentBranchChanges(cached, board.repository, card);
    }

    const reading: Reading = {
        input,
        base,
        persist: async (record) => {
            const entry = { ...record, boardId: board.id, cardId: card.id };
            await cardBranchChangesRepository.save(card.id, entry);
            const now = new Date().toISOString();
            return presentBranchChanges(
                {
                    ...entry,
                    id: card.id,
                    createdAt: now,
                    updatedAt: now,
                    deletedAt: null,
                },
                board.repository,
                card
            );
        },
    };
    return pullRequest?.state === "merged"
        ? readMergedPullRequest(reading, pullRequest)
        : readByCompare(reading, pullRequest, cached);
}
