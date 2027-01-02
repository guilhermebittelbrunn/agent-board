import type {
    CycleWorkResult,
    RunKind,
    RunnerClaimRequest,
    RunnerClaimResult,
    RunnerFinishInput,
    RunnerFinishResult,
    RunnerHealth,
    RunnerHeartbeatResult,
    RunnerRegisterResult,
    RunnerSessionBatch,
    StageVerification,
} from "@repo/kanban-contract";
import { RUN_KINDS } from "./job.ts";

export const isUnauthorized = (error: unknown): error is ApiError =>
    error instanceof ApiError && error.status === HTTP_UNAUTHORIZED;

/** Copy of `FIRESTORE_QUOTA_EXCEEDED` from `@repo/kanban-contract` (see `config.ts`). */
export const FIRESTORE_QUOTA_EXCEEDED = "FIRESTORE_QUOTA_EXCEEDED";

export const isFirestoreQuotaExceeded = (error: unknown): boolean =>
    error instanceof ApiError && error.code === FIRESTORE_QUOTA_EXCEEDED;

export class ApiError extends Error {
    readonly status: number;
    readonly code: string | null;

    constructor(status: number, code: string | null) {
        super(code ?? `HTTP ${status}`);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
    }
}

type Fetch = typeof fetch;

async function call<T>(
    fetchImpl: Fetch,
    url: string,
    token: string | null,
    body: unknown
): Promise<T> {
    const headers: Record<string, string> = {
        "content-type": "application/json",
    };
    if (token !== null) {
        headers.authorization = `Bearer ${token}`;
    }
    const response = await fetchImpl(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body ?? {}),
    });
    const payload = (await response.json().catch(() => null)) as {
        data?: T;
        error?: { code?: string };
    } | null;
    if (!response.ok) {
        throw new ApiError(response.status, payload?.error?.code ?? null);
    }
    return payload?.data as T;
}

export type HeartbeatReport = {
    turns: number;
    session?: RunnerSessionBatch | null;
    permissionDenials?: number;
    /** Comment ids the session took and the board has not confirmed. */
    delivered?: string[];
};

export type RunnerApi = {
    claim(): Promise<RunnerClaimResult>;
    heartbeat(
        runId: string,
        beat: HeartbeatReport
    ): Promise<RunnerHeartbeatResult>;
    /** Goes through the heartbeat route: only the runner's token can say what it measured. */
    reportVerification(
        runId: string,
        turns: number,
        verification: StageVerification
    ): Promise<RunnerHeartbeatResult>;
    finish(
        runId: string,
        input: RunnerFinishInput
    ): Promise<RunnerFinishResult>;
    /** What a run of the cycle itself did without a session; sent before `finish`. */
    reportCycleWork(runId: string, result: CycleWorkResult): Promise<unknown>;
    tool(runToken: string, name: string, input: unknown): Promise<unknown>;
};

const TRAILING_SLASH = /\/$/;
const HTTP_UNAUTHORIZED = 401;

const trim = (url: string) => url.replace(TRAILING_SLASH, "");

export function registerRunner(
    apiUrl: string,
    code: string,
    name: string,
    fetchImpl: Fetch = fetch
): Promise<RunnerRegisterResult> {
    return call(fetchImpl, `${trim(apiUrl)}/runner/register`, null, {
        code,
        name,
    });
}

export const MAX_VERSION_LENGTH = 100;

/**
 * What the runner tells the board on every poll, so it only gets the runs it knows how to run.
 * The board refuses the whole claim when the version is longer than it accepts, and a version
 * installed from a branch with a long name gets there.
 */
export function claimRequest(
    version: string | null,
    health: RunnerHealth | null = null,
    slots = 1
): RunnerClaimRequest {
    const sent = version?.trim().slice(0, MAX_VERSION_LENGTH).trim() ?? "";
    return {
        ...(sent === "" ? {} : { version: sent }),
        kinds: [...RUN_KINDS] as RunKind[],
        ...(health === null ? {} : { health }),
        slots,
        verifies: true,
        liveMessages: true,
    };
}

/** What each poll says about this runner: its version and the health the monitor holds right then. */
export type ClaimReport = {
    version: string | null;
    health: () => RunnerHealth | null;
    slots?: number;
};

const NO_REPORT: ClaimReport = {
    version: null,
    health: () => null,
    slots: 1,
};

export function createRunnerApi(
    apiUrl: string,
    token: string,
    fetchImpl: Fetch = fetch,
    report: ClaimReport = NO_REPORT
): RunnerApi {
    const base = trim(apiUrl);
    return {
        claim: () =>
            call(
                fetchImpl,
                `${base}/runner/claim`,
                token,
                claimRequest(report.version, report.health(), report.slots ?? 1)
            ),
        heartbeat: (
            runId,
            { turns, session, permissionDenials = 0, delivered = [] }
        ) =>
            call(
                fetchImpl,
                `${base}/runner/runs/${encodeURIComponent(runId)}/heartbeat`,
                token,
                {
                    turns,
                    ...(permissionDenials > 0 ? { permissionDenials } : {}),
                    ...(session ? { session } : {}),
                    ...(delivered.length > 0 ? { delivered } : {}),
                }
            ),
        reportVerification: (runId, turns, verification) =>
            call(
                fetchImpl,
                `${base}/runner/runs/${encodeURIComponent(runId)}/heartbeat`,
                token,
                { turns, verification }
            ),
        finish: (runId, input) =>
            call(
                fetchImpl,
                `${base}/runner/runs/${encodeURIComponent(runId)}/finish`,
                token,
                input
            ),
        reportCycleWork: (runId, result) =>
            call(
                fetchImpl,
                `${base}/runner/runs/${encodeURIComponent(runId)}/cycle`,
                token,
                result
            ),
        tool: (runToken, name, input) =>
            call(
                fetchImpl,
                `${base}/agent/tools/${encodeURIComponent(name)}`,
                runToken,
                input
            ),
    };
}
