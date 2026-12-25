import { createHash } from "node:crypto";
import { isSensitiveChange } from "@repo/kanban-contract";
import type { CardBranchChangesDTO } from "@repo/sdk/src/types";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { CardBranchChangesRecord } from "@/(shared)/mappers/card-branch-changes.mapper";

const encodeSegments = (value: string) =>
    value.split("/").map(encodeURIComponent).join("/");

type Repository = { owner: string; name: string };

/** The pull request files tab while there is one, the comparison otherwise. */
function pageUrl(
    repository: Repository,
    card: Pick<CardRecord, "branch" | "pullRequest">,
    base: string
): string {
    if (card.pullRequest) {
        return `${card.pullRequest.url}/files`;
    }
    const origin = `https://github.com/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`;
    return `${origin}/compare/${encodeSegments(base)}...${encodeSegments(card.branch ?? "")}`;
}

export function presentBranchChanges(
    record: CardBranchChangesRecord,
    repository: Repository,
    card: Pick<CardRecord, "branch" | "pullRequest">
): CardBranchChangesDTO {
    const url = pageUrl(repository, card, record.base);
    return {
        status: "ready",
        base: record.base,
        headSha: record.headSha,
        additions: record.additions,
        deletions: record.deletions,
        changedFiles: record.changedFiles,
        totalsExact: record.totalsExact,
        truncated: record.truncated,
        url,
        files: record.files.map((file) => ({
            ...file,
            url: `${url}#diff-${createHash("sha256").update(file.path).digest("hex")}`,
            sensitive: isSensitiveChange(file),
        })),
    };
}
