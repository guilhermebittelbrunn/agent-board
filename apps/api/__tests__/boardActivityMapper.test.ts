import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { boardActivityMapper } from "@/(shared)/mappers/board-activity.mapper";

const AT = "2026-12-02T15:40:00.000Z";
const stamp = Timestamp.fromDate(new Date(AT));

const row = (overrides: Record<string, unknown> = {}) => ({
    id: "a1",
    boardId: "b1",
    actor: { userId: "u1", login: "joao-pm" },
    detail: { kind: "credential_save", stageKey: "develop" },
    expiresAt: stamp,
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    ...overrides,
});

describe("boardActivityMapper", () => {
    it("turns the timestamp into ISO and keeps only the public fields", () => {
        expect(boardActivityMapper.toDTO(row())).toEqual({
            id: "a1",
            boardId: "b1",
            actor: { userId: "u1", login: "joao-pm" },
            detail: { kind: "credential_save", stageKey: "develop" },
            createdAt: AT,
        });
    });

    it("reads a detail that no longer matches the contract as null", () => {
        expect(
            boardActivityMapper.toDTO(row({ detail: { kind: "gone" } })).detail
        ).toBeNull();
        expect(
            boardActivityMapper.toDTO(row({ detail: undefined })).detail
        ).toBeNull();
    });

    it("drops a detail that carries a field outside the contract", () => {
        const dto = boardActivityMapper.toDTO(
            row({
                detail: {
                    kind: "credential_save",
                    stageKey: "develop",
                    token: "secret",
                },
            })
        );

        expect(dto.detail).toBeNull();
        expect(JSON.stringify(dto)).not.toContain("secret");
    });

    it("reads an actor without a login as empty text", () => {
        expect(
            boardActivityMapper.toDTO(row({ actor: { userId: "u1" } })).actor
        ).toEqual({ userId: "u1", login: "" });
        expect(
            boardActivityMapper.toDTO(row({ actor: undefined })).actor
        ).toEqual({ userId: "", login: "" });
    });

    it("persists only the whitelisted keys", () => {
        expect(
            boardActivityMapper.toPersistence({
                boardId: "b1",
                actor: { userId: "u1", login: "x" },
                extra: "no",
                id: "a1",
            } as never)
        ).toEqual({ boardId: "b1", actor: { userId: "u1", login: "x" } });
    });
});
