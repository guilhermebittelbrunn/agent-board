import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
    backlogAuditMapper,
    toBacklogAuditDTO,
} from "@/(shared)/mappers/backlog-audit.mapper";

const AT = "2026-12-07T12:00:00.000Z";
const at = () => Timestamp.fromDate(new Date(AT));

const row = (overrides: Record<string, unknown> = {}) => ({
    id: "a1",
    boardId: "b1",
    status: "pr_open",
    endReason: "agent",
    branch: "specs/backlog-audit-2026-12-07-a1",
    runId: "r1",
    activeRunId: null,
    requestedBy: { userId: "u1", login: "octo" },
    summary: "## Relatório",
    pullRequest: {
        number: 57,
        url: "https://github.com/o/r/pull/57",
        state: "open",
        openedByBoard: true,
    },
    pullRequestError: null,
    pullRequestCheckedAt: at(),
    createdAt: at(),
    startedAt: at(),
    finishedAt: at(),
    updatedAt: at(),
    deletedAt: null,
    ...overrides,
});

describe("backlogAuditMapper.toDTO", () => {
    it("turns every Timestamp into an ISO string", () => {
        const audit = backlogAuditMapper.toDTO(row());

        expect(audit).toMatchObject({
            id: "a1",
            status: "pr_open",
            createdAt: AT,
            startedAt: AT,
            finishedAt: AT,
            pullRequestCheckedAt: AT,
            deletedAt: null,
        });
    });

    it("reads missing and malformed values as safe defaults", () => {
        const audit = backlogAuditMapper.toDTO(
            row({
                status: "nonsense",
                endReason: "nonsense",
                pullRequest: { number: "7" },
                summary: "",
                startedAt: null,
                finishedAt: undefined,
                pullRequestCheckedAt: undefined,
            })
        );

        expect(audit).toMatchObject({
            status: "failed",
            endReason: null,
            pullRequest: null,
            summary: null,
            startedAt: null,
            finishedAt: null,
            pullRequestCheckedAt: null,
        });
    });

    it("keeps only the fields the app shows in the DTO", () => {
        const dto = toBacklogAuditDTO(backlogAuditMapper.toDTO(row()));

        expect(dto).toEqual({
            id: "a1",
            boardId: "b1",
            status: "pr_open",
            endReason: "agent",
            branch: "specs/backlog-audit-2026-12-07-a1",
            requestedByLogin: "octo",
            summary: "## Relatório",
            pullRequest: {
                number: 57,
                url: "https://github.com/o/r/pull/57",
                state: "open",
                openedByBoard: true,
            },
            pullRequestError: null,
            createdAt: AT,
            startedAt: AT,
            finishedAt: AT,
        });
    });
});
