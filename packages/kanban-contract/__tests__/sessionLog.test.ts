/** biome-ignore-all lint/style/noMagicNumbers: sequence numbers, counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import { RUN_END_REASONS } from "../src/run";
import {
    appendSessionEvents,
    lastToolAction,
    maskSessionSecrets,
    RUN_SESSION_BATCH_MAX,
    RUN_SESSION_MAX_BYTES,
    RUN_SESSION_MAX_EVENTS,
    RUN_SESSION_TEXT_MAX,
    RUN_SESSION_TOOL_DETAIL_MAX,
    type RunSessionEvent,
    runAttempts,
    runnerSessionBatchSchema,
    runSessionEventSchema,
    runSessionExpiresAt,
    type StoredSession,
} from "../src/sessionLog";

const AT = "2026-12-03T13:20:05.120Z";
const alnum = (length: number) => "A1".repeat(length).slice(0, length);

const textEvent = (seq: number, text = "x"): RunSessionEvent => ({
    seq,
    at: AT,
    kind: "text",
    text,
});
const empty: StoredSession = { events: [], lastSeq: 0, droppedCount: 0 };

describe("maskSessionSecrets", () => {
    const secrets: [string, string][] = [
        ["runner token", `kb${"l"}_${alnum(30)}`],
        ["run token", `kb${"r"}_abc123_${alnum(43)}`],
        ["github token", `gh${"p"}_${alnum(36)}`],
        ["github pat", `github${"_pat_"}${alnum(30)}`],
        ["sk key", `sk${"-ant-"}${alnum(30)}`],
        ["aws key", `AK${"IA"}${"ABCDEFGHIJ012345"}`],
        ["google key", `AI${"za"}${alnum(35)}`],
        ["slack token", `xo${"xb"}-${"1234567890-abcdef"}`],
        ["jwt", `ey${"J"}${alnum(12)}.${alnum(12)}.${alnum(12)}`],
    ];

    it.each(secrets)("masks a %s inside a sentence", (_label, secret) => {
        const masked = maskSessionSecrets(`usei ${secret} agora`);
        expect(masked).toBe("usei *** agora");
    });

    it("masks a bearer value and keeps the word", () => {
        expect(maskSessionSecrets(`Authorization: Bearer ${alnum(30)}`)).toBe(
            "Authorization: Bearer ***"
        );
    });

    it("masks the value of an assignment and keeps the name", () => {
        expect(maskSessionSecrets("API_KEY=abcdefgh1234")).toBe("API_KEY=***");
        expect(maskSessionSecrets("url?token=abcdefgh1234&x=1")).toBe(
            "url?token=***&x=1"
        );
        expect(maskSessionSecrets('password: "hunter2hunter2"')).toBe(
            'password: "***"'
        );
    });

    it("masks a private key block to the end of the text", () => {
        const text = `antes -----BEGIN RSA PRIVATE KEY-----\n${alnum(40)}\n-----END RSA PRIVATE KEY-----`;
        expect(maskSessionSecrets(text)).toBe("antes ***");
    });

    it("leaves text without secrets intact", () => {
        const text = "Rodar os testes da api: pnpm --filter api test";
        expect(maskSessionSecrets(text)).toBe(text);
        expect(maskSessionSecrets("token: curto")).toBe("token: curto");
    });

    it("masks an assignment whose name has text before the keyword", () => {
        expect(maskSessionSecrets(`MY-APP_api-key_v2 = ${alnum(40)}`)).toBe(
            "MY-APP_api-key_v2 = ***"
        );
    });

    it("does not stall on a long run of keywords and dashes", () => {
        const text = "token-".repeat(1300);
        expect(maskSessionSecrets(text)).toBe(text);
    });

    it("masks the whole text before any cut", () => {
        const token = `gh${"p"}_${alnum(40)}`;
        const masked = maskSessionSecrets(`${token}`);
        expect(masked.slice(0, 10)).toBe("***");
    });
});

describe("runnerSessionBatchSchema", () => {
    it("refuses seq out of order, an empty batch and one above the limit", () => {
        expect(
            runnerSessionBatchSchema.safeParse({
                events: [textEvent(2), textEvent(1)],
            }).success
        ).toBe(false);
        expect(
            runnerSessionBatchSchema.safeParse({
                events: [textEvent(1), textEvent(1)],
            }).success
        ).toBe(false);
        expect(runnerSessionBatchSchema.safeParse({ events: [] }).success).toBe(
            false
        );
        const tooMany = Array.from(
            { length: RUN_SESSION_BATCH_MAX + 1 },
            (_, index) => textEvent(index + 1)
        );
        expect(
            runnerSessionBatchSchema.safeParse({ events: tooMany }).success
        ).toBe(false);
    });

    it("refuses text and detail above their limits", () => {
        expect(
            runnerSessionBatchSchema.safeParse({
                events: [textEvent(1, "a".repeat(RUN_SESSION_TEXT_MAX + 1))],
            }).success
        ).toBe(false);
        expect(
            runnerSessionBatchSchema.safeParse({
                events: [
                    {
                        seq: 1,
                        at: AT,
                        kind: "tool",
                        name: "Bash",
                        detail: "a".repeat(RUN_SESSION_TOOL_DETAIL_MAX + 1),
                        subagent: false,
                    },
                ],
            }).success
        ).toBe(false);
    });

    it("accepts an ordered batch", () => {
        expect(
            runnerSessionBatchSchema.safeParse({
                events: [textEvent(5), textEvent(9)],
            }).success
        ).toBe(true);
    });
});

describe("appendSessionEvents", () => {
    it("appends in order and tracks lastSeq", () => {
        const result = appendSessionEvents(empty, [textEvent(1), textEvent(2)]);
        expect(result.events.map((event) => event.seq)).toEqual([1, 2]);
        expect(result.lastSeq).toBe(2);
        expect(result.appended).toBe(2);
        expect(result.truncated).toBe(false);
    });

    it("does not duplicate a resent batch", () => {
        const first = appendSessionEvents(empty, [textEvent(1), textEvent(2)]);
        const again = appendSessionEvents(first, [
            textEvent(1),
            textEvent(2),
            textEvent(3),
        ]);
        expect(again.events.map((event) => event.seq)).toEqual([1, 2, 3]);
        expect(again.appended).toBe(1);
        const same = appendSessionEvents(again, [textEvent(2), textEvent(3)]);
        expect(same.events).toHaveLength(3);
        expect(same.appended).toBe(0);
    });

    it("counts a gap in seq as dropped", () => {
        const result = appendSessionEvents(empty, [textEvent(41)]);
        expect(result.droppedCount).toBe(40);
        expect(result.truncated).toBe(true);
        expect(result.lastSeq).toBe(41);
    });

    it("drops the oldest events past the event limit", () => {
        let stored = empty;
        for (let seq = 1; seq <= RUN_SESSION_MAX_EVENTS + 5; seq += 100) {
            const events = Array.from(
                { length: Math.min(100, RUN_SESSION_MAX_EVENTS + 5 - seq + 1) },
                (_, index) => textEvent(seq + index)
            );
            stored = { ...stored, ...appendSessionEvents(stored, events) };
        }
        expect(stored.events).toHaveLength(RUN_SESSION_MAX_EVENTS);
        expect(stored.events[0].seq).toBe(6);
        expect(stored.events.at(-1)?.seq).toBe(RUN_SESSION_MAX_EVENTS + 5);
        expect(stored.droppedCount).toBe(5);
    });

    it("drops the oldest events past the byte limit and marks truncated", () => {
        const big = "世".repeat(RUN_SESSION_TEXT_MAX);
        let stored: StoredSession = empty;
        let truncated = false;
        for (let batch = 0; batch < 6; batch++) {
            const events = Array.from({ length: 100 }, (_, index) =>
                textEvent(batch * 100 + index + 1, big)
            );
            const result = appendSessionEvents(stored, events);
            stored = result;
            truncated = result.truncated;
        }
        const bytes = new TextEncoder().encode(
            JSON.stringify(stored.events)
        ).length;
        expect(bytes).toBeLessThanOrEqual(RUN_SESSION_MAX_BYTES);
        expect(truncated).toBe(true);
        expect(stored.events.at(-1)?.seq).toBe(600);
        expect(stored.droppedCount).toBe(600 - stored.events.length);
    });
});

describe("runAttempts", () => {
    const run = (
        id: string,
        stageKey: string,
        trigger: "drag" | "retry" | "rerun",
        queuedAt: string
    ) => ({ id, stageKey, trigger, queuedAt });

    it("starts at 1, adds one per retry and restarts on another trigger", () => {
        const attempts = runAttempts([
            run("c", "develop", "retry", "2026-12-03T10:02:00.000Z"),
            run("a", "develop", "drag", "2026-12-03T10:00:00.000Z"),
            run("b", "develop", "retry", "2026-12-03T10:01:00.000Z"),
            run("d", "develop", "rerun", "2026-12-03T11:00:00.000Z"),
            run("e", "review", "retry", "2026-12-03T12:00:00.000Z"),
        ]);
        expect(attempts.get("a")).toBe(1);
        expect(attempts.get("b")).toBe(2);
        expect(attempts.get("c")).toBe(3);
        expect(attempts.get("d")).toBe(1);
        expect(attempts.get("e")).toBe(1);
    });
});

describe("runSessionExpiresAt", () => {
    it("is 30 days after creation", () => {
        const created = new Date("2026-12-03T00:00:00.000Z");
        expect(runSessionExpiresAt(created).toISOString()).toBe(
            "2027-01-02T00:00:00.000Z"
        );
    });
});

describe("run end reasons", () => {
    it("is a non-empty list the app labels", () => {
        expect(RUN_END_REASONS.length).toBeGreaterThan(0);
    });
});

describe("lastToolAction", () => {
    const toolEvent = (
        seq: number,
        name: string,
        subagent = false
    ): RunSessionEvent => ({
        seq,
        at: AT,
        kind: "tool",
        name,
        detail: `${name} detail`,
        subagent,
    });

    it("returns the last tool event of a mixed list", () => {
        const events = [
            toolEvent(1, "Read"),
            textEvent(2),
            toolEvent(3, "Bash", true),
            textEvent(4),
        ];
        expect(lastToolAction(events)).toEqual({
            name: "Bash",
            detail: "Bash detail",
            subagent: true,
            at: AT,
        });
    });

    it("returns null without tool events", () => {
        expect(lastToolAction([textEvent(1)])).toBeNull();
        expect(lastToolAction([])).toBeNull();
    });
});

describe("denial event", () => {
    const denial = (overrides: Record<string, unknown> = {}) => ({
        seq: 1,
        at: AT,
        kind: "denial",
        name: "Bash",
        detail: "pnpm e2e",
        subagent: false,
        blockedBy: null,
        rules: ["Bash(pnpm e2e)"],
        ...overrides,
    });
    const parse = (event: unknown) =>
        runnerSessionBatchSchema.safeParse({ events: [event] }).success;

    it("accepts a valid denial", () => {
        expect(parse(denial())).toBe(true);
        expect(parse(denial({ blockedBy: "runner", rules: [] }))).toBe(true);
    });

    it("refuses an unknown blocker, a long rule, too many rules and a rule on a blocked call", () => {
        expect(parse(denial({ blockedBy: "someone" }))).toBe(false);
        expect(parse(denial({ rules: ["x".repeat(501)] }))).toBe(false);
        expect(parse(denial({ rules: new Array(6).fill("Bash(a)") }))).toBe(
            false
        );
        expect(parse(denial({ blockedBy: "repository" }))).toBe(false);
    });

    it("counts the bytes of a denial like any other event", () => {
        const event = denial({ rules: [`Bash(${"a".repeat(400)})`] });
        const stored = appendSessionEvents(empty, [event as RunSessionEvent]);
        expect(stored.events).toHaveLength(1);
        expect(stored.appended).toBe(1);
    });
});

describe("message event of a session", () => {
    const message = {
        seq: 1,
        at: "2026-12-03T13:20:05.120Z",
        kind: "message",
        eventId: "e1",
        author: { login: "octo" },
        text: "troque a ordem",
    };

    it("keeps who sent it and the text", () => {
        expect(runSessionEventSchema.parse(message)).toEqual(message);
    });

    it.each(["eventId", "author", "text"])("needs %s", (field) => {
        expect(
            runSessionEventSchema.safeParse({ ...message, [field]: undefined })
                .success
        ).toBe(false);
    });
});
