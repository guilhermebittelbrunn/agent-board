import type { CardDTO } from "@repo/sdk/src/types";

export type DiscardRefusal = { card: CardDTO; message: string };
export type DiscardOutcome = {
    discarded: number;
    total: number;
    refused: DiscardRefusal[];
};
export type DiscardRequest = {
    cards: CardDTO[];
    initialReason: string;
    /** Set after a batch with refusals; the dialog then lists what stayed and why. */
    outcome: DiscardOutcome | null;
};

/** Discards one card at a time; a refusal is kept and the next card still goes. */
export async function discardInOrder(
    cards: CardDTO[],
    discardOne: (card: CardDTO) => Promise<CardDTO>,
    describeError: (error: unknown) => string
): Promise<{ stored: CardDTO[]; outcome: DiscardOutcome }> {
    const stored: CardDTO[] = [];
    const refused: DiscardRefusal[] = [];
    for (const card of cards) {
        try {
            stored.push(await discardOne(card));
        } catch (error) {
            refused.push({ card, message: describeError(error) });
        }
    }
    return {
        stored,
        outcome: { discarded: stored.length, total: cards.length, refused },
    };
}
