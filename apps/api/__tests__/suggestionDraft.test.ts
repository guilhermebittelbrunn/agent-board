import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateMock, createDraftMock, triggerMock, order } = vi.hoisted(() => ({
    updateMock: vi.fn(),
    createDraftMock: vi.fn(),
    triggerMock: vi.fn(),
    order: [] as string[],
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        updateSuggestionState: (...args: unknown[]) => updateMock(...args),
    },
}));
vi.mock("@/(shared)/lib/spec-draft", () => ({
    createSpecDraft: (...args: unknown[]) => createDraftMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));

const { draftFromSuggestion } = await import("@/(shared)/lib/suggestion-draft");

type Plan = (current: unknown, suggestion: unknown) => unknown;

const BY = { userId: "u1", login: "octo" };
const SUGGESTION = { title: "Fix toast", body: "Called twice." };
const EVENT = { id: "ev1", type: "report" };
const SOURCE = { id: "b1__a", boardId: "b1", slug: "a", title: "Card A" };
const draft = { id: "b1__fix-toast", slug: "fix-toast" };
const input = {
    board: { id: "b1" } as never,
    source: SOURCE,
    eventId: "ev1",
    index: 0,
    by: BY,
    github: {} as never,
};

const planOf = (call: number) =>
    (updateMock.mock.calls[call]?.[0] as { plan: Plan }).plan;

beforeEach(() => {
    order.length = 0;
    for (const mock of [updateMock, createDraftMock, triggerMock]) {
        mock.mockReset();
    }
    updateMock.mockImplementation(() => {
        order.push("update");
        return Promise.resolve({
            ok: true,
            changed: true,
            event: EVENT,
            suggestion: SUGGESTION,
            state: null,
        });
    });
    createDraftMock.mockImplementation(() => {
        order.push("create");
        return Promise.resolve({ ok: true, card: draft });
    });
    triggerMock.mockResolvedValue({ ok: true, card: draft, run: { id: "r1" } });
});

describe("draftFromSuggestion", () => {
    it("reserves the suggestion before the draft exists, then links the draft", async () => {
        const result = await draftFromSuggestion(input);

        expect(order).toEqual(["update", "create", "update"]);
        const reserve = planOf(0);
        expect(reserve(null, SUGGESTION)).toMatchObject({
            ok: true,
            next: { status: "drafted", by: BY, draftSlug: null },
        });
        expect(reserve({ status: "dismissed" }, SUGGESTION)).toEqual({
            ok: false,
            code: "CARD_SUGGESTION_ALREADY_DECIDED",
        });
        expect(
            planOf(1)({ status: "drafted", draftSlug: null }, SUGGESTION)
        ).toMatchObject({
            next: { status: "drafted", draftSlug: "fix-toast" },
        });
        expect(result).toMatchObject({ ok: true, run: { id: "r1" } });
    });

    it("gives the reservation back when the draft is refused", async () => {
        createDraftMock.mockResolvedValue({
            ok: false,
            code: "SPEC_DRAFT_SLUG_UNAVAILABLE",
            status: 409,
        });

        const result = await draftFromSuggestion(input);

        expect(result).toMatchObject({
            ok: false,
            code: "SPEC_DRAFT_SLUG_UNAVAILABLE",
        });
        expect(planOf(1)({ status: "drafted" }, SUGGESTION)).toEqual({
            ok: true,
            next: null,
        });
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("gives the reservation back and rethrows when creating the draft throws", async () => {
        createDraftMock.mockRejectedValue(new Error("github down"));

        await expect(draftFromSuggestion(input)).rejects.toThrow("github down");

        expect(planOf(1)({ status: "drafted" }, SUGGESTION)).toEqual({
            ok: true,
            next: null,
        });
    });

    it("answers with the card and no run when the queue refuses", async () => {
        triggerMock.mockResolvedValue({ ok: false, code: "CARD_RUN_ACTIVE" });

        const result = await draftFromSuggestion(input);

        expect(result).toMatchObject({ ok: true, card: draft, run: null });
    });

    it("does not touch the draft when the suggestion is already decided", async () => {
        updateMock.mockResolvedValue({
            ok: false,
            code: "CARD_SUGGESTION_ALREADY_DECIDED",
        });

        const result = await draftFromSuggestion(input);

        expect(result).toEqual({
            ok: false,
            code: "CARD_SUGGESTION_ALREADY_DECIDED",
            status: 409,
        });
        expect(createDraftMock).not.toHaveBeenCalled();
    });
});
