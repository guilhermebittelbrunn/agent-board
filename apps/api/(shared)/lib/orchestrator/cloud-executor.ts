import {
    buildScheduledTaskFireText,
    type CredentialCheckStatus,
    type StageDispatch,
    type StageDispatchResult,
    type StageExecutor,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type { IssueRunTokenResult } from "@/(shared)/lib/agent-contract/run-token";

const FIRE_BETA_HEADER = "experimental-cc-routine-2026-04-01";
const ANTHROPIC_VERSION = "2023-06-01";
const FIRE_TIMEOUT_MS = 10_000;
const SESSION_URL_PREFIX = "https://claude.ai/";

type CredentialOwner = { boardId: string; userId: string; stageKey: string };

export type CloudPorts = {
    openTask(
        owner: CredentialOwner
    ): Promise<{ fireUrl: string; token: string } | null>;
    issueToken(runId: string): Promise<IssueRunTokenResult>;
    recordCheck(
        owner: CredentialOwner,
        status: CredentialCheckStatus,
        now: Date
    ): Promise<void>;
    fetch: typeof fetch;
    apiUrl: string;
    now(): Date;
};

const REJECTED_STATUSES: readonly number[] = [
    HTTP_STATUS.UNAUTHORIZED,
    HTTP_STATUS.FORBIDDEN,
    HTTP_STATUS.NOT_FOUND,
];

function sessionUrlOf(body: unknown): string | null {
    if (typeof body !== "object" || body === null) {
        return null;
    }
    const url = (body as Record<string, unknown>).claude_code_session_url;
    return typeof url === "string" && url.startsWith(SESSION_URL_PREFIX)
        ? url
        : null;
}

/** Maps the answer of the `/fire` endpoint to what the orchestrator does with the run. */
export async function toDispatchResult(
    res: Pick<Response, "ok" | "status" | "json">
): Promise<StageDispatchResult> {
    if (res.ok) {
        const body: unknown = await res.json().catch(() => null);
        return { ok: true, sessionUrl: sessionUrlOf(body) };
    }
    if (REJECTED_STATUSES.includes(res.status)) {
        return {
            ok: false,
            reason: `fire_${res.status}`,
            endReason: "cloud_unauthorized",
        };
    }
    if (res.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
        return {
            ok: false,
            reason: "fire_429",
            endReason: "cloud_rate_limited",
        };
    }
    return {
        ok: false,
        reason: `fire_${res.status}`,
        endReason: "dispatch_failed",
    };
}

function checkOf(result: StageDispatchResult): CredentialCheckStatus | null {
    if (result.ok) {
        return "ok";
    }
    return result.endReason === "cloud_unauthorized" ? "rejected" : null;
}

export function createCloudExecutor(ports: CloudPorts): StageExecutor {
    return {
        kind: "cloud",
        async dispatch(input: StageDispatch) {
            const owner: CredentialOwner = {
                boardId: input.boardId,
                userId: input.triggeredBy.userId,
                stageKey: input.stageKey,
            };
            const log = {
                boardId: input.boardId,
                runId: input.runId,
                stageKey: input.stageKey,
            };
            const task = await ports.openTask(owner);
            if (!task) {
                logEvent("orchestrator", "cloud_task_missing", log);
                return {
                    ok: false,
                    reason: "no_task",
                    endReason: "dispatch_failed",
                };
            }
            const issued = await ports.issueToken(input.runId);
            if (!issued.ok) {
                return { ok: false, reason: issued.code };
            }
            let result: StageDispatchResult;
            try {
                const res = await ports.fetch(task.fireUrl, {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${task.token}`,
                        "anthropic-beta": FIRE_BETA_HEADER,
                        "anthropic-version": ANTHROPIC_VERSION,
                        "content-type": "application/json",
                    },
                    body: JSON.stringify({
                        text: buildScheduledTaskFireText(input, {
                            apiUrl: ports.apiUrl,
                            runToken: issued.token,
                        }),
                    }),
                    signal: AbortSignal.timeout(FIRE_TIMEOUT_MS),
                });
                logEvent("orchestrator", "cloud_fire", {
                    ...log,
                    status: res.status,
                });
                result = await toDispatchResult(res);
            } catch {
                logEvent("orchestrator", "cloud_fire_failed", log);
                return {
                    ok: false,
                    reason: "fire_failed",
                    endReason: "dispatch_failed",
                };
            }
            const check = checkOf(result);
            if (check) {
                await ports
                    .recordCheck(owner, check, ports.now())
                    .catch(() =>
                        logEvent("credential", "check_not_saved", log)
                    );
            }
            return result;
        },
        cancel: () => Promise.resolve(),
    };
}
