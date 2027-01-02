import {
    type BacklogPlacement,
    type BoardConfig,
    backlogBlockers,
    backlogPlacement,
    type CardBlocker,
    isCardReady,
    isOnACycleBranch,
    isSpecDelivered,
    isValidSlug,
    keepsRevertedInDone,
    resolveBranchName,
} from "@repo/kanban-contract";
import type { CardSyncSkipDTO } from "@repo/sdk/src/types";
import { type CardRecord, cardIdFor } from "@/(shared)/mappers/card.mapper";
import type { CardSyncWrite } from "@/(shared)/repositories/card.repository";
import type { BacklogSpec } from "./backlog-read";
import { nextTasksOrder } from "./card-order";

// `cards/sync` and `cards/order` are routes next to `cards/[slug]`, so a card with one of
// these slugs could never be opened.
export const RESERVED_CARD_SLUGS: ReadonlySet<string> = new Set([
    "sync",
    "order",
]);

/** `null` when the slug or the branch pattern cannot give a safe branch for this card. */
export function branchFor(config: BoardConfig, slug: string): string | null {
    try {
        return resolveBranchName(config, slug);
    } catch {
        return null;
    }
}

export type BacklogSyncSummary = {
    created: number;
    updated: number;
    orphaned: number;
    unchanged: number;
};

export type BacklogSyncPlan = {
    writes: CardSyncWrite[];
    summary: BacklogSyncSummary;
    skipped: CardSyncSkipDTO[];
    /** Specs accepted from the backlog, ready or not. */
    specCount: number;
};

type SyncedFields = Pick<
    CardRecord,
    | "title"
    | "spec"
    | "ready"
    | "orphan"
    | "branch"
    | "blockers"
    | "specReadVersion"
>;

type SyncedUpdate = { fields: SyncedFields; clearApproval: boolean };

const sameFields = (card: CardRecord, update: SyncedUpdate): boolean => {
    const { fields } = update;
    return (
        !update.clearApproval &&
        JSON.stringify(card.blockers) === JSON.stringify(fields.blockers) &&
        JSON.stringify(card.spec.dependsOn) ===
            JSON.stringify(fields.spec.dependsOn) &&
        JSON.stringify(card.spec.contendsOn) ===
            JSON.stringify(fields.spec.contendsOn) &&
        sameScalarFields(card, fields)
    );
};

const sameScalarFields = (card: CardRecord, fields: SyncedFields): boolean =>
    card.title === fields.title &&
    card.spec.path === fields.spec.path &&
    card.spec.sha === fields.spec.sha &&
    card.spec.status === fields.spec.status &&
    card.spec.ref === fields.spec.ref &&
    card.ready === fields.ready &&
    card.orphan === fields.orphan &&
    card.branch === fields.branch &&
    (card.specReadVersion ?? null) === fields.specReadVersion;

type SyncInput = {
    boardId: string;
    existing: CardRecord[];
    specs: BacklogSpec[];
    config: BoardConfig;
    now: Date;
};

/** The specs the plan accepts: valid slugs, the first file of each slug. */
function acceptSpecs(specs: BacklogSpec[]): {
    accepted: BacklogSpec[];
    skipped: CardSyncSkipDTO[];
} {
    const seen = new Set<string>();
    const accepted: BacklogSpec[] = [];
    const skipped: CardSyncSkipDTO[] = [];
    for (const spec of specs) {
        if (!isValidSlug(spec.id) || RESERVED_CARD_SLUGS.has(spec.id)) {
            skipped.push({ path: spec.path, reason: "slug_invalid" });
        } else if (seen.has(spec.id)) {
            skipped.push({ path: spec.path, reason: "slug_duplicated" });
        } else {
            seen.add(spec.id);
            accepted.push(spec);
        }
    }
    return { accepted, skipped };
}

/** A spec whose frontmatter does not open keeps the slug of the card already on its file. */
function withCardSlugOfPath(
    spec: BacklogSpec,
    existing: CardRecord[]
): BacklogSpec {
    if (spec.frontmatterError === null) {
        return spec;
    }
    const card = existing.find(
        (candidate) =>
            candidate.origin !== "board" && candidate.spec.path === spec.path
    );
    return card ? { ...spec, id: card.slug } : spec;
}

/** `null` is a spec whose frontmatter does not open; an absent slug is not in the backlog. */
function backlogStatusOf(
    accepted: BacklogSpec[]
): (slug: string) => string | null | undefined {
    const statuses = new Map(
        accepted.map((spec) => [
            spec.id,
            spec.frontmatterError ? null : spec.status,
        ])
    );
    return (slug) => statuses.get(slug);
}

const hasFrontmatterBlocker = (blockers: CardBlocker[]): boolean =>
    blockers[0]?.reason === "frontmatter_invalid";

/**
 * The card that was created while the file of `spec` did not open, when the fixed file
 * brought a new `id`. Only a card still in Tasks with no run is replaced; any other keeps
 * existing and the sync marks it orphan.
 */
function brokenCardFixedBy(
    spec: BacklogSpec,
    existing: CardRecord[]
): CardRecord | undefined {
    if (spec.frontmatterError !== null) {
        return;
    }
    return existing.find(
        (card) =>
            card.slug !== spec.id &&
            card.spec.path === spec.path &&
            card.lane === "tasks" &&
            card.activeRunId === null &&
            hasFrontmatterBlocker(card.blockers)
    );
}

function writeOrphans({
    existing,
    keep,
    now,
    writes,
    summary,
}: {
    existing: CardRecord[];
    keep: ReadonlySet<string>;
    now: Date;
    writes: CardSyncWrite[];
    summary: BacklogSyncSummary;
}): void {
    for (const card of existing) {
        if (keep.has(card.slug)) {
            continue;
        }
        if (card.orphan || card.origin === "board") {
            summary.unchanged += 1;
            continue;
        }
        writes.push({
            kind: "update",
            id: card.id,
            patch: {
                orphan: true,
                ready: false,
                startOnRelease: null,
                syncedAt: now,
                updatedAt: now,
            },
        });
        summary.orphaned += 1;
    }
}

function syncedFields(
    spec: BacklogSpec,
    card: CardRecord | undefined,
    config: BoardConfig,
    statusOf: (slug: string) => string | null | undefined
): SyncedUpdate {
    const lane = card?.lane ?? "tasks";
    const blockers = backlogBlockers({
        slug: spec.id,
        frontmatter: spec.frontmatterError
            ? { ok: false, error: spec.frontmatterError }
            : { ok: true, status: spec.status, dependsOn: spec.dependsOn },
        backlog: config.backlog,
        statusOf,
    });
    const { approvableStatus, readyStatus } = config.backlog;
    const statusKeepsApproval =
        spec.frontmatterError !== null ||
        spec.status === approvableStatus ||
        spec.status === readyStatus;
    const hasApproval = card?.specApproval != null;
    const clearApproval =
        hasApproval && lane === "tasks" && !statusKeepsApproval;
    return {
        clearApproval,
        fields: {
            title: spec.title,
            spec: {
                path: spec.path,
                sha: spec.sha,
                status: spec.status,
                ref: null,
                dependsOn: spec.dependsOn,
                contendsOn: spec.contendsOn,
            },
            blockers,
            ready: isCardReady({
                status: spec.status,
                backlog: config.backlog,
                approved: hasApproval && !clearApproval,
                blockers,
                orphan: false,
            }),
            orphan: false,
            specReadVersion: spec.readVersion,
            branch:
                lane === "tasks"
                    ? branchFor(config, spec.id)
                    : (card?.branch ?? null),
        },
    };
}

function newCardDocument({
    boardId,
    slug,
    fields,
    placement,
    order,
    now,
}: {
    boardId: string;
    slug: string;
    fields: SyncedFields;
    placement: BacklogPlacement;
    order: number;
    now: Date;
}): Record<string, unknown> {
    return {
        boardId,
        slug,
        ...fields,
        specApproval: null,
        lane: placement.lane,
        doneBySync: placement.doneBySync,
        stageKey: null,
        state: "idle",
        reworkLoops: 0,
        retries: 0,
        order: placement.lane === "tasks" ? order : 0,
        movedAt: placement.lane === "done" ? now : null,
        movedByUserId: null,
        syncedAt: now,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
    };
}

type SpecCardDecision = {
    writes: CardSyncWrite[];
    outcome: keyof BacklogSyncSummary;
    nextOrder: number;
    replacedSlug: string | null;
};

/** A spec with no card yet; it takes the place of a card whose broken file it fixes. */
function planNewSpecCard({
    boardId,
    spec,
    fields,
    placement,
    existing,
    now,
    nextOrder,
}: {
    boardId: string;
    spec: BacklogSpec;
    fields: SyncedFields;
    placement: BacklogPlacement | null;
    existing: CardRecord[];
    now: Date;
    nextOrder: number;
}): SpecCardDecision {
    const created = placement ?? { lane: "tasks" as const, doneBySync: false };
    const fixed = brokenCardFixedBy(spec, existing);
    const writes: CardSyncWrite[] = [
        {
            kind: "create",
            id: cardIdFor(boardId, spec.id),
            document: newCardDocument({
                boardId,
                slug: spec.id,
                fields,
                placement: created,
                order: fixed?.order ?? nextOrder,
                now,
            }),
        },
    ];
    if (fixed) {
        writes.push({
            kind: "update",
            id: fixed.id,
            patch: { deletedAt: now, updatedAt: now },
        });
    }
    const takesNewOrder = created.lane === "tasks" && !fixed;
    return {
        writes,
        outcome: "created",
        nextOrder: takesNewOrder ? nextOrder + 1 : nextOrder,
        replacedSlug: fixed?.slug ?? null,
    };
}

const isHeldByACycle = (card: CardRecord | undefined): boolean =>
    card !== undefined && (card.cycleId != null || isOnACycleBranch(card));

/** The writes for one spec of the backlog: create it, move it, update its fields or leave it. */
function planSpecCard({
    boardId,
    spec,
    card,
    existing,
    config,
    statusOf,
    now,
    nextOrder,
}: {
    boardId: string;
    spec: BacklogSpec;
    card: CardRecord | undefined;
    existing: CardRecord[];
    config: BoardConfig;
    statusOf: (slug: string) => string | null | undefined;
    now: Date;
    nextOrder: number;
}): SpecCardDecision {
    const update = syncedFields(spec, card, config, statusOf);
    const { fields } = update;
    const approvalPatch = update.clearApproval ? { specApproval: null } : {};
    const delivered = isSpecDelivered(
        spec.status,
        config.backlog.deliveredStatus
    );
    const placement = isHeldByACycle(card)
        ? null
        : backlogPlacement({
              lane: card?.lane ?? null,
              doneBySync: card?.doneBySync ?? false,
              delivered,
              keepDone: card ? keepsRevertedInDone(card) : false,
          });

    if (!card) {
        return planNewSpecCard({
            boardId,
            spec,
            fields,
            placement,
            existing,
            now,
            nextOrder,
        });
    }
    if (placement && placement.lane !== card.lane) {
        const backToTasks = placement.lane === "tasks";
        return {
            writes: [
                {
                    kind: "relocate",
                    id: card.id,
                    expectedLane: card.lane as "tasks" | "done",
                    patch: {
                        ...fields,
                        ...approvalPatch,
                        lane: placement.lane,
                        doneBySync: placement.doneBySync,
                        stageKey: null,
                        state: "idle",
                        startOnRelease: null,
                        movedAt: now,
                        movedByUserId: null,
                        ...(backToTasks ? { order: nextOrder } : {}),
                        syncedAt: now,
                        updatedAt: now,
                    },
                },
            ],
            outcome: "updated",
            nextOrder: backToTasks ? nextOrder + 1 : nextOrder,
            replacedSlug: null,
        };
    }
    if (sameFields(card, update)) {
        return {
            writes: [],
            outcome: "unchanged",
            nextOrder,
            replacedSlug: null,
        };
    }
    return {
        writes: [
            {
                kind: "update",
                id: card.id,
                patch: {
                    ...fields,
                    ...approvalPatch,
                    syncedAt: now,
                    updatedAt: now,
                },
            },
        ],
        outcome: "updated",
        nextOrder,
        replacedSlug: null,
    };
}

/**
 * What a sync writes, decided without Firestore or GitHub. New specs go to the end of
 * Tasks in backlog order; the order of existing cards is the board's and is never touched;
 * a card whose spec left the backlog (its folders and its index) turns orphan and stays. The
 * branch only follows the pattern while the card is in Tasks, so a card already started keeps
 * its branch.
 *
 * A card born on the board lives on its own branch until merged: missing from the backlog is
 * its normal state, not an orphan, and a spec draft is never overwritten by it. Once its
 * slug shows up in the backlog, the base branch becomes the source of its spec.
 */
export function planBacklogSync(input: SyncInput): BacklogSyncPlan {
    const { boardId, existing, config, now } = input;
    const specs = input.specs.map((spec) => withCardSlugOfPath(spec, existing));
    const { accepted, skipped } = acceptSpecs(specs);
    const bySlug = new Map(existing.map((card) => [card.slug, card]));
    const statusOf = backlogStatusOf(accepted);
    const replaced = new Set<string>();
    const writes: CardSyncWrite[] = [];
    const summary: BacklogSyncSummary = {
        created: 0,
        updated: 0,
        orphaned: 0,
        unchanged: 0,
    };
    let nextOrder = nextTasksOrder(existing);

    for (const spec of accepted) {
        const card = bySlug.get(spec.id);
        if (card?.lane === "drafts") {
            summary.unchanged += 1;
            continue;
        }
        const decision = planSpecCard({
            boardId,
            spec,
            card,
            existing,
            config,
            statusOf,
            now,
            nextOrder,
        });
        writes.push(...decision.writes);
        if (decision.replacedSlug) {
            replaced.add(decision.replacedSlug);
        }
        summary[decision.outcome] += 1;
        nextOrder = decision.nextOrder;
    }

    writeOrphans({
        existing,
        keep: new Set([...accepted.map((spec) => spec.id), ...replaced]),
        now,
        writes,
        summary,
    });

    return { writes, summary, skipped, specCount: accepted.length };
}
