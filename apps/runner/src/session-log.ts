import type {
    RunnerSessionBatch,
    RunSessionEvent,
} from "@repo/kanban-contract";
import { clip, toolDetail } from "./activity.ts";
import { redactHome } from "./report.ts";
import {
    maskSecrets,
    RUN_SESSION_BATCH_MAX,
    RUN_SESSION_MAX_EVENTS,
    RUN_SESSION_TEXT_MAX,
    RUN_SESSION_TOOL_DETAIL_MAX,
    RUN_SESSION_TOOL_NAME_MAX,
} from "./secret-mask.ts";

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
    /** The oldest events the board has not confirmed, up to one batch. */
    pending(): RunnerSessionBatch | null;
    /** The newest unconfirmed events, up to one batch: what the finish sends. */
    tail(): RunnerSessionBatch | null;
    /** `undefined` is a board that predates the session: it takes the batch as delivered. */
    ack(seq: number | undefined, sent: RunnerSessionBatch): void;
};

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

    return {
        observe(line, now = new Date()) {
            const record = parse(line);
            const content = asRecord(record?.message)?.content;
            if (record?.type !== "assistant" || !Array.isArray(content)) {
                return;
            }
            const meta = {
                at: now.toISOString(),
                subagent: record.parent_tool_use_id != null,
            };
            for (const block of content) {
                const event = eventOf(asRecord(block), meta);
                if (event !== null) {
                    push(event);
                }
            }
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
