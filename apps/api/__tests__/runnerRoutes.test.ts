/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { parseBoardConfig } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    hashRunSecretForTest,
    RUN_SECRET,
    RUN_SECRET_LENGTH,
} from "./agentRunFixtures";
import { firestoreQuotaError } from "./firestoreFixtures";
import {
    HALF_MINUTE_MS,
    isoBefore,
    NOW,
    runFixture,
    runnerFixture,
    SECOND_MS,
} from "./runnerFixtures";

const {
    findWithTokenMock,
    touchMock,
    registerWithCodeMock,
    claimNextMock,
    recordTurnsMock,
    recordVerifyGateMock,
    finishRunMock,
    findBoardMock,
    appendAgentEventMock,
    listPendingCommentsMock,
    tickMock,
    moveClocksMock,
    findRunMock,
    onCycleResultMock,
} = vi.hoisted(() => ({
    findRunMock: vi.fn(),
    onCycleResultMock: vi.fn(),
    recordVerifyGateMock: vi.fn(),
    findWithTokenMock: vi.fn(),
    touchMock: vi.fn(),
    registerWithCodeMock: vi.fn(),
    claimNextMock: vi.fn(),
    recordTurnsMock: vi.fn(),
    finishRunMock: vi.fn(),
    findBoardMock: vi.fn(),
    appendAgentEventMock: vi.fn(),
    listPendingCommentsMock: vi.fn(),
    tickMock: vi.fn(),
    moveClocksMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/orchestrator/board-clock", () => ({
    moveClocksAfterResponse: (...args: unknown[]) => moveClocksMock(...args),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {},
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {},
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        findById: vi.fn(),
        listByBoard: vi.fn(),
        addProposal: vi.fn(),
        updateProposal: vi.fn(),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: (...args: unknown[]) => tickMock(...args),
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findById: (...args: unknown[]) => findRunMock(...args),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/cycle-integration", () => ({
    onCycleWorkResult: (...args: unknown[]) => onCycleResultMock(...args),
}));

vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        findWithToken: (...args: unknown[]) => findWithTokenMock(...args),
        touch: (...args: unknown[]) => touchMock(...args),
        registerWithCode: (...args: unknown[]) => registerWithCodeMock(...args),
        claimNext: (...args: unknown[]) => claimNextMock(...args),
        recordTurns: (...args: unknown[]) => recordTurnsMock(...args),
        finishRun: (...args: unknown[]) => finishRunMock(...args),
        recordVerifyGate: (...args: unknown[]) => recordVerifyGateMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findById: (...args: unknown[]) => findBoardMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        appendAgentEvent: (...args: unknown[]) => appendAgentEventMock(...args),
        listPendingComments: (...args: unknown[]) =>
            listPendingCommentsMock(...args),
    },
}));

const { POST: REGISTER } = await import("@/app/(routes)/runner/register/route");
const { POST: CLAIM } = await import("@/app/(routes)/runner/claim/route");
const { POST: HEARTBEAT } = await import(
    "@/app/(routes)/runner/runs/[runId]/heartbeat/route"
);
const { POST: FINISH } = await import(
    "@/app/(routes)/runner/runs/[runId]/finish/route"
);

const { POST: CYCLE } = await import(
    "@/app/(routes)/runner/runs/[runId]/cycle/route"
);

const HEARTBEAT_TURNS = 3;
const TOKEN = `kbl_runnerA_${RUN_SECRET}`;
const RUNNER_TOKEN_SHAPE = /^kbl_runnerA_[A-Za-z0-9_-]{43}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;

function request(
    body: unknown = {},
    authorization: string | null = `Bearer ${TOKEN}`
) {
    const headers = new Headers({ "content-type": "application/json" });
    if (authorization !== null) {
        headers.set("authorization", authorization);
    }
    const text = JSON.stringify(body);
    return {
        method: "POST",
        url: "http://localhost:3002/runner/claim",
        headers,
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(text),
        body: null,
    } as unknown as NextRequest;
}

const runParams = (runId = "run1") => ({ params: Promise.resolve({ runId }) });

async function errorCode(response: Response): Promise<string> {
    return ((await response.json()) as { error: { code: string } }).error.code;
}

beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    for (const mock of [
        findWithTokenMock,
        touchMock,
        registerWithCodeMock,
        claimNextMock,
        recordTurnsMock,
        recordVerifyGateMock,
        finishRunMock,
        findBoardMock,
        appendAgentEventMock,
        listPendingCommentsMock,
        tickMock,
        moveClocksMock,
        findRunMock,
        onCycleResultMock,
    ]) {
        mock.mockReset();
    }
    findWithTokenMock.mockResolvedValue({
        runner: runnerFixture(),
        tokenHash: hashRunSecretForTest(RUN_SECRET),
    });
    findBoardMock.mockResolvedValue({
        id: "agent-board-demo--sample-app",
        repository: { owner: "agent-board-demo", name: "sample-app" },
        config,
    });
});

describe("POST /runner/register", () => {
    it("refuses an unknown, expired or used code with one answer", async () => {
        registerWithCodeMock.mockResolvedValue({ ok: false });

        const response = await REGISTER(
            request({ code: "KQ7M-4XPD", name: "macbook" }, null)
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("RUNNER_CODE_INVALID");
    });

    it("hands the token out once and gives the repository only the hash", async () => {
        registerWithCodeMock.mockImplementation(
            (registration: {
                codeHash: string;
                mint: (id: string) => { token: string; tokenHash: string };
            }) => {
                const minted = registration.mint("runnerA");
                return Promise.resolve({
                    ok: true,
                    runner: runnerFixture(),
                    token: minted.token,
                    stored: minted.tokenHash,
                });
            }
        );

        const response = await REGISTER(
            request({ code: "kq7m-4xpd", name: "macbook" }, null)
        );
        const body = (await response.json()) as {
            data: { runnerId: string; token: string };
        };

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(body.data.token).toMatch(RUNNER_TOKEN_SHAPE);
        const [input] = registerWithCodeMock.mock.calls[0] as [
            { codeHash: string },
        ];
        expect(input.codeHash).toMatch(SHA256_HEX);
        expect(input.codeHash).not.toContain("KQ7M4XPD");
    });
});

describe("runner guard", () => {
    it("refuses a call without a token, before reading anything", async () => {
        const response = await CLAIM(request({}, null));

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
        expect(await errorCode(response)).toBe("RUNNER_TOKEN_INVALID");
        expect(claimNextMock).not.toHaveBeenCalled();
        expect(findWithTokenMock).not.toHaveBeenCalled();
    });

    it("refuses a run token where a runner token is expected", async () => {
        const response = await CLAIM(
            request({}, `Bearer kbr_run1_${RUN_SECRET}`)
        );

        expect(await errorCode(response)).toBe("RUNNER_TOKEN_INVALID");
        expect(claimNextMock).not.toHaveBeenCalled();
    });

    it("refuses a wrong secret like a missing runner", async () => {
        findWithTokenMock.mockResolvedValue({
            runner: runnerFixture(),
            tokenHash: hashRunSecretForTest("B".repeat(RUN_SECRET_LENGTH)),
        });

        const response = await HEARTBEAT(request({ turns: 1 }), runParams());

        expect(await errorCode(response)).toBe("RUNNER_TOKEN_INVALID");
        expect(recordTurnsMock).not.toHaveBeenCalled();
    });

    it("tells a revoked runner it was revoked", async () => {
        findWithTokenMock.mockResolvedValue({
            runner: runnerFixture({ deletedAt: isoBefore(SECOND_MS) }),
            tokenHash: hashRunSecretForTest(RUN_SECRET),
        });

        const response = await HEARTBEAT(request({ turns: 1 }), runParams());

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(await errorCode(response)).toBe("RUNNER_REVOKED");
        expect(recordTurnsMock).not.toHaveBeenCalled();
    });

    it("writes the last contact only every 30 s", async () => {
        recordTurnsMock.mockResolvedValue({ ok: true, run: runFixture() });

        await HEARTBEAT(request({ turns: 1 }), runParams());
        expect(touchMock).not.toHaveBeenCalled();

        findWithTokenMock.mockResolvedValue({
            runner: runnerFixture({ lastSeenAt: isoBefore(HALF_MINUTE_MS) }),
            tokenHash: hashRunSecretForTest(RUN_SECRET),
        });
        await HEARTBEAT(request({ turns: 1 }), runParams());
        expect(touchMock).toHaveBeenCalledWith("runnerA", NOW);
    });

    it("answers 503 FIRESTORE_QUOTA_EXCEEDED when the runner read runs out of quota", async () => {
        findWithTokenMock.mockRejectedValue(firestoreQuotaError());

        const response = await HEARTBEAT(request({ turns: 1 }), runParams());

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: "FIRESTORE_QUOTA_EXCEEDED" },
        });
    });
});

const REPORTED_SLOTS = 3;
const TOO_MANY_SLOTS = 5;

describe("POST /runner/claim", () => {
    it("answers job: null when there is nothing to run or the runner is busy", async () => {
        claimNextMock.mockResolvedValue({ run: null, userId: "u1" });

        const response = await CLAIM(request());

        expect(await response.json()).toEqual({ data: { job: null } });
    });

    it("leaves the token check to the claim transaction, without reading the runner before", async () => {
        claimNextMock.mockResolvedValue({ run: null, userId: "u1" });

        await CLAIM(request());

        expect(findWithTokenMock).not.toHaveBeenCalled();
        expect(touchMock).not.toHaveBeenCalled();
        const [credential] = claimNextMock.mock.calls[0] as [
            {
                runnerId: string;
                matches: (tokenHash: string | null) => boolean;
            },
        ];
        expect(credential.runnerId).toBe("runnerA");
        expect(credential.matches(hashRunSecretForTest(RUN_SECRET))).toBe(true);
        expect(
            credential.matches(
                hashRunSecretForTest("B".repeat(RUN_SECRET_LENGTH))
            )
        ).toBe(false);
        expect(credential.matches(null)).toBe(false);
    });

    it("passes the version and kinds the runner reports; an empty body reads as a card-only runner", async () => {
        claimNextMock.mockResolvedValue({ run: null, userId: "u1" });

        await CLAIM(
            request({ version: "abc1234", kinds: ["card", "discovery"] })
        );
        await CLAIM(request());

        expect(claimNextMock.mock.calls[0]?.[3]).toEqual({
            version: "abc1234",
            kinds: ["card", "discovery"],
            health: null,
            slots: 1,
            verifies: false,
            liveMessages: false,
        });
        expect(claimNextMock.mock.calls[1]?.[3]).toEqual({
            version: null,
            kinds: ["card"],
            health: null,
            slots: 1,
            verifies: false,
            liveMessages: false,
        });
    });

    it("passes the slots the runner reports and refuses a number outside 1 to 4", async () => {
        claimNextMock.mockResolvedValue({ run: null, userId: "u1" });

        await CLAIM(request({ slots: REPORTED_SLOTS }));
        expect(claimNextMock.mock.calls[0]?.[3]).toMatchObject({
            slots: REPORTED_SLOTS,
        });

        const response = await CLAIM(request({ slots: TOO_MANY_SLOTS }));
        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
    });

    it("passes the health report along, and treats a malformed one as absent instead of refusing the poll", async () => {
        claimNextMock.mockResolvedValue({ run: null, userId: "u1" });
        const health = {
            claude: { installed: true, version: "2.1.321" },
            login: {
                status: "valid",
                kind: "long_lived_token",
                expiresAt: null,
            },
            git: { installed: true, version: "git" },
            gh: { installed: true, authenticated: true },
            node: { version: "v22" },
        };

        const ok = await CLAIM(request({ health }));
        const bad = await CLAIM(request({ health: { claude: "yes" } }));

        expect(ok.status).toBe(HTTP_STATUS.OK);
        expect(claimNextMock.mock.calls[0]?.[3].health).toEqual(health);
        expect(bad.status).toBe(HTTP_STATUS.OK);
        expect(claimNextMock.mock.calls[1]?.[3].health).toBeNull();
    });

    it("answers 400 VALIDATION_FAILED for a kind the board does not know", async () => {
        const response = await CLAIM(request({ kinds: ["deploy"] }));

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        expect(claimNextMock).not.toHaveBeenCalled();
    });

    it("answers 401 RUNNER_TOKEN_INVALID when the transaction refuses the secret", async () => {
        claimNextMock.mockResolvedValue({ refused: "RUNNER_TOKEN_INVALID" });

        const response = await CLAIM(request());

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
        expect(await errorCode(response)).toBe("RUNNER_TOKEN_INVALID");
    });

    it("answers 401 RUNNER_REVOKED for a revoked runner", async () => {
        claimNextMock.mockResolvedValue({ refused: "RUNNER_REVOKED" });

        const response = await CLAIM(request());

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(await errorCode(response)).toBe("RUNNER_REVOKED");
    });

    it("answers 503 FIRESTORE_QUOTA_EXCEEDED when the claim runs out of quota", async () => {
        claimNextMock.mockRejectedValue(firestoreQuotaError());

        const response = await CLAIM(request());

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("FIRESTORE_QUOTA_EXCEEDED");
    });

    it("hands over the job with the repository, install and the run token", async () => {
        claimNextMock.mockResolvedValue({
            run: runFixture({ runnerId: "runnerA" }),
            token: `kbr_run1_${RUN_SECRET}`,
        });

        const response = await CLAIM(request());
        const { data } = (await response.json()) as {
            data: { job: Record<string, unknown> };
        };

        expect(data.job).toMatchObject({
            runId: "run1",
            command: "/analyze",
            branch: "feat/search-cards",
            repository: {
                owner: "agent-board-demo",
                name: "sample-app",
                baseBranch: config?.baseBranch,
            },
            runToken: `kbr_run1_${RUN_SECRET}`,
        });
        expect(JSON.stringify(data)).not.toContain(TOKEN);
        expect(data.job).toMatchObject({ kind: "card", discovery: null });
    });

    it("hands a discovery over with the discovery id as the target and no slug", async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        vi.mocked(discoveryRepository.findById).mockResolvedValue({
            id: "d1",
            sources: ["code", "backlog"],
        } as never);
        claimNextMock.mockResolvedValue({
            run: runFixture({
                runnerId: "runnerA",
                kind: "discovery",
                discoveryId: "d1",
                cardId: "",
                slug: "",
                stageKey: "spec",
                command: "/spec",
                branch: "discovery/d1",
            }),
            token: `kbr_run1_${RUN_SECRET}`,
        });

        const response = await CLAIM(request());
        const { data } = (await response.json()) as {
            data: { job: Record<string, unknown> };
        };

        expect(data.job).toMatchObject({
            kind: "discovery",
            cardId: "d1",
            slug: "",
            command: "/spec",
            discovery: { webSearch: false },
        });
    });

    it("tells the runner web search is on only when the discovery asked for it", async () => {
        const { discoveryRepository } = await import(
            "@/(shared)/repositories/discovery.repository"
        );
        vi.mocked(discoveryRepository.findById).mockResolvedValue({
            id: "d1",
            sources: ["code", "web"],
        } as never);
        claimNextMock.mockResolvedValue({
            run: runFixture({
                runnerId: "runnerA",
                kind: "discovery",
                discoveryId: "d1",
                cardId: "",
                slug: "",
            }),
            token: `kbr_run1_${RUN_SECRET}`,
        });

        const response = await CLAIM(request());
        const { data } = (await response.json()) as {
            data: { job: { discovery: { webSearch: boolean } } };
        };

        expect(data.job.discovery.webSearch).toBe(true);
    });
});

describe("POST /runner/runs/[runId]/heartbeat", () => {
    it("refuses a run another runner claimed", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: false,
            code: "RUNNER_RUN_MISMATCH",
        });

        const response = await HEARTBEAT(request({ turns: 3 }), runParams());

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await errorCode(response)).toBe("RUNNER_RUN_MISMATCH");
    });

    it("answers active: false for a run stopped on the board", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture({ active: false, status: "stopped" }),
        });

        const response = await HEARTBEAT(request({ turns: 3 }), runParams());

        expect(await response.json()).toEqual({ data: { active: false } });
    });

    it("passes the session batch on and answers the last sequence kept", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture(),
            sessionSeq: 2,
        });
        const session = {
            events: [
                {
                    seq: 1,
                    at: "2026-11-26T10:00:00.000Z",
                    kind: "text",
                    text: "ok",
                },
                {
                    seq: 2,
                    at: "2026-11-26T10:00:01.000Z",
                    kind: "tool",
                    name: "Bash",
                    detail: "",
                    subagent: false,
                },
            ],
        };

        const response = await HEARTBEAT(
            request({ turns: HEARTBEAT_TURNS, session }),
            runParams()
        );

        expect(await response.json()).toEqual({
            data: { active: true, sessionSeq: 2 },
        });
        expect(recordTurnsMock).toHaveBeenCalledWith(
            expect.anything(),
            "run1",
            { turns: HEARTBEAT_TURNS, session },
            expect.any(Date)
        );
    });

    it("keeps answering when the session batch is malformed", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture({ active: false, status: "stopped" }),
            sessionSeq: null,
        });

        const response = await HEARTBEAT(
            request({
                turns: HEARTBEAT_TURNS,
                session: { events: [{ seq: 0 }] },
            }),
            runParams()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({ data: { active: false } });
        expect(recordTurnsMock.mock.calls[0][2].session).toBeUndefined();
    });

    it("passes the denial count and ignores an invalid one", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture(),
            sessionSeq: null,
        });

        await HEARTBEAT(
            request({ turns: HEARTBEAT_TURNS, permissionDenials: 3 }),
            runParams()
        );
        await HEARTBEAT(
            request({ turns: HEARTBEAT_TURNS, permissionDenials: -2 }),
            runParams()
        );

        expect(recordTurnsMock.mock.calls[0][2].permissionDenials).toBe(3);
        expect(
            recordTurnsMock.mock.calls[1][2].permissionDenials
        ).toBeUndefined();
    });

    it("offers the waiting comments of a live run and takes the confirmations", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture({ pendingMessages: ["ev1"] }),
        });
        listPendingCommentsMock.mockResolvedValue([
            {
                id: "ev1",
                type: "comment",
                author: { kind: "person", userId: "u1", login: "octo" },
                createdAt: "2026-11-26T09:59:00.000Z",
                markdown: "Rode só os testes do runner.",
                attachments: [],
            },
        ]);

        const response = await HEARTBEAT(
            request({ turns: HEARTBEAT_TURNS, delivered: ["ev0"] }),
            runParams()
        );

        expect(await response.json()).toEqual({
            data: {
                active: true,
                messages: [
                    {
                        eventId: "ev1",
                        author: { login: "octo" },
                        at: "2026-11-26T09:59:00.000Z",
                        text: "Rode só os testes do runner.",
                    },
                ],
            },
        });
        expect(listPendingCommentsMock).toHaveBeenCalledWith("run1", ["ev1"]);
        expect(recordTurnsMock.mock.calls[0][2].delivered).toEqual(["ev0"]);
    });

    it("offers nothing on a closed run, and reads no comment", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture({ active: false, pendingMessages: ["ev1"] }),
        });

        const response = await HEARTBEAT(
            request({ turns: HEARTBEAT_TURNS, delivered: "not a list" }),
            runParams()
        );

        expect(await response.json()).toEqual({ data: { active: false } });
        expect(listPendingCommentsMock).not.toHaveBeenCalled();
        expect(recordTurnsMock.mock.calls[0][2].delivered).toBeUndefined();
    });

    it("refuses negative turns", async () => {
        const response = await HEARTBEAT(request({ turns: -1 }), runParams());

        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
        expect(recordTurnsMock).not.toHaveBeenCalled();
    });
});

describe("POST /runner/runs/[runId]/finish", () => {
    const finish = { turns: 84, durationMs: 720_000, exit: "exited" };

    it("passes the session tail to the repository", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        const session = {
            events: [
                {
                    seq: 7,
                    at: "2026-11-26T10:00:00.000Z",
                    kind: "text",
                    text: "fim",
                },
            ],
        };

        await FINISH(request({ ...finish, session }), runParams());

        expect(finishRunMock.mock.calls[0][2]).toEqual({
            turns: 84,
            sandboxed: null,
            sessionId: null,
            worktreeKept: false,
            exit: "exited",
            session,
        });
    });

    it("passes the session id and whether the worktree was kept", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        await FINISH(
            request({
                ...finish,
                exit: "turn_limit",
                sessionId: "sess-1",
                worktreeKept: true,
            }),
            runParams()
        );

        expect(finishRunMock.mock.calls.at(-1)?.[2]).toMatchObject({
            sessionId: "sess-1",
            worktreeKept: true,
        });
    });

    it("writes one timeline note, and none for a repeated finish", async () => {
        finishRunMock.mockResolvedValueOnce({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        finishRunMock.mockResolvedValueOnce({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: false,
        });

        const first = await FINISH(request(finish), runParams());
        const second = await FINISH(request(finish), runParams());

        expect(await first.json()).toEqual({ data: { recorded: true } });
        expect(await second.json()).toEqual({ data: { recorded: false } });
        expect(appendAgentEventMock).toHaveBeenCalledTimes(1);
        const [, write] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string; runId: string; type: string },
        ];
        expect(write.type).toBe("update");
        expect(write.runId).toBe("run1");
        expect(write.markdown).toContain("terminou em 12 min · 84 turnos");
    });

    it("passes the denial count and cites it on the timeline note only above zero", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        const noteOf = (call: number) =>
            (
                appendAgentEventMock.mock.calls[call] as [
                    unknown,
                    { markdown: string },
                ]
            )[1].markdown;
        const before = appendAgentEventMock.mock.calls.length;

        await FINISH(request({ ...finish, permissionDenials: 5 }), runParams());
        await FINISH(request({ ...finish, permissionDenials: 1 }), runParams());
        await FINISH(request(finish), runParams());

        const calls = finishRunMock.mock.calls.slice(-3);
        expect(calls[0][2].permissionDenials).toBe(5);
        expect(calls[2][2].permissionDenials).toBeUndefined();
        expect(noteOf(before)).toContain("5 permissões negadas nesta execução");
        expect(noteOf(before + 1)).toContain(
            "1 permissão negada nesta execução"
        );
        expect(noteOf(before + 2)).not.toContain("negada");
    });

    it("accepts the usage limit exit and notes it on the timeline", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });

        const response = await FINISH(
            request({ ...finish, exit: "usage_limited" }),
            runParams()
        );

        expect(await response.json()).toEqual({ data: { recorded: true } });
        const [, write] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string },
        ];
        expect(write.markdown).toContain(
            "Encerrada no limite de uso do Claude."
        );
    });

    it("records whether the session ran in the sandbox and says so on the timeline", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });

        await FINISH(request({ ...finish, sandboxed: true }), runParams());

        const [, , write] = finishRunMock.mock.calls[0] as [
            unknown,
            unknown,
            { sandboxed: boolean | null },
        ];
        expect(write.sandboxed).toBe(true);
        const [, event] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string },
        ];
        expect(event.markdown).toContain("Sessão com sandbox.");
    });

    it("records null and asks for an update when a board with sandbox hears nothing from the runner", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        findBoardMock.mockResolvedValue({
            id: "agent-board-demo--sample-app",
            repository: { owner: "agent-board-demo", name: "sample-app" },
            config: {
                ...config,
                sandbox: { enabled: true, allowedDomains: [] },
            },
        });

        await FINISH(request(finish), runParams());

        const [, , write] = finishRunMock.mock.calls[0] as [
            unknown,
            unknown,
            { sandboxed: boolean | null },
        ];
        expect(write.sandboxed).toBeNull();
        const [, event] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string },
        ];
        expect(event.markdown).toContain("atualize o runner");
    });

    it("notes a stage the runner refused for lack of sandbox", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });

        const response = await FINISH(
            request({ ...finish, exit: "sandbox_unavailable" }),
            runParams()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        const [, event] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string },
        ];
        expect(event.markdown).toContain(
            "a máquina não roda o sandbox que o board pede."
        );
    });

    it("does not ask for an update when a current runner refuses the stage before any session", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        findBoardMock.mockResolvedValue({
            id: "agent-board-demo--sample-app",
            repository: { owner: "agent-board-demo", name: "sample-app" },
            config: {
                ...config,
                sandbox: { enabled: true, allowedDomains: [] },
            },
        });

        await FINISH(
            request({
                turns: 0,
                durationMs: 1000,
                exit: "sandbox_unavailable",
            }),
            runParams()
        );

        const [, event] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string },
        ];
        expect(event.markdown).toContain(
            "Recusada pelo runner: a máquina não roda o sandbox que o board pede."
        );
        expect(event.markdown).not.toContain("atualize o runner");
        expect(event.markdown).not.toContain("Sessão com sandbox.");
        expect(event.markdown).not.toContain("Sessão sem sandbox.");
    });

    it("skips reading the board when the runner already said whether it sandboxed", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });

        await FINISH(request({ ...finish, sandboxed: false }), runParams());

        expect(findBoardMock).not.toHaveBeenCalled();
        const [, event] = appendAgentEventMock.mock.calls[0] as [
            unknown,
            { markdown: string },
        ];
        expect(event.markdown).toContain("Sessão sem sandbox.");
    });

    it("writes no timeline note for a discovery run, which has no card", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({
                runnerId: "runnerA",
                kind: "discovery",
                discoveryId: "d1",
                cardId: "",
            }),
            recorded: true,
        });

        const response = await FINISH(request(finish), runParams());

        expect(await response.json()).toEqual({ data: { recorded: true } });
        expect(appendAgentEventMock).not.toHaveBeenCalled();
    });

    it("keeps the finish of a runner that lost its run off the card timeline", async () => {
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({
                runnerId: "runnerA",
                active: false,
                status: "finished",
                outcome: "failed",
                endReason: "runner_lost",
            }),
            recorded: true,
        });

        const response = await FINISH(
            request({ ...finish, exit: "stopped" }),
            runParams()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({ data: { recorded: true } });
        expect(appendAgentEventMock).not.toHaveBeenCalled();
    });

    it("closes a cycle run that hit its deadline, and only that", async () => {
        const cycleRun = runFixture({ runnerId: "runnerA", cycleId: "c1" });
        finishRunMock.mockResolvedValue({
            ok: true,
            run: cycleRun,
            recorded: true,
        });

        await FINISH(request({ ...finish, exit: "deadline" }), runParams());
        expect(tickMock).toHaveBeenCalledTimes(1);

        await FINISH(request(finish), runParams());
        finishRunMock.mockResolvedValue({
            ok: true,
            run: runFixture({ runnerId: "runnerA" }),
            recorded: true,
        });
        await FINISH(request({ ...finish, exit: "deadline" }), runParams());
        expect(tickMock).toHaveBeenCalledTimes(1);
    });

    it("refuses a run this runner did not claim", async () => {
        finishRunMock.mockResolvedValue({
            ok: false,
            code: "RUNNER_RUN_MISMATCH",
        });

        const response = await FINISH(request(finish), runParams("run9"));

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(appendAgentEventMock).not.toHaveBeenCalled();
    });
});

describe("the board clock of a runner call", () => {
    it("is moved for the owner of the runner, with and without a job", async () => {
        claimNextMock.mockResolvedValue({ run: null, userId: "u-idle" });
        await CLAIM(request());
        claimNextMock.mockResolvedValue({
            run: runFixture({
                runnerId: "runnerA",
                triggeredBy: { userId: "u-busy", login: "octo" },
            }),
            token: `kbr_run1_${RUN_SECRET}`,
        });
        await CLAIM(request());

        expect(moveClocksMock.mock.calls).toEqual([["u-idle"], ["u-busy"]]);
    });

    it("is moved by an accepted heartbeat, even of an ended run", async () => {
        recordTurnsMock.mockResolvedValue({
            ok: true,
            run: runFixture({ active: false, status: "stopped" }),
        });

        await HEARTBEAT(request({ turns: 1 }), runParams());

        expect(moveClocksMock.mock.calls).toEqual([[runnerFixture().userId]]);
    });

    it("stays put on a refused call", async () => {
        claimNextMock.mockResolvedValue({ refused: "RUNNER_REVOKED" });
        recordTurnsMock.mockResolvedValue({
            ok: false,
            code: "RUNNER_RUN_MISMATCH",
        });

        await CLAIM(request({}, null));
        await CLAIM(request({ kinds: ["deploy"] }));
        await CLAIM(request());
        await HEARTBEAT(request({ turns: -1 }), runParams());
        await HEARTBEAT(request({ turns: 1 }), runParams());

        expect(moveClocksMock).not.toHaveBeenCalled();
    });
});

describe("the verification through the runner routes", () => {
    const verify = { command: "pnpm test", timeoutMinutes: 10 };

    it("records the gate at claim and sends the command to a runner that runs it", async () => {
        claimNextMock.mockResolvedValue({
            run: runFixture({ runnerId: "runnerA", verify }),
            token: `kbr_run1_${RUN_SECRET}`,
        });

        const response = await CLAIM(request({ verifies: true }));
        const { data } = (await response.json()) as {
            data: { job: Record<string, unknown> };
        };

        expect(recordVerifyGateMock).toHaveBeenCalledWith("run1", "on", NOW);
        expect(data.job.verify).toEqual(verify);
    });

    it("passes the measurement along with its output masked", async () => {
        recordTurnsMock.mockResolvedValue({ ok: true, run: runFixture() });

        await HEARTBEAT(
            request({
                turns: HEARTBEAT_TURNS,
                verification: {
                    status: "failed",
                    exitCode: 1,
                    durationMs: 5,
                    failures: 1,
                    output: "API_KEY=abcdefgh1234",
                },
            }),
            runParams()
        );

        expect(recordTurnsMock.mock.calls[0]?.[2]).toMatchObject({
            verification: { status: "failed", output: "API_KEY=***" },
        });
    });
});

describe("POST /runner/runs/[runId]/cycle", () => {
    const stale = { status: "stale" };
    const cycleRun = runFixture({ kind: "cycle", runnerId: "runnerA" });

    beforeEach(() => {
        findBoardMock.mockResolvedValue({ id: "b1", config });
        onCycleResultMock.mockResolvedValue({ ignored: false });
    });

    it("records the result of the runner that holds the run", async () => {
        findRunMock.mockResolvedValue(cycleRun);

        const response = await CYCLE(request(stale), runParams());

        expect(await response.json()).toEqual({ data: { recorded: true } });
    });

    it.each([
        ["another runner's", { ...cycleRun, runnerId: "runnerB" }],
        ["a card's", { ...cycleRun, kind: "card" }],
        ["a missing", null],
    ])("refuses %s run", async (_label, run) => {
        findRunMock.mockResolvedValue(run);

        const response = await CYCLE(request(stale), runParams());

        expect(await errorCode(response)).toBe("RUNNER_RUN_MISMATCH");
        expect(onCycleResultMock).not.toHaveBeenCalled();
    });

    it("refuses a result it cannot read", async () => {
        const response = await CYCLE(
            request({ status: "ready", headSha: "abc" }),
            runParams()
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(findRunMock).not.toHaveBeenCalled();
    });
});
