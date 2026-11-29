import { type BoardConfig, parseBoardConfig } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    BACKLOG_APPROVAL_ERROR,
    planBacklogApproval,
} from "@/(shared)/lib/backlog-approval";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { type CardRecord, cardMapper } from "@/(shared)/mappers/card.mapper";

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data as BoardConfig;
const NOW = new Date("2026-11-28T20:40:00.000Z");
const BY = { userId: "p-owner", login: "octo" };

const card = (overrides: Record<string, unknown> = {}): CardRecord =>
    cardMapper.toDTO({
        id: "b__slack-alerts",
        boardId: "b",
        slug: "slack-alerts",
        spec: {
            path: "specs/features/slack-alerts.md",
            sha: "a1b2c3",
            status: "proposed",
        },
        lane: "tasks",
        ...overrides,
    });

const plan = (record: CardRecord) =>
    planBacklogApproval({ card: record, config, by: BY, order: 3, now: NOW });

describe("planBacklogApproval", () => {
    it("makes the card ready at the given place, approved on the spec version of the last sync", () => {
        expect(plan(card())).toEqual({
            ok: true,
            patch: {
                ready: true,
                order: 3,
                specApproval: {
                    userId: "p-owner",
                    login: "octo",
                    at: NOW,
                    sha: "a1b2c3",
                },
                updatedAt: NOW,
            },
        });
    });

    it("answers 409 with the code of the reason", () => {
        const refused = plan(card({ orphan: true }));

        expect(refused).toEqual({
            ok: false,
            code: "CARD_SPEC_ORPHAN",
            status: 409,
        });
    });

    it("has a code for every refusal reason", () => {
        expect(Object.values(BACKLOG_APPROVAL_ERROR).sort()).toEqual([
            "CARD_NOT_IN_TASKS",
            "CARD_SPEC_ALREADY_APPROVED",
            "CARD_SPEC_DEPENDENCY_MISSING",
            "CARD_SPEC_DEPENDENCY_PENDING",
            "CARD_SPEC_FRONTMATTER_INVALID",
            "CARD_SPEC_ORPHAN",
            "CARD_SPEC_STATUS_BLOCKED",
            "CARD_SPEC_STATUS_NOT_APPROVABLE",
        ]);
    });

    it("refuses with the code of a blocker that a sync added after the card was read", () => {
        const blocked = card({
            blockers: [{ reason: "dependency_missing", slug: "ghost" }],
        });

        expect(plan(blocked)).toMatchObject({
            ok: false,
            code: "CARD_SPEC_DEPENDENCY_MISSING",
        });
    });
});
