import { z } from "zod";
import type { BoardStagesDiff } from "./boardConfigDiff";
import { type ColumnColorChange, columnColorSchema } from "./columnColors";
import type { BoardFlowOverrides } from "./flowSettings";
import {
    BOARD_ROLES,
    type BoardRole,
    INVITABLE_BOARD_ROLES,
    type InvitableBoardRole,
} from "./roles";

export const BOARD_ACTIVITY_RETENTION_DAYS = 180;

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = 60_000;
const DAY_MS = HOURS_PER_DAY * MINUTES_PER_HOUR * MS_PER_MINUTE;

export const BOARD_ACTIVITY_KINDS = [
    "stage_settings",
    "flow_settings",
    "discovery_settings",
    "config_reload",
    "member_invite",
    "member_role",
    "member_remove",
    "credential_save",
    "credential_remove",
    "spec_discard",
    "dispatch_pause",
    "dispatch_resume",
    "cycle_schedule",
    "chat_webhook_save",
    "chat_webhook_remove",
] as const;
export type BoardActivityKind = (typeof BOARD_ACTIVITY_KINDS)[number];

export const CHAT_WEBHOOK_CHANGES = ["created", "replaced", "events"] as const;
export type ChatWebhookChange = (typeof CHAT_WEBHOOK_CHANGES)[number];

export type StageSettingChange =
    | {
          stageKey: string;
          field: "wipLimit";
          before: number | null;
          after: number | null;
      }
    | {
          stageKey: string;
          field: "approvalGate";
          before: boolean;
          after: boolean;
      }
    | ColumnColorChange;

export type FlowSettingChange =
    | {
          field: "maxStageRetries";
          before: number | null;
          after: number | null;
      }
    | {
          field: "autoResolveConflicts";
          before: boolean | null;
          after: boolean | null;
      };

export type BoardActivityMemberStatus = "pending" | "active";

export type BoardActivityDetail =
    | { kind: "stage_settings"; changes: StageSettingChange[] }
    | { kind: "flow_settings"; changes: FlowSettingChange[] }
    | {
          kind: "discovery_settings";
          webSearch: { before: boolean; after: boolean };
      }
    | { kind: "config_reload"; sha: string; stages: BoardStagesDiff }
    | { kind: "member_invite"; login: string; role: InvitableBoardRole }
    | {
          kind: "member_role";
          login: string;
          before: BoardRole;
          after: BoardRole;
      }
    | {
          kind: "member_remove";
          login: string;
          role: BoardRole;
          status: BoardActivityMemberStatus;
      }
    | { kind: "credential_save"; stageKey: string }
    | { kind: "credential_remove"; stageKey: string }
    | { kind: "spec_discard"; slug: string; title: string }
    | { kind: "dispatch_pause"; stoppedRuns: number }
    | { kind: "dispatch_resume" }
    | { kind: "cycle_schedule"; enabled: boolean }
    | { kind: "chat_webhook_save"; change: ChatWebhookChange }
    | { kind: "chat_webhook_remove" };

const MAX_TEXT = 500;
const text = z.string().max(MAX_TEXT);
const nullableInt = z.number().int().nullable();
const nullableBoolean = z.boolean().nullable();
const boardRole = z.enum(BOARD_ROLES);

const stageSettingChangeSchema = z.discriminatedUnion("field", [
    z
        .object({
            stageKey: text,
            field: z.literal("wipLimit"),
            before: nullableInt,
            after: nullableInt,
        })
        .strict(),
    z
        .object({
            stageKey: text,
            field: z.literal("approvalGate"),
            before: z.boolean(),
            after: z.boolean(),
        })
        .strict(),
    z
        .object({
            columnId: text,
            field: z.literal("color"),
            before: columnColorSchema.nullable(),
            after: columnColorSchema.nullable(),
        })
        .strict(),
]);

const flowSettingChangeSchema = z.discriminatedUnion("field", [
    z
        .object({
            field: z.literal("maxStageRetries"),
            before: nullableInt,
            after: nullableInt,
        })
        .strict(),
    z
        .object({
            field: z.literal("autoResolveConflicts"),
            before: nullableBoolean,
            after: nullableBoolean,
        })
        .strict(),
]);

const stageRefSchema = z.object({ key: text, column: text }).strict();

const stagesDiffSchema = z
    .object({
        added: z.array(stageRefSchema),
        removed: z.array(stageRefSchema),
        changed: z.array(
            z
                .object({
                    key: text,
                    column: text,
                    fields: z.array(text),
                })
                .strict()
        ),
        moved: z.boolean(),
    })
    .strict();

/** Each object is `.strict()`: the writer drops a detail with any other field, a secret included, and a stored record that stops matching reads as `null`. */
export const boardActivityDetailSchema = z.discriminatedUnion("kind", [
    z
        .object({
            kind: z.literal("stage_settings"),
            changes: z.array(stageSettingChangeSchema),
        })
        .strict(),
    z
        .object({
            kind: z.literal("flow_settings"),
            changes: z.array(flowSettingChangeSchema),
        })
        .strict(),
    z
        .object({
            kind: z.literal("discovery_settings"),
            webSearch: z
                .object({ before: z.boolean(), after: z.boolean() })
                .strict(),
        })
        .strict(),
    z
        .object({
            kind: z.literal("config_reload"),
            sha: text,
            stages: stagesDiffSchema,
        })
        .strict(),
    z
        .object({
            kind: z.literal("member_invite"),
            login: text,
            role: z.enum(INVITABLE_BOARD_ROLES),
        })
        .strict(),
    z
        .object({
            kind: z.literal("member_role"),
            login: text,
            before: boardRole,
            after: boardRole,
        })
        .strict(),
    z
        .object({
            kind: z.literal("member_remove"),
            login: text,
            role: boardRole,
            status: z.enum(["pending", "active"]),
        })
        .strict(),
    z.object({ kind: z.literal("credential_save"), stageKey: text }).strict(),
    z.object({ kind: z.literal("credential_remove"), stageKey: text }).strict(),
    z
        .object({ kind: z.literal("spec_discard"), slug: text, title: text })
        .strict(),
    z
        .object({
            kind: z.literal("dispatch_pause"),
            stoppedRuns: z.number().int().min(0),
        })
        .strict(),
    z.object({ kind: z.literal("dispatch_resume") }).strict(),
    z
        .object({ kind: z.literal("cycle_schedule"), enabled: z.boolean() })
        .strict(),
    z
        .object({
            kind: z.literal("chat_webhook_save"),
            change: z.enum(CHAT_WEBHOOK_CHANGES),
        })
        .strict(),
    z.object({ kind: z.literal("chat_webhook_remove") }).strict(),
]) as unknown as z.ZodType<BoardActivityDetail>;

type StageSettingValues = { wipLimit: number | null; approvalGate: boolean };

/** A stage missing from either side reads as no limit and no gate. */
export function diffStageSettings(
    before: Record<string, StageSettingValues>,
    after: Record<string, StageSettingValues>
): StageSettingChange[] {
    const changes: StageSettingChange[] = [];
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const stageKey of keys) {
        const was = before[stageKey];
        const now = after[stageKey];
        const wipBefore = was?.wipLimit ?? null;
        const wipAfter = now?.wipLimit ?? null;
        if (wipBefore !== wipAfter) {
            changes.push({
                stageKey,
                field: "wipLimit",
                before: wipBefore,
                after: wipAfter,
            });
        }
        const gateBefore = was?.approvalGate ?? false;
        const gateAfter = now?.approvalGate ?? false;
        if (gateBefore !== gateAfter) {
            changes.push({
                stageKey,
                field: "approvalGate",
                before: gateBefore,
                after: gateAfter,
            });
        }
    }
    return changes;
}

/** `null` on either side is "as board.yml says". */
export function diffFlowOverrides(
    before: BoardFlowOverrides,
    after: BoardFlowOverrides
): FlowSettingChange[] {
    const changes: FlowSettingChange[] = [];
    if (before.maxStageRetries !== after.maxStageRetries) {
        changes.push({
            field: "maxStageRetries",
            before: before.maxStageRetries,
            after: after.maxStageRetries,
        });
    }
    if (before.autoResolveConflicts !== after.autoResolveConflicts) {
        changes.push({
            field: "autoResolveConflicts",
            before: before.autoResolveConflicts,
            after: after.autoResolveConflicts,
        });
    }
    return changes;
}

export function boardActivityExpiresAt(createdAt: Date): Date {
    return new Date(
        createdAt.getTime() + BOARD_ACTIVITY_RETENTION_DAYS * DAY_MS
    );
}
