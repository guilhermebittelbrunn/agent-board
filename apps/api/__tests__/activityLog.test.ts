import { beforeEach, describe, expect, it, vi } from "vitest";

const { appendPersonActionMock, appendMock, logEventMock } = vi.hoisted(() => ({
    appendPersonActionMock: vi.fn(),
    appendMock: vi.fn(),
    logEventMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        appendPersonAction: (...args: unknown[]) =>
            appendPersonActionMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/board-activity.repository", () => ({
    boardActivityRepository: {
        append: (...args: unknown[]) => appendMock(...args),
    },
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const { recordBoardActivity, recordCardAction } = await import(
    "@/(shared)/lib/activity-log"
);

const actor = { profile: { id: "u1" }, member: { login: "octo" } };
const card = {
    id: "b1__login",
    boardId: "b1",
    lane: "done" as const,
    stageKey: null,
};

beforeEach(() => {
    appendPersonActionMock.mockReset();
    appendMock.mockReset();
    logEventMock.mockReset();
});

describe("recordCardAction", () => {
    it("files the event under the card's lane and stage after the action", async () => {
        await recordCardAction(actor, card, "move");

        expect(appendPersonActionMock).toHaveBeenCalledWith({
            boardId: "b1",
            cardId: "b1__login",
            stageKey: null,
            lane: "done",
            type: "action",
            author: { kind: "person", userId: "u1", login: "octo" },
            action: "move",
            requestedExecutor: null,
            modelOverride: null,
        });
    });

    it("stores an explicit executor choice, the model override and nothing for automatic", async () => {
        await recordCardAction(actor, card, "trigger", {
            requestedExecutor: "cloud",
            modelOverride: null,
        });
        await recordCardAction(actor, card, "trigger", {
            requestedExecutor: "auto",
            modelOverride: { model: "opus", effort: "high" },
        });

        expect(appendPersonActionMock.mock.calls[0]?.[0]).toMatchObject({
            requestedExecutor: "cloud",
        });
        expect(appendPersonActionMock.mock.calls[1]?.[0]).toMatchObject({
            requestedExecutor: null,
            modelOverride: { model: "opus", effort: "high" },
        });
    });

    it("does not throw and logs only the error name when the write fails", async () => {
        appendPersonActionMock.mockRejectedValue(
            new TypeError("projects/p/databases/d/documents/cardEvent/x")
        );

        await expect(
            recordCardAction(actor, card, "stop")
        ).resolves.toBeUndefined();

        expect(logEventMock).toHaveBeenCalledWith(
            "activity-log",
            "card-action-failed",
            { action: "stop", reason: "TypeError" }
        );
    });
});

describe("recordBoardActivity", () => {
    const NOW = new Date("2026-12-02T15:40:00.000Z");

    it("stores the actor and the detail with the given instant", async () => {
        const detail = { kind: "credential_remove", stageKey: "dev" } as const;

        await recordBoardActivity({ ...actor, boardId: "b1" }, detail, NOW);

        expect(appendMock).toHaveBeenCalledWith({
            boardId: "b1",
            actor: { userId: "u1", login: "octo" },
            detail,
            now: NOW,
        });
    });

    it("does not store a detail carrying a field the contract does not know", async () => {
        const withSecret = {
            kind: "credential_save",
            stageKey: "dev",
            token: "abc123",
        } as unknown as Parameters<typeof recordBoardActivity>[1];

        await expect(
            recordBoardActivity({ ...actor, boardId: "b1" }, withSecret)
        ).resolves.toBeUndefined();

        expect(appendMock).not.toHaveBeenCalled();
        expect(logEventMock).toHaveBeenCalledWith(
            "activity-log",
            "board-activity-invalid",
            { kind: "credential_save" }
        );
        expect(JSON.stringify(logEventMock.mock.calls)).not.toContain("abc123");
    });

    it("does not store a detail whose kind is unknown", async () => {
        await recordBoardActivity({ ...actor, boardId: "b1" }, {
            kind: "nope",
        } as unknown as Parameters<typeof recordBoardActivity>[1]);

        expect(appendMock).not.toHaveBeenCalled();
    });

    it("does not throw and logs only the error name when the write fails", async () => {
        appendMock.mockRejectedValue(new Error("secret path"));

        await expect(
            recordBoardActivity(
                { ...actor, boardId: "b1" },
                { kind: "credential_save", stageKey: "dev" }
            )
        ).resolves.toBeUndefined();

        expect(logEventMock).toHaveBeenCalledWith(
            "activity-log",
            "board-activity-failed",
            { kind: "credential_save", reason: "Error" }
        );
        expect(JSON.stringify(logEventMock.mock.calls)).not.toContain(
            "secret path"
        );
    });
});
