import type { CardBlocker } from "./backlogApproval";
import type { BoardConfig } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import { keepsRevertedInDone, type RevertibleCard } from "./deliveryRevert";
import type { PullRequestState } from "./pullRequest";

export const BACKLOG_AUDIT_STATUSES = [
    "queued",
    "running",
    "pr_open",
    "finished",
    "failed",
] as const;
export type BacklogAuditStatus = (typeof BACKLOG_AUDIT_STATUSES)[number];

/** Counts for the one-per-board lock: waiting, running, or with its pull request still open. */
export const isBacklogAuditLive = (status: BacklogAuditStatus): boolean =>
    status === "queued" || status === "running" || status === "pr_open";

/** The board refuses an audit when the repository's spec command does not carry this line. */
export const BACKLOG_AUDIT_MARKER = "<!-- board-mode:backlog-audit -->";

export const BACKLOG_SUSPECTS_MAX = 50;
export const BACKLOG_SUSPECT_BLOCKING_MAX = 10;

const AUDIT_BRANCH_ID_LENGTH = 8;
const AUDIT_BRANCH_UNSAFE = /[^A-Za-z0-9]/g;
const SLASH_PREFIX = /^\//;
const COMMAND_EXTENSION = /\.md$/;

export type BacklogSuspect = {
    slug: string;
    title: string;
    status: string;
    pullRequestNumber: number | null;
    blocking: { slug: string; title: string }[];
    blockingTotal: number;
};

type SuspectCard = {
    slug: string;
    title: string;
    lane: CardLane;
    orphan: boolean;
    blockers: readonly CardBlocker[];
    pullRequest: { number: number; state: PullRequestState } | null;
    deliveryRevert?: RevertibleCard["deliveryRevert"];
};

/**
 * Specs the repository still lists as not delivered although their card reached Done through a
 * merged pull request: the board knows they shipped, the backlog does not.
 */
export function backlogSuspects(input: {
    cards: readonly SuspectCard[];
    specs: readonly { id: string; status: string }[];
    backlog: Pick<BoardConfig["backlog"], "doneStatus">;
}): { suspects: BacklogSuspect[]; total: number } {
    const live = input.cards.filter((card) => !card.orphan);
    const cardBySlug = new Map(live.map((card) => [card.slug, card]));
    const all: BacklogSuspect[] = [];
    for (const spec of input.specs) {
        const card = cardBySlug.get(spec.id);
        if (
            !card ||
            card.lane !== "done" ||
            card.pullRequest?.state !== "merged" ||
            keepsRevertedInDone(card) ||
            spec.status === input.backlog.doneStatus
        ) {
            continue;
        }
        const blocked = live.filter((other) =>
            other.blockers.some(
                (blocker) =>
                    blocker.reason === "dependency_pending" &&
                    blocker.slug === card.slug
            )
        );
        all.push({
            slug: card.slug,
            title: card.title,
            status: spec.status,
            pullRequestNumber: card.pullRequest.number,
            blocking: blocked
                .slice(0, BACKLOG_SUSPECT_BLOCKING_MAX)
                .map((other) => ({ slug: other.slug, title: other.title })),
            blockingTotal: blocked.length,
        });
    }
    return { suspects: all.slice(0, BACKLOG_SUSPECTS_MAX), total: all.length };
}

/** `specs/backlog-audit-2026-12-07-AbCdEfGh`: the date for people, the id so two audits a day never share a branch. */
export function backlogAuditBranch(auditId: string, now: Date): string {
    const day = now.toISOString().slice(0, 10);
    const suffix = auditId
        .replace(AUDIT_BRANCH_UNSAFE, "")
        .slice(0, AUDIT_BRANCH_ID_LENGTH);
    return `specs/backlog-audit-${day}-${suffix}`;
}

/** `/spec` → `.claude/commands/spec.md`. */
export const backlogAuditCommandPath = (command: string): string =>
    `.claude/commands/${command.replace(SLASH_PREFIX, "").replace(COMMAND_EXTENSION, "")}.md`;

export const hasBacklogAuditSection = (markdown: string): boolean =>
    markdown.includes(BACKLOG_AUDIT_MARKER);
