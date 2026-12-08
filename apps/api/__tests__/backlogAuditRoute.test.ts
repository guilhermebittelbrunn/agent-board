import {
    BACKLOG_AUDIT_MARKER,
    type BoardRole,
    canTriggerStages,
    canViewBoard,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import type { BacklogAuditRecord } from "@/(shared)/mappers/backlog-audit.mapper";

const {
    access,
    boardState,
    getClientMock,
    readFileMock,
    executorChoiceMock,
    startMock,
    pumpMock,
    findLatestMock,
    findByIdMock,
    getPullRequestMock,
    updatePullRequestMock,
} = vi.hoisted(() => ({
    access: { role: "operator" as string },
    boardState: { source: "specs" as string },
    getClientMock: vi.fn(),
    readFileMock: vi.fn(),
    executorChoiceMock: vi.fn(),
    startMock: vi.fn(),
    pumpMock: vi.fn(),
    findLatestMock: vi.fn(),
    findByIdMock: vi.fn(),
    getPullRequestMock: vi.fn(),
    updatePullRequestMock: vi.fn(),
}));

const BOARD_ID = "b1";
const PR_NUMBER = 57;
const AT = "2026-12-07T12:00:00.000Z";

const checks: Record<string, (role: BoardRole | null) => boolean> = {
    view: canViewBoard,
    trigger: canTriggerStages,
};

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (!checks[capability]?.(access.role as BoardRole)) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: 403 }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: {
                    id: BOARD_ID,
                    repository: { installationId: 1, owner: "o", name: "n" },
                    config: {
                        baseBranch: "main",
                        backlog: { source: boardState.source },
                        specAuthoring: { command: "/spec", runners: ["local"] },
                    },
                },
                boardSync: null,
                profile: { id: "u1" },
                member: { login: "octo" },
                access: {},
            });
        },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => getClientMock(),
}));
vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: () => Promise.resolve(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    pumpBoard: (...args: unknown[]) => pumpMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => executorChoiceMock(...args),
}));
vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-start", () => ({
    startBacklogAudit: (...args: unknown[]) => startMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    fitPullRequestBody: (body: string) => body,
    boardUrlOf: () => null,
    openOrAdopt: vi.fn(),
}));
vi.mock("@/(shared)/repositories/backlog-audit.repository", () => ({
    backlogAuditRepository: {
        findLatestByBoard: (...args: unknown[]) => findLatestMock(...args),
        findById: (...args: unknown[]) => findByIdMock(...args),
        updatePullRequest: (...args: unknown[]) =>
            updatePullRequestMock(...args),
    },
}));

const { GET, POST } = await import(
    "@/app/(routes)/boards/[id]/backlog-audit/route"
);

const context = { params: Promise.resolve({ id: BOARD_ID }) };
const request = () => ({}) as NextRequest;

const record = (
    overrides: Partial<BacklogAuditRecord> = {}
): BacklogAuditRecord => ({
    id: "a1",
    boardId: BOARD_ID,
    status: "queued",
    endReason: null,
    branch: "specs/backlog-audit-2026-12-07-a1",
    runId: "r1",
    activeRunId: "r1",
    requestedBy: { userId: "u1", login: "octo" },
    summary: null,
    pullRequest: null,
    pullRequestError: null,
    pullRequestCheckedAt: null,
    createdAt: AT,
    startedAt: null,
    finishedAt: null,
    updatedAt: AT,
    deletedAt: null,
    ...overrides,
});

const errorCode = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
    for (const mock of [
        getClientMock,
        readFileMock,
        executorChoiceMock,
        startMock,
        pumpMock,
        findLatestMock,
        findByIdMock,
        getPullRequestMock,
        updatePullRequestMock,
    ]) {
        mock.mockReset();
    }
    access.role = "operator";
    boardState.source = "specs";
    getClientMock.mockReturnValue({
        readFile: readFileMock,
        getPullRequest: getPullRequestMock,
    });
    readFileMock.mockResolvedValue({
        content: `# /spec\n${BACKLOG_AUDIT_MARKER}\n`,
        sha: "s",
    });
    executorChoiceMock.mockResolvedValue({ ok: true, executor: "local" });
    findLatestMock.mockResolvedValue(null);
    startMock.mockResolvedValue({ ok: true, audit: record() });
    findByIdMock.mockResolvedValue(record());
});

describe("POST /boards/[id]/backlog-audit", () => {
    it("queues the audit and answers 201 with it", async () => {
        const response = await POST(request(), context);

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const body = (await response.json()) as { data: { id: string } };
        expect(body.data).toMatchObject({
            id: "a1",
            status: "queued",
            requestedByLogin: "octo",
        });
        expect(readFileMock).toHaveBeenCalledWith(
            expect.anything(),
            ".claude/commands/spec.md",
            "main"
        );
        expect(pumpMock).toHaveBeenCalled();
    });

    it("refuses a viewer with 403 before doing anything", async () => {
        access.role = "viewer";

        expect((await POST(request(), context)).status).toBe(
            HTTP_STATUS.FORBIDDEN
        );
        expect(startMock).not.toHaveBeenCalled();
    });

    it("answers 503 when the GitHub App is not configured", async () => {
        getClientMock.mockReturnValue(null);

        const response = await POST(request(), context);

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("GITHUB_APP_NOT_CONFIGURED");
    });

    it("answers 409 for a manual backlog", async () => {
        boardState.source = "manual";

        const response = await POST(request(), context);

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("BOARD_BACKLOG_SOURCE_MANUAL");
    });

    it.each([
        ["a missing command", null],
        ["a command without the marker", { content: "# /spec", sha: "s" }],
    ])("answers 422 for %s, queueing nothing", async (_label, file) => {
        readFileMock.mockResolvedValue(file);

        const response = await POST(request(), context);

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await errorCode(response)).toBe("BACKLOG_AUDIT_KIT_OUTDATED");
        expect(startMock).not.toHaveBeenCalled();
    });

    it("turns a GitHub failure while reading the command into its response", async () => {
        readFileMock.mockRejectedValue(
            new GithubApiError("unavailable", HTTP_STATUS.BAD_GATEWAY)
        );

        expect((await POST(request(), context)).status).toBe(
            HTTP_STATUS.BAD_GATEWAY
        );
        expect(startMock).not.toHaveBeenCalled();
    });

    it("answers 503 without an executor and 409 when the stage is not served, creating nothing", async () => {
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "no_executor",
        });
        const unavailable = await POST(request(), context);
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "stage_not_served",
        });
        const notServed = await POST(request(), context);

        expect(unavailable.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(unavailable)).toBe("RUN_EXECUTOR_UNAVAILABLE");
        expect(notServed.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(notServed)).toBe("RUN_NO_CREDENTIAL_FOR_STAGE");
        expect(startMock).not.toHaveBeenCalled();
    });

    it("answers 409 when an audit is already active", async () => {
        startMock.mockResolvedValue({
            ok: false,
            code: "BACKLOG_AUDIT_ALREADY_ACTIVE",
            status: 409,
        });

        const response = await POST(request(), context);

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await errorCode(response)).toBe("BACKLOG_AUDIT_ALREADY_ACTIVE");
        expect(pumpMock).not.toHaveBeenCalled();
    });

    it("reads a merged pull request first, so it does not hold the next audit", async () => {
        const waiting = record({
            status: "pr_open",
            pullRequest: {
                number: PR_NUMBER,
                url: "https://github.com/o/n/pull/57",
                state: "open",
                openedByBoard: true,
            },
        });
        findLatestMock.mockResolvedValue(waiting);
        getPullRequestMock.mockResolvedValue({
            number: PR_NUMBER,
            state: "merged",
        });

        await POST(request(), context);

        expect(updatePullRequestMock).toHaveBeenCalledWith(
            "a1",
            expect.objectContaining({ status: "finished" })
        );
        expect(startMock).toHaveBeenCalled();
    });
});

describe("GET /boards/[id]/backlog-audit", () => {
    it("answers null when the board never audited", async () => {
        const response = await GET(request(), context);

        expect(await response.json()).toEqual({ data: null });
    });

    it("answers the latest audit as the DTO, without internal fields", async () => {
        findLatestMock.mockResolvedValue(
            record({ status: "finished", summary: "## R" })
        );

        const body = (await (await GET(request(), context)).json()) as {
            data: Record<string, unknown>;
        };

        expect(body.data).toMatchObject({ id: "a1", summary: "## R" });
        expect(body.data).not.toHaveProperty("runId");
        expect(body.data).not.toHaveProperty("requestedBy");
    });

    it("answers the audit as it is when GitHub fails to say about the pull request", async () => {
        findLatestMock.mockResolvedValue(
            record({
                status: "pr_open",
                pullRequest: {
                    number: PR_NUMBER,
                    url: "https://github.com/o/n/pull/57",
                    state: "open",
                    openedByBoard: true,
                },
            })
        );
        getPullRequestMock.mockRejectedValue(
            new GithubApiError("unavailable", HTTP_STATUS.BAD_GATEWAY)
        );

        const response = await GET(request(), context);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(
            ((await response.json()) as { data: { status: string } }).data
                .status
        ).toBe("pr_open");
    });
});
