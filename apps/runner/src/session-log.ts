import os from "node:os";
import type {
    RunnerLiveMessage,
    RunnerSessionBatch,
    RunSessionEvent,
} from "@repo/kanban-contract";
import { clip, toolDetail } from "./activity.ts";
import {
    blockedBy,
    type DenyRules,
    deniedTarget,
    suggestAllowRules,
} from "./permission-denial.ts";
import { redactHome } from "./report.ts";
import {
    maskSecrets,
    RUN_SESSION_BATCH_MAX,
    RUN_SESSION_MAX_EVENTS,
    RUN_SESSION_TEXT_MAX,
    RUN_SESSION_TOOL_DETAIL_MAX,
    RUN_SESSION_TOOL_NAME_MAX,
} from "./secret-mask.ts";
import { COMPLETE_STAGE_TOOL } from "./unpushed-work.ts";

type Json = Record<string, unknown>;

// The API refuses request bodies above 100 KiB. A heartbeat refused for its size never moves the
// run's last heartbeat, and the board would take a live run for a lost one, so a batch stays well
// under that even when every event carries multi-byte or escaped text.
const BYTES_PER_KIB = 1024;
const BATCH_MAX_KIB = 64;
const BATCH_MAX_BYTES = BATCH_MAX_KIB * BYTES_PER_KIB;
const encoder = new TextEncoder();

function withinBatchBytes(events: RunSessionEvent[]): RunSessionEvent[] {
    const kept: RunSessionEvent[] = [];
    let bytes = 0;
    for (const event of events) {
        bytes += encoder.encode(JSON.stringify(event)).length + 1;
        if (kept.length > 0 && bytes > BATCH_MAX_BYTES) {
            break;
        }
        kept.push(event);
    }
    return kept;
}

const asRecord = (value: unknown): Json | null =>
    value !== null && typeof value === "object" ? (value as Json) : null;

const text = (value: unknown): string =>
    typeof value === "string" ? value : "";

function parse(line: string): Json | null {
    try {
        return asRecord(JSON.parse(line));
    } catch {
        return null;
    }
}

function cutText(value: string, max: number): string {
    const trimmed = value.trim();
    return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

export type SessionLog = {
    /** Reads one line of the session's stream-json; lines that carry nothing to show are ignored. */
    observe(line: string, now?: Date): void;
    /** A board comment the session took. */
    addMessage(message: RunnerLiveMessage, now?: Date): void;
    /** The oldest events the board has not confirmed, up to one batch. */
    pending(): RunnerSessionBatch | null;
    /** The newest unconfirmed events, up to one batch: what the finish sends. */
    tail(): RunnerSessionBatch | null;
    /** `undefined` is a board that predates the session: it takes the batch as delivered. */
    ack(seq: number | undefined, sent: RunnerSessionBatch): void;
    /** Set once the session's permissions are known; denials seen before it are not classified. */
    setDenyRules(rules: DenyRules): void;
    /** Distinct calls refused in this run. */
    denialCount(): number;
};

/** What the trail shows for a comment that had only pictures. */
const attachmentNames = (message: RunnerLiveMessage): string =>
    (message.attachments ?? []).map(({ name }) => name).join(", ");

type ToolUse = { name: string; input: Json; subagent: boolean };

/**
 * Keeps the readable trail of the session for the board: which tools ran and on what, and what
 * the main agent said. Tool results and the subagents' own text stay out. Secrets are masked
 * before the text is cut, and the user's home folder never leaves the machine.
 */
export function createSessionLog(input: {
    worktreeDir: string;
    home?: string;
}): SessionLog {
    let nextSeq = 1;
    let events: RunSessionEvent[] = [];
    const toolUses = new Map<string, ToolUse>();
    const denied = new Set<string>();
    let denyRules: DenyRules = { runner: [], repository: [] };
    const userHome = input.home ?? os.homedir();

    const clean = (value: string): string =>
        maskSecrets(redactHome(value, input.home));

    const push = (event: RunSessionEvent) => {
        events.push(event);
        if (events.length > RUN_SESSION_MAX_EVENTS) {
            events = events.slice(events.length - RUN_SESSION_MAX_EVENTS);
        }
    };

    const toolEvent = (
        item: Json,
        meta: { at: string; subagent: boolean }
    ): RunSessionEvent => ({
        seq: nextSeq++,
        at: meta.at,
        kind: "tool",
        name: text(item.name).slice(0, RUN_SESSION_TOOL_NAME_MAX),
        detail: clip(
            clean(
                toolDetail(
                    text(item.name),
                    asRecord(item.input) ?? {},
                    input.worktreeDir
                )
            ),
            RUN_SESSION_TOOL_DETAIL_MAX
        ),
        subagent: meta.subagent,
    });

    const eventOf = (
        item: Json | null,
        meta: { at: string; subagent: boolean }
    ): RunSessionEvent | null => {
        if (item?.type === "tool_use" && text(item.name) !== "") {
            return toolEvent(item, meta);
        }
        if (item?.type === "text" && !meta.subagent) {
            const said = cutText(clean(text(item.text)), RUN_SESSION_TEXT_MAX);
            return said === ""
                ? null
                : { seq: nextSeq++, at: meta.at, kind: "text", text: said };
        }
        return null;
    };

    const pushDenial = (id: string, fallback: ToolUse | null, at: string) => {
        const use = toolUses.get(id) ?? fallback;
        if (id === "" || denied.has(id) || use === null || use.name === "") {
            return;
        }
        // Always allowed, so its only refusals are the hook asking for a push or for a passing
        // verification: no rule would help.
        if (use.name === COMPLETE_STAGE_TOOL) {
            return;
        }
        denied.add(id);
        const ctx = { worktreeDir: input.worktreeDir, home: userHome };
        const block = blockedBy(use.name, use.input, denyRules, ctx);
        const target =
            use.name === "Bash"
                ? deniedTarget(use.name, use.input)
                : toolDetail(use.name, use.input, input.worktreeDir);
        push({
            seq: nextSeq++,
            at,
            kind: "denial",
            name: use.name.slice(0, RUN_SESSION_TOOL_NAME_MAX),
            detail: clip(clean(target), RUN_SESSION_TOOL_DETAIL_MAX),
            subagent: use.subagent,
            blockedBy: block,
            rules:
                block === null
                    ? suggestAllowRules(use.name, use.input, ctx)
                    : [],
        });
    };

    const observeAssistant = (record: Json, at: string) => {
        const content = asRecord(record.message)?.content;
        if (!Array.isArray(content)) {
            return;
        }
        const meta = { at, subagent: record.parent_tool_use_id != null };
        for (const block of content) {
            const item = asRecord(block);
            if (item?.type === "tool_use" && text(item.id) !== "") {
                toolUses.set(text(item.id), {
                    name: text(item.name),
                    input: asRecord(item.input) ?? {},
                    subagent: meta.subagent,
                });
            }
            const event = eventOf(item, meta);
            if (event !== null) {
                push(event);
            }
        }
    };

    const observeResult = (record: Json, at: string) => {
        if (!Array.isArray(record.permission_denials)) {
            return;
        }
        for (const item of record.permission_denials) {
            const id = text(asRecord(item)?.tool_use_id);
            if (toolUses.has(id)) {
                pushDenial(id, null, at);
            }
        }
    };

    return {
        observe(line, now = new Date()) {
            const record = parse(line);
            if (record === null) {
                return;
            }
            const at = now.toISOString();
            if (record.type === "assistant") {
                observeAssistant(record, at);
            } else if (
                record.type === "system" &&
                record.subtype === "permission_denied"
            ) {
                pushDenial(
                    text(record.tool_use_id),
                    {
                        name: text(record.tool_name),
                        input: asRecord(record.tool_input) ?? {},
                        subagent: record.parent_tool_use_id != null,
                    },
                    at
                );
            } else if (record.type === "result") {
                observeResult(record, at);
            }
        },
        addMessage(message, now = new Date()) {
            push({
                seq: nextSeq++,
                at: now.toISOString(),
                kind: "message",
                eventId: message.eventId,
                author: message.author,
                text: cutText(
                    clean(message.text || attachmentNames(message)),
                    RUN_SESSION_TEXT_MAX
                ),
            });
        },
        setDenyRules(rules) {
            denyRules = rules;
        },
        denialCount() {
            return denied.size;
        },
        pending() {
            return events.length === 0
                ? null
                : {
                      events: withinBatchBytes(
                          events.slice(0, RUN_SESSION_BATCH_MAX)
                      ),
                  };
        },
        tail() {
            return events.length === 0
                ? null
                : {
                      events: withinBatchBytes(
                          events.slice(-RUN_SESSION_BATCH_MAX).reverse()
                      ).reverse(),
                  };
        },
        ack(seq, sent) {
            const confirmed = seq ?? sent.events.at(-1)?.seq ?? 0;
            events = events.filter((event) => event.seq > confirmed);
        },
    };
}
