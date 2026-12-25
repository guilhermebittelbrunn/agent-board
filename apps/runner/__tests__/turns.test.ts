import { describe, expect, it } from "vitest";
import { createTurnCounter, readStreamLine } from "../src/turns.ts";

const QUARTER_TO_FOUR = /T\d\d:45:00\.000Z$/;

const assistant = (id: string | null, parent: string | null = null) =>
    JSON.stringify({
        type: "assistant",
        parent_tool_use_id: parent,
        message: {
            ...(id ? { id } : {}),
            content: [{ type: "tool_use", name: "Bash" }],
        },
    });

describe("turn counting", () => {
    it("counts only assistant messages of the main session, once per message id", () => {
        const counter = createTurnCounter();
        for (const line of [
            JSON.stringify({
                type: "system",
                subtype: "init",
                session_id: "s-1",
            }),
            assistant("m1"),
            assistant("m1"),
            assistant("m2"),
            assistant("sub", "toolu_1"),
            JSON.stringify({ type: "user", message: {} }),
            "not json",
            "",
        ]) {
            counter.observe(line);
        }
        expect(counter.turns).toBe(2);
        expect(counter.sessionId).toBe("s-1");
    });

    it("reads tool names, the cost and a turn limit hit by the CLI", () => {
        expect(readStreamLine(assistant("m1"))).toEqual({
            kind: "assistant",
            messageId: "m1",
            tools: ["Bash"],
            usageLimit: null,
            error: null,
        });
        expect(
            readStreamLine(
                JSON.stringify({
                    type: "result",
                    subtype: "error_max_turns",
                    total_cost_usd: 0.5,
                })
            )
        ).toEqual({
            kind: "result",
            costUsd: 0.5,
            maxTurnsReached: true,
            usageLimit: null,
            failure: null,
        });
        expect(readStreamLine("{oops")).toBeNull();
    });
});

describe("usage limit in the stream", () => {
    const NOW = new Date("2026-12-02T15:00:00.000Z");
    const LIMIT_TEXT = "You've hit your session limit · resets 3:45pm";
    const synthetic = JSON.stringify({
        type: "assistant",
        parent_tool_use_id: null,
        error: "rate_limit",
        message: {
            id: "m9",
            model: "<synthetic>",
            content: [{ type: "text", text: LIMIT_TEXT }],
        },
    });
    const resultOf = (overrides: Record<string, unknown>) =>
        JSON.stringify({ type: "result", subtype: "success", ...overrides });

    it("reads the limit from an error result", () => {
        const event = readStreamLine(
            resultOf({ is_error: true, result: LIMIT_TEXT }),
            NOW
        );

        expect(event).toMatchObject({
            kind: "result",
            usageLimit: {
                resetAt: expect.stringMatching(QUARTER_TO_FOUR),
            },
        });
    });

    it("reads the limit from the CLI's synthetic assistant message", () => {
        expect(readStreamLine(synthetic, NOW)).toMatchObject({
            kind: "assistant",
            usageLimit: { resetAt: expect.any(String) },
        });
    });

    it("leaves an ordinary result and a normal assistant message alone", () => {
        expect(
            readStreamLine(resultOf({ is_error: false, result: "Done" }), NOW)
        ).toMatchObject({ usageLimit: null });
        expect(
            readStreamLine(
                resultOf({ is_error: false, result: LIMIT_TEXT }),
                NOW
            )
        ).toMatchObject({ usageLimit: null });
        expect(
            readStreamLine(
                JSON.stringify({
                    type: "assistant",
                    parent_tool_use_id: null,
                    message: {
                        id: "m1",
                        content: [{ type: "text", text: LIMIT_TEXT }],
                    },
                }),
                NOW
            )
        ).toMatchObject({ usageLimit: null });
    });
});

describe("createTurnCounter and replayed input", () => {
    it("counts no turn for a replay", () => {
        const counter = createTurnCounter();

        counter.observe(
            JSON.stringify({
                type: "user",
                isReplay: true,
                uuid: "u1",
                message: { role: "user", content: [] },
            })
        );

        expect(counter.turns).toBe(0);
    });
});

describe("errors of the CLI in the stream", () => {
    const result = (fields: Record<string, unknown>) =>
        readStreamLine(JSON.stringify({ type: "result", ...fields }));

    it("reads the error of a message and the failure of a result", () => {
        expect(
            readStreamLine(
                JSON.stringify({
                    type: "assistant",
                    error: "server_error",
                    message: { id: "m1" },
                })
            )
        ).toMatchObject({ error: "server_error" });
        expect(result({ subtype: "error_during_execution" })).toMatchObject({
            failure: "error_during_execution",
        });
        expect(result({ subtype: "success", is_error: true })).toMatchObject({
            failure: "unknown",
        });
        expect(result({ subtype: "success" })).toMatchObject({
            failure: null,
        });
        expect(
            result({ subtype: "error_max_turns", is_error: true })
        ).toMatchObject({ failure: null });
    });
});
