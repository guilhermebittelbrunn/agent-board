import {
    type CardDiscard,
    cardDiscardRefusal,
    cardReopenRefusal,
    deliveryRevertStatus,
    hasPendingSplit,
    type ReopenPlacement,
    splitDiscardReason,
    splitDraftsRefusal,
} from "@repo/kanban-contract";
import {
    type CardRecord,
    cardIdFor,
    cardMapper,
    deliveryRevertDocument,
    discardDocument,
    pullRequestDocument,
} from "@/(shared)/mappers/card.mapper";
import type {
    BacklogApprovalDecision,
    BacklogApprovalResult,
    CardDiscardResult,
    CardMovePatch,
    CardMoveResult,
    CardPullRequestPatch,
    CardReopenResult,
    CardSyncWrite,
    DraftWriteRefusal,
} from "@/(shared)/repositories/card.repository";

type StoredCard = Record<string, unknown>;

type CardRepository =
    typeof import("@/(shared)/repositories/card.repository").cardRepository;

/**
 * In-memory stand-in for `cardRepository`, mapped through the real mapper so the routes
 * see the same records they would read from Firestore.
 */
export function createFakeCardRepository() {
    const documents = new Map<string, StoredCard>();
    const read = (id: string): CardRecord | null => {
        const document = documents.get(id);
        return document && document.deletedAt == null
            ? cardMapper.toDTO({ id, ...document })
            : null;
    };
    const listByBoard = (boardId: string) =>
        [...documents.keys()]
            .map((id) => read(id))
            .filter(
                (card): card is CardRecord =>
                    card !== null && card.boardId === boardId
            );

    return {
        documents,
        /** A card as a sync would create it, with any field overridden. */
        seed(boardId: string, slug: string, extra: StoredCard = {}) {
            const at = new Date("2026-11-26T10:00:00.000Z");
            const id = cardIdFor(boardId, slug);
            documents.set(id, {
                boardId,
                slug,
                title: slug,
                spec: {
                    path: `specs/features/${slug}.md`,
                    sha: "seeded",
                    status: "approved",
                },
                ready: true,
                orphan: false,
                lane: "tasks",
                stageKey: null,
                state: "idle",
                reworkLoops: 0,
                order: 0,
                branch: `feat/${slug}`,
                movedAt: null,
                movedByUserId: null,
                syncedAt: at,
                createdAt: at,
                updatedAt: at,
                deletedAt: null,
                ...extra,
            });
            return id;
        },
        repository: {
            findById: (id: string) => Promise.resolve(read(id)),
            listByBoard: (boardId: string) =>
                Promise.resolve(listByBoard(boardId)),
            findBySlug: (boardId: string, slug: string) => {
                const card = read(cardIdFor(boardId, slug));
                return Promise.resolve(card?.boardId === boardId ? card : null);
            },
            listChangedSince(boardId: string, since: Date) {
                const changed = [...documents.entries()].filter(
                    ([, document]) =>
                        document.boardId === boardId &&
                        document.updatedAt instanceof Date &&
                        document.updatedAt.getTime() > since.getTime()
                );
                return Promise.resolve({
                    live: changed
                        .filter(([, document]) => document.deletedAt == null)
                        .map(([id, document]) =>
                            cardMapper.toDTO({ id, ...document })
                        ),
                    removedSlugs: changed
                        .filter(([, document]) => document.deletedAt != null)
                        .map(([, document]) => String(document.slug)),
                });
            },
            applySync(_boardId: string, writes: CardSyncWrite[]) {
                for (const write of writes) {
                    if (
                        write.kind === "relocate" &&
                        documents.get(write.id)?.lane !== write.expectedLane
                    ) {
                        continue;
                    }
                    documents.set(
                        write.id,
                        write.kind === "create"
                            ? write.document
                            : { ...documents.get(write.id), ...write.patch }
                    );
                }
                return Promise.resolve();
            },
            reorder(boardId: string, slugs: string[]) {
                slugs.forEach((slug, order) => {
                    const id = cardIdFor(boardId, slug);
                    documents.set(id, { ...documents.get(id), order });
                });
                return Promise.resolve();
            },
            detachCycle(cardIds: string[], cycleId: string): Promise<void> {
                for (const id of cardIds) {
                    const document = documents.get(id);
                    if (document?.cycleId === cycleId) {
                        documents.set(id, { ...document, cycleId: null });
                    }
                }
                return Promise.resolve();
            },
            move(id: string, patch: CardMovePatch): Promise<CardMoveResult> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_FOUND",
                    });
                }
                if (current.lane === "drafts") {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_DRAFT_NOT_APPROVED",
                    });
                }
                if (current.activeRunId !== null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_RUN_ACTIVE",
                    });
                }
                const at = new Date();
                documents.set(id, {
                    ...documents.get(id),
                    lane: patch.lane,
                    stageKey: null,
                    state: "idle",
                    ...(patch.order === undefined
                        ? {}
                        : { order: patch.order }),
                    movedAt: at,
                    movedByUserId: patch.movedByUserId,
                    updatedAt: at,
                });
                const moved = read(id);
                return Promise.resolve(
                    moved
                        ? { ok: true, card: moved }
                        : { ok: false, code: "CARD_NOT_FOUND" }
                );
            },
            discard(
                id: string,
                input: { discard: CardDiscard; movedByUserId: string | null }
            ): Promise<CardDiscardResult> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_FOUND",
                    });
                }
                const refusal = cardDiscardRefusal(current);
                if (refusal !== null) {
                    return Promise.resolve({ ok: false, code: refusal });
                }
                documents.set(id, {
                    ...documents.get(id),
                    lane: "discarded",
                    stageKey: null,
                    state: "idle",
                    cycleId: null,
                    discard: discardDocument({
                        ...input.discard,
                        pending: false,
                        recorded: null,
                    }),
                    movedByUserId: input.movedByUserId,
                });
                return Promise.resolve({
                    ok: true,
                    card: read(id) as CardRecord,
                });
            },
            reopen(
                id: string,
                input: {
                    placement: (card: CardRecord) => ReopenPlacement;
                    order: number;
                    movedByUserId: string | null;
                }
            ): Promise<CardReopenResult> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_FOUND",
                    });
                }
                const refusal = cardReopenRefusal(current);
                if (refusal !== null) {
                    return Promise.resolve({ ok: false, code: refusal });
                }
                const placement = input.placement(current);
                documents.set(id, {
                    ...documents.get(id),
                    lane: placement.lane,
                    stageKey:
                        placement.lane === "stage" ? placement.stageKey : null,
                    state: "idle",
                    reworkLoops: 0,
                    retries: 0,
                    discard: null,
                    lastRun: null,
                    ...(placement.lane === "tasks"
                        ? { order: input.order }
                        : {}),
                    movedByUserId: input.movedByUserId,
                });
                return Promise.resolve({
                    ok: true,
                    card: read(id) as CardRecord,
                });
            },
            finishDiscard(id: string, input: { recorded: boolean }) {
                const document = documents.get(id);
                if (document?.discard) {
                    documents.set(id, {
                        ...document,
                        lane: "discarded",
                        stageKey: null,
                        state: "idle",
                        discard: {
                            ...(document.discard as object),
                            pending: false,
                            recorded: input.recorded,
                        },
                    });
                }
                return Promise.resolve();
            },
            findByPullRequest: (boardId: string, number: number) => {
                const cards = listByBoard(boardId);
                const delivery = cards.find(
                    (card) => card.pullRequest?.number === number
                );
                if (delivery) {
                    return Promise.resolve({
                        card: delivery,
                        target: "delivery" as const,
                    });
                }
                const revert = cards.find(
                    (card) =>
                        card.deliveryRevert?.pullRequest?.number === number
                );
                return Promise.resolve(
                    revert ? { card: revert, target: "revert" as const } : null
                );
            },
            listOpenReverts: (boardId: string) =>
                Promise.resolve(
                    listByBoard(boardId).filter(
                        (card) => deliveryRevertStatus(card) === "open"
                    )
                ),
            listByStage: (boardId: string, stageKey: string) =>
                Promise.resolve(
                    listByBoard(boardId).filter(
                        (card) =>
                            card.stageKey === stageKey && card.lane === "stage"
                    )
                ),
            claimPullRequestSync(id: string, now: Date, floorMs: number) {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve(false);
                }
                const last = current.pullRequestCheckedAt;
                if (
                    last !== null &&
                    now.getTime() - new Date(last).getTime() < floorMs
                ) {
                    return Promise.resolve(false);
                }
                documents.set(id, {
                    ...documents.get(id),
                    pullRequestCheckedAt: now,
                });
                return Promise.resolve(true);
            },
            markPullRequestChecked(ids: string[], now: Date) {
                for (const id of ids) {
                    documents.set(id, {
                        ...documents.get(id),
                        pullRequestCheckedAt: now,
                    });
                }
                return Promise.resolve();
            },
            updatePullRequest(
                id: string,
                update: (card: CardRecord) => CardPullRequestPatch | null
            ): Promise<CardRecord | null> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve(null);
                }
                const patch = update(current);
                if (patch !== null) {
                    documents.set(id, {
                        ...documents.get(id),
                        ...(patch.pullRequest === undefined
                            ? {}
                            : {
                                  pullRequest:
                                      patch.pullRequest === null
                                          ? null
                                          : pullRequestDocument(
                                                patch.pullRequest
                                            ),
                              }),
                        ...(patch.pullRequestError === undefined
                            ? {}
                            : { pullRequestError: patch.pullRequestError }),
                        ...(patch.deliveryRevert === undefined
                            ? {}
                            : {
                                  deliveryRevert:
                                      patch.deliveryRevert === null
                                          ? null
                                          : deliveryRevertDocument(
                                                patch.deliveryRevert
                                            ),
                              }),
                        ...(patch.pullRequestSyncedAt === undefined
                            ? {}
                            : {
                                  pullRequestSyncedAt:
                                      patch.pullRequestSyncedAt,
                              }),
                        ...(patch.state === undefined
                            ? {}
                            : { state: patch.state }),
                        updatedAt: new Date(),
                    });
                }
                return Promise.resolve(read(id));
            },
            isIdTaken: (id: string) => Promise.resolve(documents.has(id)),
            createDraft(id: string, document: StoredCard) {
                if (documents.has(id)) {
                    return Promise.resolve({
                        ok: false,
                        reason: "taken",
                    });
                }
                documents.set(id, document);
                return Promise.resolve({ ok: true, card: read(id) });
            },
            approveDraft(
                id: string,
                patch: StoredCard
            ): Promise<
                | { ok: true; card: CardRecord }
                | { ok: false; code: DraftWriteRefusal }
            > {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_FOUND",
                    });
                }
                if (current.lane !== "drafts") {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_DRAFT",
                    });
                }
                if (
                    current.activeRunId !== null ||
                    current.pendingAsk !== null ||
                    current.state !== "idle" ||
                    hasPendingSplit(current)
                ) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_SPEC_NOT_READY",
                    });
                }
                documents.set(id, { ...documents.get(id), ...patch });
                const approved = read(id);
                return Promise.resolve(
                    approved
                        ? { ok: true, card: approved }
                        : { ok: false, code: "CARD_NOT_FOUND" }
                );
            },
            approveBacklogSpec(
                id: string,
                decide: (card: CardRecord) => BacklogApprovalDecision
            ): Promise<BacklogApprovalResult> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_FOUND",
                        status: 404,
                    });
                }
                const decision = decide(current);
                if (!decision.ok) {
                    return Promise.resolve(decision);
                }
                documents.set(id, { ...documents.get(id), ...decision.patch });
                const approved = read(id);
                return Promise.resolve(
                    approved
                        ? { ok: true, card: approved }
                        : { ok: false, code: "CARD_NOT_FOUND", status: 404 }
                );
            },
            splitDraft(
                id: string,
                input: Parameters<CardRepository["splitDraft"]>[1]
            ): ReturnType<CardRepository["splitDraft"]> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CARD_NOT_FOUND",
                    });
                }
                const refused = splitDraftsRefusal(current, input.runId);
                if (refused !== null) {
                    return Promise.resolve({ ok: false, code: refused });
                }
                if (input.drafts.some((draft) => documents.has(draft.id))) {
                    return Promise.resolve({ ok: false, code: null });
                }
                for (const draft of input.drafts) {
                    documents.set(draft.id, draft.document);
                }
                const slugs = new Map(
                    input.drafts.map((draft) => [draft.partSlug, draft.slug])
                );
                documents.set(id, {
                    ...documents.get(id),
                    lane: "discarded",
                    stageKey: null,
                    discard: {
                        reason: splitDiscardReason(input.drafts.length),
                        stageKey: null,
                        by: { kind: "person", ...input.by },
                        at: input.now,
                        pending: false,
                        recorded: null,
                    },
                    split: {
                        ...current.split,
                        parts: current.split?.parts.map((part) => ({
                            ...part,
                            status: slugs.has(part.slug)
                                ? "created"
                                : "dismissed",
                            draftSlug: slugs.get(part.slug) ?? null,
                        })),
                        decidedAt: input.now,
                        decidedBy: input.by,
                    },
                });
                return Promise.resolve({ ok: true });
            },
            discardDraft(
                id: string,
                at: Date
            ): Promise<DraftWriteRefusal | null> {
                const current = read(id);
                if (current === null) {
                    return Promise.resolve("CARD_NOT_FOUND");
                }
                if (current.lane !== "drafts") {
                    return Promise.resolve("CARD_NOT_DRAFT");
                }
                if (current.activeRunId !== null) {
                    return Promise.resolve("CARD_RUN_ACTIVE");
                }
                documents.set(id, { ...documents.get(id), deletedAt: at });
                return Promise.resolve(null);
            },
        },
    };
}

export type FakeCardRepository = ReturnType<typeof createFakeCardRepository>;
