import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { consumeMock, findUserMock, accessMock, findCardMock, answerMock } =
    vi.hoisted(() => ({
        consumeMock: vi.fn(),
        findUserMock: vi.fn(),
        accessMock: vi.fn(),
        findCardMock: vi.fn(),
        answerMock: vi.fn(),
    }));

vi.mock("@/(shared)/repositories/push-reply-token.repository", () => ({
    pushReplyTokenRepository: {
        consume: (...args: unknown[]) => consumeMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/user.repository", () => ({
    userRepository: { findById: (...args: unknown[]) => findUserMock(...args) },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        findById: (...args: unknown[]) => findCardMock(...args),
    },
}));
vi.mock("@/(shared)/lib/board-access", () => ({
    resolveBoardAccess: (...args: unknown[]) => accessMock(...args),
}));
vi.mock("@/(shared)/lib/answer-card-questions", async (importOriginal) => ({
    ...(await importOriginal<
        typeof import("@/(shared)/lib/answer-card-questions")
    >()),
    answerCardQuestions: (...args: unknown[]) => answerMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    resumeAfterAnswer: vi.fn(),
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {},
}));

const { POST } = await import("@/app/(routes)/push-replies/route");

const SECRET_LENGTH = 43;
const SECRET = "a".repeat(SECRET_LENGTH);
const TOKEN = `kbp_doc1_${SECRET}`;
const RECORD = {
    id: "doc1",
    userId: "u1",
    boardId: "b1",
    cardId: "b1__login",
    questionEventId: "q1",
    option: 2,
};
const BOARD = { id: "b1" };

const post = (body: unknown) =>
    POST(
        new Request("http://api.test/push-replies", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        }) as NextRequest
    );

const errorCode = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
    vi.clearAllMocks();
    consumeMock.mockResolvedValue({ ok: true, record: RECORD });
    findUserMock.mockResolvedValue({ id: "u1" });
    accessMock.mockResolvedValue({
        ok: true,
        board: BOARD,
        member: { login: "ana" },
    });
    findCardMock.mockResolvedValue({
        id: "b1__login",
        boardId: "b1",
        slug: "login",
    });
    answerMock.mockResolvedValue({ ok: true });
});

describe("POST /push-replies", () => {
    it.each([
        ["a missing token", {}],
        ["an empty token", { token: "" }],
        ["a token that is not text", { token: 7 }],
    ])("answers 400 VALIDATION_FAILED for %s", async (_name, body) => {
        const response = await post(body);

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        expect(consumeMock).not.toHaveBeenCalled();
    });

    it("answers 401 for a token with the wrong format, without touching the store", async () => {
        const response = await post({ token: "kbp_broken" });

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(await errorCode(response)).toBe("PUSH_REPLY_TOKEN_INVALID");
        expect(consumeMock).not.toHaveBeenCalled();
    });

    it.each([
        ["PUSH_REPLY_TOKEN_INVALID", HTTP_STATUS.UNAUTHORIZED],
        ["PUSH_REPLY_TOKEN_EXPIRED", HTTP_STATUS.UNAUTHORIZED],
        ["PUSH_REPLY_TOKEN_USED", HTTP_STATUS.CONFLICT],
    ])("relays %s from the store as %s", async (code, status) => {
        consumeMock.mockResolvedValue({ ok: false, code });

        const response = await post({ token: TOKEN });

        expect(response.status).toBe(status);
        expect(await errorCode(response)).toBe(code);
        expect(accessMock).not.toHaveBeenCalled();
    });

    it("answers 401 when the person's profile is gone", async () => {
        findUserMock.mockResolvedValue(null);

        const response = await post({ token: TOKEN });

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(await errorCode(response)).toBe("PUSH_REPLY_TOKEN_INVALID");
    });

    it("returns the board access refusal as it is, and answers nothing", async () => {
        accessMock.mockResolvedValue({
            ok: false,
            response: Response.json(
                { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                { status: HTTP_STATUS.FORBIDDEN }
            ),
        });

        const response = await post({ token: TOKEN });

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("BOARD_ROLE_INSUFFICIENT");
        expect(accessMock).toHaveBeenCalledWith(
            expect.objectContaining({ boardId: "b1", capability: "answer" })
        );
        expect(answerMock).not.toHaveBeenCalled();
    });

    it.each([
        ["a missing card", null],
        ["a card of another board", { id: "x", boardId: "b2", slug: "x" }],
    ])("answers 404 CARD_NOT_FOUND for %s", async (_name, card) => {
        findCardMock.mockResolvedValue(card);

        const response = await post({ token: TOKEN });

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
        expect(answerMock).not.toHaveBeenCalled();
    });

    it.each([
        ["CARD_QUESTIONS_NOT_PENDING", HTTP_STATUS.CONFLICT],
        ["CARD_ANSWERS_MISMATCH", HTTP_STATUS.UNPROCESSABLE_ENTITY],
        ["CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND],
    ])("relays %s from the answer as %s", async (code, status) => {
        answerMock.mockResolvedValue({ ok: false, code });

        const response = await post({ token: TOKEN });

        expect(response.status).toBe(status);
        expect(await errorCode(response)).toBe(code);
    });

    it("answers with the option in the token, in the name and login of the person", async () => {
        const response = await post({ token: TOKEN });

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: { boardId: "b1", cardSlug: "login" },
        });
        expect(answerMock).toHaveBeenCalledWith({
            board: BOARD,
            card: expect.objectContaining({ id: "b1__login" }),
            profile: { id: "u1" },
            login: "ana",
            questionEventId: "q1",
            answers: [{ kind: "option", option: 2 }],
        });
    });
});
