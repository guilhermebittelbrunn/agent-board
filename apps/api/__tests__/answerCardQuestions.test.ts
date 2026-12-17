import { beforeEach, describe, expect, it, vi } from "vitest";

const { answerMock, resumeMock } = vi.hoisted(() => ({
    answerMock: vi.fn(),
    resumeMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        answer: (...args: unknown[]) => answerMock(...args),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    resumeAfterAnswer: (...args: unknown[]) => resumeMock(...args),
}));

const { answerCardQuestions } = await import(
    "@/(shared)/lib/answer-card-questions"
);

const INPUT = {
    board: { id: "b1" } as never,
    card: { id: "b1__login", slug: "login" },
    profile: { id: "u1", github: { login: "ana" } } as never,
    login: "ana",
    questionEventId: "q1",
    answers: [{ kind: "option" as const, option: 0 }],
};

beforeEach(() => {
    vi.clearAllMocks();
    answerMock.mockResolvedValue({ ok: true, event: {}, card: {} });
    resumeMock.mockResolvedValue(undefined);
});

describe("answerCardQuestions", () => {
    it("stores the answer as the person and then resumes the stage", async () => {
        const result = await answerCardQuestions(INPUT);

        expect(result.ok).toBe(true);
        expect(answerMock).toHaveBeenCalledWith({
            cardId: "b1__login",
            questionEventId: "q1",
            author: { kind: "person", userId: "u1", login: "ana" },
            answers: INPUT.answers,
        });
        expect(resumeMock).toHaveBeenCalledWith({
            board: INPUT.board,
            slug: "login",
            by: { userId: "u1", login: "ana" },
        });
    });

    it("does not resume the stage when the answer is refused", async () => {
        answerMock.mockResolvedValue({
            ok: false,
            code: "CARD_QUESTIONS_NOT_PENDING",
        });

        await expect(answerCardQuestions(INPUT)).resolves.toEqual({
            ok: false,
            code: "CARD_QUESTIONS_NOT_PENDING",
        });
        expect(resumeMock).not.toHaveBeenCalled();
    });

    it("keeps the answer when the resume fails", async () => {
        resumeMock.mockRejectedValue(new Error("no runner"));

        await expect(answerCardQuestions(INPUT)).resolves.toMatchObject({
            ok: true,
        });
    });
});
