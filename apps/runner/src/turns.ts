import { readUsageLimit, type UsageLimit } from "./usage-limit.ts";

export type StreamEvent =
    | { kind: "init"; sessionId: string }
    | {
          kind: "assistant";
          messageId: string | null;
          tools: string[];
          usageLimit: UsageLimit | null;
          error: string | null;
      }
    | {
          kind: "result";
          costUsd: number | null;
          maxTurnsReached: boolean;
          usageLimit: UsageLimit | null;
          failure: string | null;
      }
    | { kind: "other" };

/** A result flagged as an error that names no error of its own. */
export const UNKNOWN_CLI_ERROR = "unknown";

const asRecord = (value: unknown): Record<string, unknown> | null =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : null;

function toolNames(message: Record<string, unknown> | null): string[] {
    const content = Array.isArray(message?.content) ? message.content : [];
    return content
        .map(asRecord)
        .filter((block) => block?.type === "tool_use")
        .map((block) => String(block?.name ?? ""));
}

function textOf(message: Record<string, unknown> | null): string {
    const content = Array.isArray(message?.content) ? message.content : [];
    return content
        .map(asRecord)
        .filter((block) => block?.type === "text")
        .map((block) => String(block?.text ?? ""))
        .join("\n");
}

/** The CLI writes its own errors, such as the usage limit, as a synthetic assistant message. */
function syntheticUsageLimit(
    record: Record<string, unknown>,
    message: Record<string, unknown> | null,
    now: Date
): UsageLimit | null {
    const synthetic =
        message?.model === "<synthetic>" || record.error === "rate_limit";
    return synthetic ? readUsageLimit(textOf(message), now) : null;
}

/** The turn limit has its own exit; an API error comes back as `subtype: "success"`. */
function resultFailure(record: Record<string, unknown>): string | null {
    const { subtype } = record;
    if (subtype === "error_max_turns") {
        return null;
    }
    if (typeof subtype === "string" && subtype.startsWith("error_")) {
        return subtype;
    }
    return record.is_error === true ? UNKNOWN_CLI_ERROR : null;
}

function resultEvent(record: Record<string, unknown>, now: Date): StreamEvent {
    return {
        kind: "result",
        costUsd:
            typeof record.total_cost_usd === "number"
                ? record.total_cost_usd
                : null,
        maxTurnsReached: record.subtype === "error_max_turns",
        usageLimit:
            record.is_error === true && typeof record.result === "string"
                ? readUsageLimit(record.result, now)
                : null,
        failure: resultFailure(record),
    };
}

/**
 * One line of `claude -p --output-format stream-json`. Only the main session counts:
 * subagents report with a `parent_tool_use_id`, and the CLI does not count them in its own
 * turn limit either. A line that is not JSON is ignored.
 */
export function readStreamLine(
    line: string,
    now: Date = new Date()
): StreamEvent | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(line);
    } catch {
        return null;
    }
    const record = asRecord(parsed);
    if (record === null) {
        return null;
    }
    if (record.type === "system" && record.subtype === "init") {
        return typeof record.session_id === "string"
            ? { kind: "init", sessionId: record.session_id }
            : { kind: "other" };
    }
    if (record.type === "assistant" && record.parent_tool_use_id == null) {
        const message = asRecord(record.message);
        return {
            kind: "assistant",
            messageId: typeof message?.id === "string" ? message.id : null,
            tools: toolNames(message),
            usageLimit: syntheticUsageLimit(record, message, now),
            error: typeof record.error === "string" ? record.error : null,
        };
    }
    if (record.type === "result") {
        return resultEvent(record, now);
    }
    return { kind: "other" };
}

export type TurnCounter = {
    observe(line: string): StreamEvent | null;
    readonly turns: number;
    readonly sessionId: string | null;
};

/**
 * Counts turns of the main session. The CLI may split one assistant message into several
 * lines (one per content block) with the same message id, so ids are counted once.
 */
export function createTurnCounter(): TurnCounter {
    const seen = new Set<string>();
    let anonymous = 0;
    let sessionId: string | null = null;
    return {
        observe(line) {
            const event = readStreamLine(line);
            if (event?.kind === "init") {
                sessionId = event.sessionId;
            }
            if (event?.kind === "assistant") {
                if (event.messageId === null) {
                    anonymous += 1;
                } else {
                    seen.add(event.messageId);
                }
            }
            return event;
        },
        get turns() {
            return seen.size + anonymous;
        },
        get sessionId() {
            return sessionId;
        },
    };
}
