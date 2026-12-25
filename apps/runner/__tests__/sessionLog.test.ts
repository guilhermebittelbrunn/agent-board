/** biome-ignore-all lint/style/noMagicNumbers: sequence numbers, counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import {
    RUN_SESSION_MAX_EVENTS,
    RUN_SESSION_TEXT_MAX,
    RUN_SESSION_TOOL_DETAIL_MAX,
} from "../src/secret-mask.ts";
import { createSessionLog } from "../src/session-log.ts";

const WORKTREE = "/work/tree";
const NOW = new Date("2026-12-03T13:20:05.120Z");

const assistant = (content: unknown[], parent: string | null = null) =>
    JSON.stringify({
        type: "assistant",
        parent_tool_use_id: parent,
        message: { id: "m1", content },
    });
const toolUse = (name: string, input: unknown = {}) => ({
    type: "tool_use",
    id: "t1",
    name,
    input,
});
const said = (value: string) => ({ type: "text", text: value });

const log = (home?: string) =>
    createSessionLog({ worktreeDir: WORKTREE, home });

describe("createSessionLog", () => {
    it("keeps the main agent's tool calls and text, in order", () => {
        const session = log();
        session.observe(
            assistant([
                said("Vou rodar os testes."),
                toolUse("Bash", { description: "Rodar os testes" }),
            ]),
            NOW
        );

        expect(session.pending()?.events).toEqual([
            {
                seq: 1,
                at: NOW.toISOString(),
                kind: "text",
                text: "Vou rodar os testes.",
            },
            {
                seq: 2,
                at: NOW.toISOString(),
                kind: "tool",
                name: "Bash",
                detail: "Rodar os testes",
                subagent: false,
            },
        ]);
    });

    it("marks a subagent's tool call and drops its text", () => {
        const session = log();
        session.observe(
            assistant(
                [
                    toolUse("Read", { file_path: `${WORKTREE}/src/a.ts` }),
                    said("fala do subagente"),
                ],
                "tool_1"
            ),
            NOW
        );

        expect(session.pending()?.events).toEqual([
            expect.objectContaining({
                kind: "tool",
                name: "Read",
                detail: "src/a.ts",
                subagent: true,
            }),
        ]);
    });

    it("ignores tool results, system and result lines and lines that are not JSON", () => {
        const session = log();
        for (const line of [
            JSON.stringify({
                type: "user",
                message: { content: [{ type: "tool_result", content: "x" }] },
            }),
            JSON.stringify({ type: "system", subtype: "init" }),
            JSON.stringify({ type: "result", subtype: "success" }),
            "not json {",
            "",
        ]) {
            session.observe(line, NOW);
        }

        expect(session.pending()).toBeNull();
    });

    it("masks secrets and the home folder before cutting", () => {
        const session = log("/Users/guilherme");
        const token = `gh${"p"}_${"A1".repeat(20)}`;
        const padding = "x".repeat(RUN_SESSION_TEXT_MAX - 10);
        session.observe(
            assistant([
                said(`${padding} ${token}`),
                toolUse("Bash", {
                    command: `cat /Users/guilherme/a.txt ${token}`,
                }),
            ]),
            NOW
        );

        const serialized = JSON.stringify(session.pending());
        expect(serialized).not.toContain(token);
        expect(serialized).not.toContain("ghp_");
        expect(serialized).not.toContain("/Users/guilherme");
        expect(serialized).toContain("~/a.txt");
    });

    it("cuts text and detail at their limits", () => {
        const session = log();
        session.observe(
            assistant([
                said("a".repeat(RUN_SESSION_TEXT_MAX * 2)),
                toolUse("Bash", {
                    command: "b".repeat(RUN_SESSION_TOOL_DETAIL_MAX * 2),
                }),
            ]),
            NOW
        );

        const [text, tool] = session.pending()?.events ?? [];
        expect(text.kind === "text" && text.text.length).toBe(
            RUN_SESSION_TEXT_MAX
        );
        expect(tool.kind === "tool" && tool.detail.length).toBe(
            RUN_SESSION_TOOL_DETAIL_MAX
        );
    });

    it("confirms what the board kept and keeps the rest", () => {
        const session = log();
        for (let index = 0; index < 5; index++) {
            session.observe(assistant([toolUse("Bash")]), NOW);
        }
        const sent = session.pending();
        if (!sent) {
            throw new Error("expected a batch");
        }

        session.ack(3, sent);

        expect(session.pending()?.events.map((event) => event.seq)).toEqual([
            4, 5,
        ]);
    });

    it("takes the batch as delivered when the board sends no sequence", () => {
        const session = log();
        session.observe(assistant([toolUse("Bash"), toolUse("Read")]), NOW);
        const sent = session.pending();
        if (!sent) {
            throw new Error("expected a batch");
        }

        session.ack(undefined, sent);

        expect(session.pending()).toBeNull();
    });

    it("resends the same events when nothing was confirmed", () => {
        const session = log();
        session.observe(assistant([toolUse("Bash")]), NOW);

        expect(session.pending()).toEqual(session.pending());
        expect(session.pending()?.events).toHaveLength(1);
    });

    it("sends the oldest hundred as pending and the newest hundred as tail", () => {
        const session = log();
        for (let index = 0; index < 150; index++) {
            session.observe(assistant([toolUse("Bash")]), NOW);
        }

        expect(session.pending()?.events[0].seq).toBe(1);
        expect(session.pending()?.events).toHaveLength(100);
        expect(session.tail()?.events[0].seq).toBe(51);
        expect(session.tail()?.events.at(-1)?.seq).toBe(150);
    });

    it("holds at most 600 events, dropping the oldest, and leaves the gap in seq", () => {
        const session = log();
        for (let index = 0; index < RUN_SESSION_MAX_EVENTS + 10; index++) {
            session.observe(assistant([toolUse("Bash")]), NOW);
        }

        expect(session.pending()?.events[0].seq).toBe(11);
        expect(session.tail()?.events.at(-1)?.seq).toBe(
            RUN_SESSION_MAX_EVENTS + 10
        );
    });

    it("keeps pending and tail batches under 64 KiB when the text is multi-byte", () => {
        const session = log();
        for (let index = 0; index < 100; index++) {
            session.observe(assistant([said("漢".repeat(500))]), NOW);
        }
        const size = (batch: { events: unknown[] } | null) =>
            new TextEncoder().encode(JSON.stringify(batch)).length;

        const pending = session.pending();
        const tail = session.tail();

        expect(size(pending)).toBeLessThan(64 * 1024);
        expect(size(tail)).toBeLessThan(64 * 1024);
        expect(pending?.events.length).toBeLessThan(100);
        expect(pending?.events[0].seq).toBe(1);
        expect(tail?.events.at(-1)?.seq).toBe(100);
        expect(tail?.events[0].seq).toBeGreaterThan(1);
    });
});

describe("createSessionLog denials", () => {
    const denied = (id: string, name = "Bash", parent: string | null = null) =>
        JSON.stringify({
            type: "system",
            subtype: "permission_denied",
            tool_name: name,
            tool_use_id: id,
            parent_tool_use_id: parent,
        });
    const useOf = (id: string, name: string, input: unknown) => ({
        type: "tool_use",
        id,
        name,
        input,
    });
    const result = (...ids: string[]) =>
        JSON.stringify({
            type: "result",
            permission_denials: ids.map((id) => ({ tool_use_id: id })),
        });
    const denials = (sessionLog: ReturnType<typeof log>) =>
        (sessionLog.pending()?.events ?? []).filter(
            (event) => event.kind === "denial"
        );

    it("records no denial for complete_stage, whose only refusal asks for a push", () => {
        const sessionLog = log();
        sessionLog.observe(
            assistant([
                {
                    type: "tool_use",
                    id: "t1",
                    name: "mcp__kanban__complete_stage",
                    input: {},
                },
            ]),
            NOW
        );
        sessionLog.observe(
            JSON.stringify({
                type: "result",
                permission_denials: [{ tool_use_id: "t1" }],
            }),
            NOW
        );

        expect(sessionLog.denialCount()).toBe(0);
    });

    it("records the denial with the command, not the description", () => {
        const sessionLog = log("/home/me");
        sessionLog.observe(
            assistant([
                useOf("t1", "Bash", {
                    command: "pnpm e2e",
                    description: "Run the suite",
                }),
            ]),
            NOW
        );
        sessionLog.observe(denied("t1"), NOW);

        expect(denials(sessionLog)).toEqual([
            {
                seq: 2,
                at: NOW.toISOString(),
                kind: "denial",
                name: "Bash",
                detail: "pnpm e2e",
                subagent: false,
                blockedBy: null,
                rules: ["Bash(pnpm e2e)"],
            },
        ]);
        expect(sessionLog.denialCount()).toBe(1);
    });

    it("marks a subagent denial and does not count the result's copy twice", () => {
        const sessionLog = log("/home/me");
        sessionLog.observe(
            assistant([useOf("t1", "Bash", { command: "ls" })], "parent"),
            NOW
        );
        sessionLog.observe(denied("t1", "Bash", "parent"), NOW);
        sessionLog.observe(result("t1"), NOW);

        expect(denials(sessionLog)).toHaveLength(1);
        expect(denials(sessionLog)[0]).toMatchObject({ subagent: true });
        expect(sessionLog.denialCount()).toBe(1);
    });

    it("takes a denial only the result lists when the tool use was seen, and ignores unseen ids", () => {
        const sessionLog = log("/home/me");
        sessionLog.observe(
            assistant([useOf("t1", "Bash", { command: "ls" })]),
            NOW
        );
        sessionLog.observe(result("t1", "from-an-older-session"), NOW);

        expect(denials(sessionLog)).toHaveLength(1);
        expect(sessionLog.denialCount()).toBe(1);
    });

    it("masks a token and gives no rule for it", () => {
        const sessionLog = log("/home/me");
        const token = `gh${"p"}_${"A1".repeat(18)}`;
        sessionLog.observe(
            assistant([useOf("t1", "Bash", { command: `gh auth ${token}` })]),
            NOW
        );
        sessionLog.observe(denied("t1"), NOW);

        const [event] = denials(sessionLog);
        expect(JSON.stringify(event)).not.toContain(token);
        expect(event).toMatchObject({ rules: [] });
    });

    it("classifies with the deny rules once they are set", () => {
        const sessionLog = log("/home/me");
        sessionLog.setDenyRules({
            runner: ["Read(~/.ssh/**)"],
            repository: [],
        });
        sessionLog.observe(
            assistant([useOf("t1", "Read", { file_path: "/home/me/.ssh/id" })]),
            NOW
        );
        sessionLog.observe(denied("t1", "Read"), NOW);

        expect(denials(sessionLog)[0]).toMatchObject({
            detail: "~/.ssh/id",
            blockedBy: "runner",
            rules: [],
        });
    });
});

describe("createSessionLog with a refusal of the verification gate", () => {
    it("does not count it as a denied permission", () => {
        const session = log();
        const name = "mcp__kanban__complete_stage";
        session.observe(
            JSON.stringify({
                type: "assistant",
                message: {
                    content: [{ type: "tool_use", id: "t1", name, input: {} }],
                },
            })
        );
        session.observe(
            JSON.stringify({
                type: "result",
                permission_denials: [{ tool_use_id: "t1", tool_name: name }],
            })
        );

        expect(session.denialCount()).toBe(0);
    });
});

describe("createSessionLog and board comments", () => {
    it("records the comment the session took, masked and cut", () => {
        const session = log();
        const secret = `gh${"p"}_${"E5".repeat(25)}`;

        session.addMessage(
            {
                eventId: "ev1",
                author: { login: "octo" },
                at: NOW.toISOString(),
                text: `${secret} ${"a".repeat(600)}`,
            },
            NOW
        );

        const [event] = session.pending()?.events ?? [];
        expect(event).toMatchObject({
            kind: "message",
            eventId: "ev1",
            author: { login: "octo" },
        });
        const recorded = event?.kind === "message" ? event.text : "";
        expect(recorded.startsWith("*** a")).toBe(true);
        expect(recorded).toHaveLength(500);
    });

    it("records a comment that had only pictures by their names", () => {
        const session = log();

        session.addMessage(
            {
                eventId: "ev1",
                author: { login: "octo" },
                at: NOW.toISOString(),
                text: "",
                attachments: [
                    {
                        id: "f1",
                        name: "tela.png",
                        contentType: "image/png",
                        size: 10,
                    },
                ],
            },
            NOW
        );

        expect(session.pending()?.events[0]).toMatchObject({
            kind: "message",
            text: "tela.png",
        });
    });

    it("leaves the replay of the prompt out", () => {
        const session = log();

        session.observe(
            JSON.stringify({
                type: "user",
                isReplay: true,
                uuid: "u1",
                message: {
                    role: "user",
                    content: [{ type: "text", text: "/analyze" }],
                },
            }),
            NOW
        );

        expect(session.pending()).toBeNull();
    });
});
