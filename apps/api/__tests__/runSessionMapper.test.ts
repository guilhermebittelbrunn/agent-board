import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
    runSessionMapper,
    toRunSessionDTO,
} from "@/(shared)/mappers/run-session.mapper";

const AT = "2026-12-03T10:00:00.000Z";
const at = () => Timestamp.fromDate(new Date(AT));

const GOOD_EVENT = { seq: 1, at: AT, kind: "text", text: "ok" };

const row = (overrides: Record<string, unknown> = {}) => ({
    id: "run1",
    runId: "run1",
    boardId: "b1",
    cardId: "b1__card",
    slug: "card",
    stageKey: "develop",
    events: [GOOD_EVENT],
    lastSeq: 1,
    droppedCount: 0,
    truncated: false,
    closedAt: null,
    createdAt: at(),
    updatedAt: at(),
    expiresAt: at(),
    deletedAt: null,
    ...overrides,
});

describe("runSessionMapper", () => {
    it("turns Firestore timestamps into ISO strings", () => {
        const record = runSessionMapper.toDTO(row({ closedAt: at() }));

        expect(record).toMatchObject({
            createdAt: AT,
            updatedAt: AT,
            expiresAt: AT,
            closedAt: AT,
        });
    });

    it("drops an event that no longer matches the schema on read", () => {
        const record = runSessionMapper.toDTO(
            row({
                events: [
                    GOOD_EVENT,
                    { seq: 2, kind: "tool" },
                    { seq: 3, at: AT, kind: "text", text: "" },
                ],
            })
        );

        expect(record.events).toEqual([GOOD_EVENT]);
    });

    it("keeps a denial event", () => {
        const denial = {
            seq: 2,
            at: AT,
            kind: "denial",
            name: "Bash",
            detail: "pnpm e2e",
            subagent: false,
            blockedBy: null,
            rules: ["Bash(pnpm e2e)"],
        };

        expect(
            runSessionMapper.toDTO(row({ events: [GOOD_EVENT, denial] })).events
        ).toEqual([GOOD_EVENT, denial]);
    });

    it("reads a document with no events as an empty session", () => {
        const record = runSessionMapper.toDTO(row({ events: undefined }));

        expect(record.events).toEqual([]);
    });
});

describe("toRunSessionDTO", () => {
    it("says a run with no document was not recorded", () => {
        expect(toRunSessionDTO(null, "run9")).toEqual({
            runId: "run9",
            recorded: false,
            events: [],
            truncated: false,
            droppedCount: 0,
            closed: false,
            expiresAt: null,
        });
    });

    it("marks the session closed once the runner sent the end", () => {
        const open = toRunSessionDTO(runSessionMapper.toDTO(row()), "run1");
        const closed = toRunSessionDTO(
            runSessionMapper.toDTO(row({ closedAt: at() })),
            "run1"
        );

        expect(open.closed).toBe(false);
        expect(closed.closed).toBe(true);
        expect(open.recorded).toBe(true);
    });
});
