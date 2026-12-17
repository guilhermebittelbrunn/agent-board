import { describe, expect, it } from "vitest";
import {
    canReplyFromNotification,
    PUSH_REPLY_TTL_MS,
    recommendedReplyOf,
} from "../src/notificationReply";

const question = (extra: Record<string, unknown> = {}) => ({
    question: "Qual provedor usar?",
    header: "Login",
    options: [{ label: "Senha" }, { label: "GitHub OAuth" }],
    ...extra,
});

const card = (extra: Record<string, unknown> = {}) => ({
    state: "waiting_input" as const,
    cycleId: null,
    pendingAsk: { count: 1 },
    ...extra,
});

describe("canReplyFromNotification", () => {
    it("accepts a card waiting on one question outside a cycle", () => {
        expect(canReplyFromNotification(card())).toBe(true);
    });

    it.each([
        ["another state", { state: "idle" }],
        ["a cycle", { cycleId: "c1" }],
        ["two questions", { pendingAsk: { count: 2 } }],
        ["no pending ask", { pendingAsk: null }],
    ])("refuses %s", (_name, extra) => {
        expect(canReplyFromNotification(card(extra) as never)).toBe(false);
    });
});

describe("recommendedReplyOf", () => {
    it("returns the option, its label and the question", () => {
        expect(
            recommendedReplyOf([question({ recommended: 1 })] as never)
        ).toEqual({
            option: 1,
            label: "GitHub OAuth",
            question: "Qual provedor usar?",
        });
    });

    it("returns the first option when it is the recommended one", () => {
        expect(
            recommendedReplyOf([question({ recommended: 0 })] as never)?.label
        ).toBe("Senha");
    });

    it.each([
        ["no recommendation", [question()]],
        ["an index outside the options", [question({ recommended: 3 })]],
        [
            "two questions",
            [question({ recommended: 0 }), question({ recommended: 0 })],
        ],
        ["no questions", []],
    ])("returns null for %s", (_name, questions) => {
        expect(recommendedReplyOf(questions as never)).toBeNull();
    });
});

describe("PUSH_REPLY_TTL_MS", () => {
    it("is 24 hours", () => {
        const msPerHour = 3_600_000;
        expect(PUSH_REPLY_TTL_MS).toBe(24 * msPerHour);
    });
});
