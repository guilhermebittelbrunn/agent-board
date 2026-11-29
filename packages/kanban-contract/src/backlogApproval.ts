import type { BoardConfig } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { SpecFrontmatterError } from "./specFrontmatter";

export const CARD_BLOCKER_REASONS = [
    "frontmatter_invalid",
    "status_blocked",
    "dependency_pending",
    "dependency_missing",
] as const;
export type CardBlockerReason = (typeof CARD_BLOCKER_REASONS)[number];

export type CardBlocker =
    | { reason: "frontmatter_invalid"; error: SpecFrontmatterError }
    | { reason: "status_blocked"; status: string }
    /** `status: null` when the dependency's own frontmatter does not open. */
    | { reason: "dependency_pending"; slug: string; status: string | null }
    | { reason: "dependency_missing"; slug: string };

type BacklogStatuses = Pick<
    BoardConfig["backlog"],
    "readyStatus" | "approvableStatus" | "doneStatus"
>;

/**
 * `statusOf`: `undefined` when the index does not list the slug, `null` when it lists a file
 * whose frontmatter does not open.
 */
export function backlogBlockers(input: {
    slug: string;
    frontmatter:
        | { ok: true; status: string; dependsOn: readonly string[] }
        | { ok: false; error: SpecFrontmatterError };
    backlog: BacklogStatuses;
    statusOf: (slug: string) => string | null | undefined;
}): CardBlocker[] {
    const { frontmatter, backlog } = input;
    if (!frontmatter.ok) {
        return [{ reason: "frontmatter_invalid", error: frontmatter.error }];
    }
    if (frontmatter.status === backlog.doneStatus) {
        return [];
    }
    if (
        frontmatter.status !== backlog.approvableStatus &&
        frontmatter.status !== backlog.readyStatus
    ) {
        return [{ reason: "status_blocked", status: frontmatter.status }];
    }

    const blockers: CardBlocker[] = [];
    for (const dependency of new Set(frontmatter.dependsOn)) {
        if (dependency === input.slug) {
            continue;
        }
        const status = input.statusOf(dependency);
        if (status === undefined) {
            blockers.push({ reason: "dependency_missing", slug: dependency });
        } else if (status !== backlog.doneStatus) {
            blockers.push({
                reason: "dependency_pending",
                slug: dependency,
                status,
            });
        }
    }
    return blockers;
}

export type BacklogApprovalRefusal =
    | "not_in_tasks"
    | "orphan"
    | "already_approved"
    | CardBlockerReason
    | "status_not_approvable";

export type BacklogApprovalInput = {
    lane: CardLane;
    orphan: boolean;
    specApproval: object | null;
    blockers: readonly CardBlocker[];
    spec: { status: string };
};

/** `null` when the card may be approved from the panel; the reason otherwise, in this order. */
export function backlogApprovalRefusal(
    card: BacklogApprovalInput,
    backlog: Pick<BoardConfig["backlog"], "approvableStatus">
): BacklogApprovalRefusal | null {
    if (card.lane !== "tasks") {
        return "not_in_tasks";
    }
    if (card.orphan) {
        return "orphan";
    }
    if (card.specApproval !== null) {
        return "already_approved";
    }
    const [first] = card.blockers;
    if (first) {
        return first.reason;
    }
    if (card.spec.status !== backlog.approvableStatus) {
        return "status_not_approvable";
    }
    return null;
}

export const isDeliveredSpec = (
    status: string,
    backlog: Pick<BoardConfig["backlog"], "doneStatus">
): boolean => status === backlog.doneStatus;

const FEATURES_DIR_TRAILING_SLASHES = /\/+$/;
const MARKDOWN_EXTENSION = /\.md$/i;
const ARCHIVED_SPEC_FILE = "/spec.md";

/** The slug a spec gets from its path when its frontmatter does not give one. */
export function specSlugFromPath(path: string, featuresDir: string): string {
    const prefix = `${featuresDir.replace(FEATURES_DIR_TRAILING_SLASHES, "")}/`;
    if (path.startsWith(prefix) && path.endsWith(ARCHIVED_SPEC_FILE)) {
        const folder = path.slice(prefix.length, -ARCHIVED_SPEC_FILE.length);
        if (folder.length > 0 && !folder.includes("/")) {
            return folder;
        }
    }
    const name = path.slice(path.lastIndexOf("/") + 1);
    return name.replace(MARKDOWN_EXTENSION, "");
}
