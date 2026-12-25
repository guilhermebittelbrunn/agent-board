import { z } from "zod";
import type { CardLane } from "./boardLanes";
import type { CardPullRequest } from "./pullRequest";
import type { RunPerson } from "./run";

export const DELIVERY_REVERT_REASON_MAX = 300;
export const DELIVERY_REVERT_CLAIM_MS = 120_000;

export const revertDeliverySchema = z.object({
    reason: z.string().trim().max(DELIVERY_REVERT_REASON_MAX).optional(),
});

export type DeliveryRevert = {
    /** The merged pull request this one undoes; a later pull request of the card makes it history. */
    deliveryNumber: number;
    requestedBy: RunPerson;
    requestedAt: string;
    reason: string | null;
    pullRequest: CardPullRequest | null;
    error: { code: string; at: string } | null;
};

export type DeliveryRevertStatus =
    | "none"
    | "requesting"
    | "stalled"
    | "failed"
    | "open"
    | "closed"
    | "merged";

/** Structural, so the API record and the DTO both fit. */
export type RevertibleCard = {
    pullRequest: Pick<CardPullRequest, "number" | "state"> | null;
    deliveryRevert?: {
        deliveryNumber: number;
        requestedAt: string;
        pullRequest: Pick<CardPullRequest, "state"> | null;
        error: object | null;
    } | null;
};

export type DeliveryRevertRefusal =
    | "DELIVERY_NOT_REVERTIBLE"
    | "DELIVERY_ALREADY_REVERTED"
    | "DELIVERY_REVERT_IN_PROGRESS";

export function deliveryRevertStatus(
    card: RevertibleCard,
    now: Date = new Date()
): DeliveryRevertStatus {
    const revert = card.deliveryRevert;
    if (!revert || revert.deliveryNumber !== card.pullRequest?.number) {
        return "none";
    }
    if (revert.pullRequest !== null) {
        return revert.pullRequest.state;
    }
    if (revert.error !== null) {
        return "failed";
    }
    const age = now.getTime() - new Date(revert.requestedAt).getTime();
    return age < DELIVERY_REVERT_CLAIM_MS ? "requesting" : "stalled";
}

export const isDeliveryReverted = (card: RevertibleCard): boolean =>
    deliveryRevertStatus(card) === "merged";

/** The base may already lack the delivery, so the sync leaves the card in Done. */
export const keepsRevertedInDone = (card: RevertibleCard): boolean => {
    const status = deliveryRevertStatus(card);
    return status === "open" || status === "merged";
};

/** `null` when a new revert may start; an open one is not a refusal, the caller answers with it. */
export function deliveryRevertRefusal(
    card: RevertibleCard & { lane: CardLane },
    now: Date
): DeliveryRevertRefusal | null {
    if (card.lane !== "done" || card.pullRequest?.state !== "merged") {
        return "DELIVERY_NOT_REVERTIBLE";
    }
    const status = deliveryRevertStatus(card, now);
    if (status === "merged") {
        return "DELIVERY_ALREADY_REVERTED";
    }
    return status === "requesting" ? "DELIVERY_REVERT_IN_PROGRESS" : null;
}

export const canOfferDeliveryRevert = (
    card: RevertibleCard & { lane: CardLane },
    now: Date = new Date()
): boolean =>
    deliveryRevertStatus(card, now) !== "open" &&
    deliveryRevertRefusal(card, now) === null;

/** The live cards whose spec lists this one in `depends_on`. */
export function declaredDependents<
    Card extends {
        slug: string;
        lane: CardLane;
        spec: { dependsOn: readonly string[] };
    },
>(cards: readonly Card[], slug: string): Card[] {
    return cards.filter(
        (card) =>
            card.slug !== slug &&
            card.lane !== "discarded" &&
            card.spec.dependsOn.includes(slug)
    );
}
