import { z } from "zod";
import type { RunTrigger } from "./run";

export const RUN_SESSION_RETENTION_DAYS = 30;
export const RUN_SESSION_MAX_EVENTS = 600;
/** UTF-8 bytes of the stored events: leaves room under Firestore's 1 MiB document even with 4-byte characters. */
export const RUN_SESSION_MAX_BYTES = 700_000;
export const RUN_SESSION_BATCH_MAX = 100;
export const RUN_SESSION_TEXT_MAX = 500;
export const RUN_SESSION_TOOL_DETAIL_MAX = 200;
export const RUN_SESSION_TOOL_NAME_MAX = 100;
export const RUN_SESSION_DENIAL_RULE_MAX = 500;
export const RUN_SESSION_DENIAL_RULES_MAX = 5;
/** GitHub logins end at 39 characters. */
export const RUN_SESSION_LOGIN_MAX = 100;
const EVENT_ID_MAX = 128;
export const RUN_SESSION_DENIAL_BLOCKS = ["runner", "repository"] as const;
export type RunSessionDenialBlock = (typeof RUN_SESSION_DENIAL_BLOCKS)[number];
export const SECRET_MASK = "***";

const DAY_MS = 86_400_000;

export type RunLastAction = {
    name: string;
    detail: string;
    subagent: boolean;
    at: string;
};

export type CardLiveActivity = RunLastAction & {
    cardId: string;
    runId: string;
};

const eventBase = { seq: z.number().int().min(1), at: z.iso.datetime() };

export const runSessionEventSchema = z.discriminatedUnion("kind", [
    z.object({
        ...eventBase,
        kind: z.literal("tool"),
        name: z.string().min(1).max(RUN_SESSION_TOOL_NAME_MAX),
        detail: z.string().max(RUN_SESSION_TOOL_DETAIL_MAX),
        subagent: z.boolean(),
    }),
    z.object({
        ...eventBase,
        kind: z.literal("text"),
        text: z.string().min(1).max(RUN_SESSION_TEXT_MAX),
    }),
    z.object({
        ...eventBase,
        kind: z.literal("message"),
        eventId: z.string().min(1).max(EVENT_ID_MAX),
        author: z.object({ login: z.string().max(RUN_SESSION_LOGIN_MAX) }),
        /** Empty when the comment had only pictures. */
        text: z.string().max(RUN_SESSION_TEXT_MAX),
    }),
    z
        .object({
            ...eventBase,
            kind: z.literal("denial"),
            name: z.string().min(1).max(RUN_SESSION_TOOL_NAME_MAX),
            detail: z.string().max(RUN_SESSION_TOOL_DETAIL_MAX),
            subagent: z.boolean(),
            /** Who refused the call when a deny rule did; `null` is a call no `allow` rule covered. */
            blockedBy: z.enum(RUN_SESSION_DENIAL_BLOCKS).nullable(),
            /** The `allow` rules that let the same call through; empty when blocked or when none is safe to suggest. */
            rules: z
                .array(z.string().min(1).max(RUN_SESSION_DENIAL_RULE_MAX))
                .max(RUN_SESSION_DENIAL_RULES_MAX),
        })
        .refine(
            (event) => event.blockedBy === null || event.rules.length === 0,
            { path: ["rules"], message: "a blocked call has no allow rule" }
        ),
]);
export type RunSessionEvent = z.infer<typeof runSessionEventSchema>;

export function lastToolAction(
    events: RunSessionEvent[]
): RunLastAction | null {
    for (let index = events.length - 1; index >= 0; index--) {
        const event = events[index];
        if (event.kind === "tool") {
            return {
                name: event.name,
                detail: event.detail,
                subagent: event.subagent,
                at: event.at,
            };
        }
    }
    return null;
}

export const runnerSessionBatchSchema = z
    .object({
        events: z
            .array(runSessionEventSchema)
            .min(1)
            .max(RUN_SESSION_BATCH_MAX),
    })
    .superRefine((batch, ctx) => {
        for (let index = 1; index < batch.events.length; index++) {
            if (batch.events[index].seq <= batch.events[index - 1].seq) {
                ctx.addIssue({
                    code: "custom",
                    path: ["events", index, "seq"],
                    message: "seq must increase",
                });
                return;
            }
        }
    });
export type RunnerSessionBatch = z.infer<typeof runnerSessionBatchSchema>;

const SECRET_PATTERNS: readonly RegExp[] = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*/g,
    /kb[lr]_[A-Za-z0-9_-]{8,}/g,
    /gh[pousr]_[A-Za-z0-9]{36,}/g,
    /github_pat_[A-Za-z0-9_]{22,}/g,
    /sk-[A-Za-z0-9_-]{20,}/g,
    /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
    /AIza[A-Za-z0-9_-]{35}/g,
    /xox[abprs]-[A-Za-z0-9-]{10,}/g,
    /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
];
const BEARER = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{20,}/gi;
const ASSIGNED_SECRET =
    /(\b[\w-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)[\w-]*\s*[=:]\s*["']?)[^\s"'&,;]{8,}/gi;

/**
 * Replaces credentials with `***`. Run it on the whole text before cutting it: a cut can leave
 * a token prefix shorter than the pattern's minimum, and that prefix would pass.
 */
export function maskSessionSecrets(text: string): string {
    let masked = text;
    for (const pattern of SECRET_PATTERNS) {
        masked = masked.replace(pattern, SECRET_MASK);
    }
    return masked
        .replace(BEARER, `$1${SECRET_MASK}`)
        .replace(ASSIGNED_SECRET, `$1${SECRET_MASK}`);
}

export function runSessionExpiresAt(createdAt: Date): Date {
    return new Date(createdAt.getTime() + RUN_SESSION_RETENTION_DAYS * DAY_MS);
}

export type StoredSession = {
    events: RunSessionEvent[];
    lastSeq: number;
    droppedCount: number;
};

const encoder = new TextEncoder();
const eventBytes = (event: RunSessionEvent): number =>
    encoder.encode(JSON.stringify(event)).length + 1;

/**
 * Merges a batch into the stored session. Only events after `lastSeq` enter, so a resent batch
 * adds nothing. A gap in `seq` (the runner dropped events it could not send) and the oldest
 * events removed to fit the limits both count in `droppedCount`: the tail is what matters.
 */
export function appendSessionEvents(
    stored: StoredSession,
    incoming: RunSessionEvent[]
): StoredSession & { truncated: boolean; appended: number } {
    const accepted: RunSessionEvent[] = [];
    let previous = stored.lastSeq;
    let dropped = stored.droppedCount;
    for (const event of incoming) {
        if (event.seq <= previous) {
            continue;
        }
        dropped += event.seq - previous - 1;
        accepted.push(event);
        previous = event.seq;
    }

    const events = [...stored.events, ...accepted];
    let bytes = events.reduce((sum, event) => sum + eventBytes(event), 2);
    let cut = 0;
    while (
        events.length - cut > 1 &&
        (events.length - cut > RUN_SESSION_MAX_EVENTS ||
            bytes > RUN_SESSION_MAX_BYTES)
    ) {
        bytes -= eventBytes(events[cut]);
        cut++;
    }

    return {
        events: events.slice(cut),
        lastSeq: previous,
        droppedCount: dropped + cut,
        truncated: dropped + cut > 0,
        appended: accepted.length,
    };
}

/** 1 for the first run of a stage; each `retry` adds one, any other trigger starts over. */
export function runAttempts(
    runs: {
        id: string;
        stageKey: string;
        trigger: RunTrigger;
        queuedAt: string;
    }[]
): Map<string, number> {
    const attempts = new Map<string, number>();
    const lastByStage = new Map<string, number>();
    const ordered = [...runs].sort(
        (left, right) =>
            left.queuedAt.localeCompare(right.queuedAt) ||
            left.id.localeCompare(right.id)
    );
    for (const run of ordered) {
        const attempt =
            run.trigger === "retry"
                ? (lastByStage.get(run.stageKey) ?? 0) + 1
                : 1;
        lastByStage.set(run.stageKey, attempt);
        attempts.set(run.id, attempt);
    }
    return attempts;
}
