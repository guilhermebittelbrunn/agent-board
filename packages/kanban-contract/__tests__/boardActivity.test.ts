import { describe, expect, it } from "vitest";
import {
    BOARD_ACTIVITY_KINDS,
    BOARD_ACTIVITY_RETENTION_DAYS,
    type BoardActivityDetail,
    boardActivityDetailSchema,
    boardActivityExpiresAt,
    diffFlowOverrides,
    diffStageSettings,
} from "../src/boardActivity";

const MS_PER_DAY = 86_400_000;
const RETENTION_DAYS = 180;

describe("diffStageSettings", () => {
    it("reports a changed WIP limit with both sides", () => {
        expect(
            diffStageSettings(
                { develop: { wipLimit: 2, approvalGate: false } },
                { develop: { wipLimit: 3, approvalGate: false } }
            )
        ).toEqual([
            { stageKey: "develop", field: "wipLimit", before: 2, after: 3 },
        ]);
    });

    it("reports a changed approval gate", () => {
        expect(
            diffStageSettings(
                { review: { wipLimit: null, approvalGate: false } },
                { review: { wipLimit: null, approvalGate: true } }
            )
        ).toEqual([
            {
                stageKey: "review",
                field: "approvalGate",
                before: false,
                after: true,
            },
        ]);
    });

    it("reads a stage without an entry as no limit and no gate", () => {
        expect(
            diffStageSettings(
                {},
                { develop: { wipLimit: 1, approvalGate: true } }
            )
        ).toEqual([
            { stageKey: "develop", field: "wipLimit", before: null, after: 1 },
            {
                stageKey: "develop",
                field: "approvalGate",
                before: false,
                after: true,
            },
        ]);
        expect(
            diffStageSettings(
                { develop: { wipLimit: null, approvalGate: false } },
                {}
            )
        ).toEqual([]);
    });

    it("returns nothing when nothing changed", () => {
        const same = { develop: { wipLimit: 2, approvalGate: true } };
        expect(diffStageSettings(same, { ...same })).toEqual([]);
    });
});

describe("diffFlowOverrides", () => {
    it("reports an override cleared back to board.yml as null", () => {
        expect(
            diffFlowOverrides(
                { maxStageRetries: 3, autoResolveConflicts: null },
                { maxStageRetries: null, autoResolveConflicts: null }
            )
        ).toEqual([{ field: "maxStageRetries", before: 3, after: null }]);
    });

    it("reports each field that changed and skips the others", () => {
        expect(
            diffFlowOverrides(
                { maxStageRetries: 1, autoResolveConflicts: null },
                { maxStageRetries: 1, autoResolveConflicts: true }
            )
        ).toEqual([
            { field: "autoResolveConflicts", before: null, after: true },
        ]);
    });
});

const VALID_DETAILS: BoardActivityDetail[] = [
    {
        kind: "stage_settings",
        changes: [
            { stageKey: "dev", field: "wipLimit", before: null, after: 2 },
            {
                columnId: "drafts",
                field: "color",
                before: null,
                after: "amber",
            },
        ],
    },
    {
        kind: "flow_settings",
        changes: [{ field: "autoResolveConflicts", before: null, after: true }],
    },
    { kind: "discovery_settings", webSearch: { before: true, after: false } },
    {
        kind: "config_reload",
        sha: "abc1234",
        stages: {
            added: [{ key: "qa", column: "QA" }],
            removed: [],
            changed: [{ key: "dev", column: "Dev", fields: ["model"] }],
            moved: false,
        },
    },
    { kind: "member_invite", login: "ana", role: "operator" },
    { kind: "member_role", login: "ana", before: "viewer", after: "operator" },
    { kind: "member_remove", login: "ana", role: "viewer", status: "pending" },
    { kind: "credential_save", stageKey: "dev" },
    { kind: "credential_remove", stageKey: "dev" },
    { kind: "spec_discard", slug: "login", title: "Login" },
    { kind: "dispatch_pause", stoppedRuns: 3 },
    { kind: "dispatch_resume" },
    { kind: "cycle_schedule", enabled: true },
    { kind: "chat_webhook_save", change: "created" },
    { kind: "chat_webhook_remove" },
];

describe("dispatch_pause", () => {
    it("accepts zero stopped runs", () => {
        expect(
            boardActivityDetailSchema.safeParse({
                kind: "dispatch_pause",
                stoppedRuns: 0,
            }).success
        ).toBe(true);
    });
});

const FRACTIONAL_COUNT = 1.5;

describe("boardActivityDetailSchema", () => {
    it("covers every kind in the sample set", () => {
        expect(VALID_DETAILS.map((detail) => detail.kind).sort()).toEqual(
            [...BOARD_ACTIVITY_KINDS].sort()
        );
    });

    it.each(VALID_DETAILS)("accepts $kind", (detail) => {
        expect(boardActivityDetailSchema.safeParse(detail).success).toBe(true);
    });

    it("refuses a chat webhook detail that carries the URL", () => {
        for (const detail of [
            { kind: "chat_webhook_save", change: "created" },
            { kind: "chat_webhook_remove" },
        ]) {
            expect(
                boardActivityDetailSchema.safeParse({
                    ...detail,
                    url: "https://discord.com/api/webhooks/1/fake",
                }).success
            ).toBe(false);
        }
    });

    it("refuses a field that carries a secret", () => {
        expect(
            boardActivityDetailSchema.safeParse({
                kind: "credential_save",
                stageKey: "dev",
                fireUrl: "https://example.test/fire",
            }).success
        ).toBe(false);
        expect(
            boardActivityDetailSchema.safeParse({
                kind: "credential_save",
                stageKey: "dev",
                token: "secret",
            }).success
        ).toBe(false);
    });

    it("refuses a negative or fractional count of stopped runs", () => {
        for (const stoppedRuns of [-1, FRACTIONAL_COUNT]) {
            expect(
                boardActivityDetailSchema.safeParse({
                    kind: "dispatch_pause",
                    stoppedRuns,
                }).success
            ).toBe(false);
        }
    });

    it("refuses an extra field on the dispatch kinds", () => {
        expect(
            boardActivityDetailSchema.safeParse({
                kind: "dispatch_pause",
                stoppedRuns: 0,
                login: "ana",
            }).success
        ).toBe(false);
        expect(
            boardActivityDetailSchema.safeParse({
                kind: "dispatch_resume",
                stoppedRuns: 0,
            }).success
        ).toBe(false);
    });

    it("refuses an unknown kind", () => {
        expect(
            boardActivityDetailSchema.safeParse({ kind: "other" }).success
        ).toBe(false);
    });
});

describe("boardActivityExpiresAt", () => {
    it("adds the retention window", () => {
        const createdAt = new Date("2026-01-01T00:00:00.000Z");
        const expiresAt = boardActivityExpiresAt(createdAt);
        expect(expiresAt.getTime() - createdAt.getTime()).toBe(
            BOARD_ACTIVITY_RETENTION_DAYS * MS_PER_DAY
        );
        expect(BOARD_ACTIVITY_RETENTION_DAYS).toBe(RETENTION_DAYS);
    });
});
