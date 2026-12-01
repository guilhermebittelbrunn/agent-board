import type { StageDispatch } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    type CloudPorts,
    createCloudExecutor,
    toDispatchResult,
} from "@/(shared)/lib/orchestrator/cloud-executor";

const { logEventMock } = vi.hoisted(() => ({ logEventMock: vi.fn() }));

vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const FIRE_URL =
    "https://api.anthropic.com/v1/claude_code/routines/trig_01ABC/fire";
const TASK_TOKEN = "task-token-secret-0123456789";
const RUN_TOKEN = "kbr_r1_run-secret";
const NOT_A_URL = 42;
const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY = 429;
const HTTP_SERVER_ERROR = 500;
const NOW = new Date("2026-12-01T10:00:00.000Z");

const dispatch = {
    runId: "r1",
    kind: "card",
    boardId: "b1",
    cardId: "c1",
    slug: "theme-toggle",
    stageKey: "develop",
    command: "/develop",
    agent: null,
    model: "sonnet",
    effort: "high",
    maxTurns: 40,
    branch: "feat/theme-toggle",
    baseBranch: "main",
    repository: { owner: "acme", name: "shop" },
    triggeredBy: { userId: "u1", login: "ana" },
    cycleId: null,
} as StageDispatch;

const reply = (status: number, body: unknown = {}) =>
    new Response(JSON.stringify(body), { status });

function setup(fetchImpl: () => Promise<Response>, task = true) {
    const fetchMock = vi.fn(fetchImpl);
    const recordCheck = vi.fn().mockResolvedValue(undefined);
    const ports: CloudPorts = {
        openTask: vi
            .fn()
            .mockResolvedValue(
                task ? { fireUrl: FIRE_URL, token: TASK_TOKEN } : null
            ),
        issueToken: vi.fn().mockResolvedValue({
            ok: true,
            token: RUN_TOKEN,
            expiresAt: NOW.toISOString(),
        }),
        recordCheck,
        fetch: fetchMock as unknown as typeof fetch,
        apiUrl: "https://api.example.dev",
        now: () => NOW,
    };
    return {
        executor: createCloudExecutor(ports),
        fetchMock,
        recordCheck,
        ports,
    };
}

beforeEach(() => {
    logEventMock.mockReset();
});

describe("cloud executor dispatch", () => {
    it("posts the text with the beta headers and keeps the session url", async () => {
        const { executor, fetchMock, recordCheck } = setup(() =>
            Promise.resolve(
                reply(HTTP_OK, {
                    type: "routine_fire",
                    claude_code_session_url: "https://claude.ai/code/session_1",
                })
            )
        );

        const result = await executor.dispatch(dispatch);

        expect(result).toEqual({
            ok: true,
            sessionUrl: "https://claude.ai/code/session_1",
        });
        const [url, init] = fetchMock.mock.calls[0] as unknown as [
            string,
            RequestInit,
        ];
        expect(url).toBe(FIRE_URL);
        expect(init.method).toBe("POST");
        expect(init.headers).toEqual({
            Authorization: `Bearer ${TASK_TOKEN}`,
            "anthropic-beta": "experimental-cc-routine-2026-04-01",
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        });
        const body = JSON.parse(init.body as string);
        expect(Object.keys(body)).toEqual(["text"]);
        expect(JSON.parse(body.text)).toMatchObject({
            v: 1,
            apiUrl: "https://api.example.dev",
            runToken: RUN_TOKEN,
            baseBranch: "main",
            cycleId: null,
        });
        expect(recordCheck).toHaveBeenCalledWith(
            { boardId: "b1", userId: "u1", stageKey: "develop" },
            "ok",
            NOW
        );
    });

    it.each([HTTP_UNAUTHORIZED, HTTP_FORBIDDEN, HTTP_NOT_FOUND])(
        "reports %s as cloud_unauthorized and marks the credential rejected",
        async (status) => {
            const { executor, recordCheck } = setup(() =>
                Promise.resolve(reply(status))
            );

            const result = await executor.dispatch(dispatch);

            expect(result).toMatchObject({
                ok: false,
                endReason: "cloud_unauthorized",
            });
            expect(recordCheck).toHaveBeenCalledWith(
                expect.anything(),
                "rejected",
                NOW
            );
        }
    );

    it("reports 429 as cloud_rate_limited without touching the credential", async () => {
        const { executor, recordCheck } = setup(() =>
            Promise.resolve(reply(HTTP_TOO_MANY))
        );

        expect(await executor.dispatch(dispatch)).toMatchObject({
            ok: false,
            endReason: "cloud_rate_limited",
        });
        expect(recordCheck).not.toHaveBeenCalled();
    });

    it("reports 5xx, a network error and a timeout as dispatch_failed", async () => {
        const failures: (() => Promise<Response>)[] = [
            () => Promise.resolve(reply(HTTP_SERVER_ERROR)),
            () => Promise.reject(new TypeError("fetch failed")),
            () => Promise.reject(new DOMException("timeout", "TimeoutError")),
        ];
        for (const failure of failures) {
            const { executor, recordCheck } = setup(failure);
            expect(await executor.dispatch(dispatch)).toMatchObject({
                ok: false,
                endReason: "dispatch_failed",
            });
            expect(recordCheck).not.toHaveBeenCalled();
        }
    });

    it("fails as dispatch_failed, without calling out, when the task is gone", async () => {
        const { executor, fetchMock, ports } = setup(
            () => Promise.resolve(reply(HTTP_OK)),
            false
        );

        expect(await executor.dispatch(dispatch)).toMatchObject({
            ok: false,
            endReason: "dispatch_failed",
        });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(ports.issueToken).not.toHaveBeenCalled();
    });

    it("does not call out when the run already closed", async () => {
        const { executor, fetchMock, ports } = setup(() =>
            Promise.resolve(reply(HTTP_OK))
        );
        vi.mocked(ports.issueToken).mockResolvedValue({
            ok: false,
            code: "AGENT_RUN_CLOSED",
        });

        expect(await executor.dispatch(dispatch)).toEqual({
            ok: false,
            reason: "AGENT_RUN_CLOSED",
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("keeps the fire url and both tokens out of the log", async () => {
        const { executor } = setup(() =>
            Promise.resolve(reply(HTTP_UNAUTHORIZED))
        );

        await executor.dispatch(dispatch);

        const logged = JSON.stringify(logEventMock.mock.calls);
        expect(logged).not.toContain(TASK_TOKEN);
        expect(logged).not.toContain(RUN_TOKEN);
        expect(logged).not.toContain("trig_01ABC");
        expect(logged).toContain(String(HTTP_UNAUTHORIZED));
    });
});

describe("toDispatchResult", () => {
    it("takes the session url only when it is a claude.ai address", async () => {
        const ok = (url: unknown) =>
            toDispatchResult(
                new Response(JSON.stringify({ claude_code_session_url: url }), {
                    status: 200,
                })
            );

        expect(await ok("https://evil.test/x")).toEqual({
            ok: true,
            sessionUrl: null,
        });
        expect(await ok(NOT_A_URL)).toEqual({ ok: true, sessionUrl: null });
        expect(
            await toDispatchResult(
                new Response("not json", { status: HTTP_OK })
            )
        ).toEqual({ ok: true, sessionUrl: null });
    });
});
