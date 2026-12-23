import { normalizeTitle, PROPOSAL_TITLE_MAX } from "./discovery";

export const SIMILAR_SPECS_MAX = 3;

const TERM_MIN_LENGTH = 3;
/** A five-letter prefix joins plural and singular, noun and verb. */
const TERM_PREFIX = 5;
const TERMS_MIN = 2;
const SHARED_MIN = 3;
const SHARED_RATIO = 0.5;
/** Above any overlap, which goes up to 1, so an identical card is never pushed out by partial ones. */
const SAME_REQUEST_SCORE = 2;
const SAME_TITLE_SCORE = 3;

const FILLER_WORDS = new Set(
    (
        "que com sem por para pelo pela pelos pelas uma uns umas nas nos dos das aos " +
        "mas mais menos muito nao voce ele ela eles elas meu minha seu sua seus suas " +
        "isso isto esse essa este esta qual quando onde como ser sao foi estar tem ter tenho " +
        "tambem entre ate sobre cada todo toda todos todas outro outra mesmo mesma " +
        "quero queria preciso precisa poder pode fazer faz ver hoje agora depois antes"
    ).split(" ")
);

export type SimilarSpecCandidate = {
    title: string;
    request: { text: string; proposal: unknown } | null;
};

/** Only the start of a text is compared: a long request contains almost any short title by chance. */
const headOf = (text: string): string =>
    normalizeTitle(text.trimStart().slice(0, PROPOSAL_TITLE_MAX));

const termsOf = (head: string): Set<string> =>
    new Set(
        head
            .split("-")
            .filter(
                (word) =>
                    word.length >= TERM_MIN_LENGTH && !FILLER_WORDS.has(word)
            )
            .map((word) => word.slice(0, TERM_PREFIX))
    );

/** Divided by the smaller set, so the extra words of a long request do not count against a short title. */
function overlapScore(left: Set<string>, right: Set<string>): number {
    const smaller = Math.min(left.size, right.size);
    if (smaller < TERMS_MIN) {
        return 0;
    }
    const shared = [...left].filter((term) => right.has(term)).length;
    const ratio = shared / smaller;
    return shared >= Math.min(SHARED_MIN, smaller) && ratio >= SHARED_RATIO
        ? ratio
        : 0;
}

/** The cards that look like what is being requested, most similar first; ties keep the list order. */
export function findSimilarSpecs<Card extends SimilarSpecCandidate>(
    text: string,
    cards: readonly Card[]
): Card[] {
    const head = headOf(text);
    if (head === "") {
        return [];
    }
    const terms = termsOf(head);
    const scoreOf = ({ title, request }: Card): number => {
        const titleHead = headOf(title);
        if (titleHead === head) {
            return SAME_TITLE_SCORE;
        }
        // The request of an accepted proposal is the whole spec, whose start is the same frontmatter in all of them.
        const requestHead =
            request && !request.proposal ? headOf(request.text) : "";
        if (requestHead === head) {
            return SAME_REQUEST_SCORE;
        }
        return Math.max(
            overlapScore(terms, termsOf(titleHead)),
            overlapScore(terms, termsOf(requestHead))
        );
    };
    return cards
        .map((card) => ({ card, score: scoreOf(card) }))
        .filter(({ score }) => score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, SIMILAR_SPECS_MAX)
        .map(({ card }) => card);
}
