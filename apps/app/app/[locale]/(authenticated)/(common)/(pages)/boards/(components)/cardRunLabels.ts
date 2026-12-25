import {
    describeFailure,
    RUN_SESSION_RETENTION_DAYS,
} from "@repo/kanban-contract";
import type { CardRunDTO, RunSessionDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type RunsCopy = BoardsDictionary["cardDetail"]["runs"];

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const DAY_MS = 86_400_000;
export const RUN_SESSION_RETENTION_MS = RUN_SESSION_RETENTION_DAYS * DAY_MS;

export function formatRunDuration(ms: number, copy: RunsCopy): string {
    const total = Math.floor(ms / MS_PER_SECOND);
    const units = copy.durationUnits;
    if (total < SECONDS_PER_MINUTE) {
        return fillMessage(units.seconds, { s: total });
    }
    if (total < SECONDS_PER_HOUR) {
        return fillMessage(units.minutes, {
            m: Math.floor(total / SECONDS_PER_MINUTE),
            s: total % SECONDS_PER_MINUTE,
        });
    }
    return fillMessage(units.hours, {
        h: Math.floor(total / SECONDS_PER_HOUR),
        m: Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE),
    });
}

/** Live runs read by their status; a failed one reads by its cause, any other by how it closed. */
export function runOutcomeLabel(
    run: Pick<CardRunDTO, "status" | "outcome" | "endReason"> & {
        cliError?: string | null;
    },
    copy: RunsCopy
): string {
    if (run.status === "queued" || run.status === "running") {
        return copy.status[run.status];
    }
    if (
        run.outcome === "failed" ||
        (run.endReason !== null && run.endReason !== "agent")
    ) {
        return copy.endReason[describeFailure(run).cause];
    }
    return run.outcome === null
        ? copy.endReason.agent
        : copy.outcome[run.outcome];
}

export function runRunnerLabel(
    run: Pick<CardRunDTO, "executor" | "runnerName" | "runnerShortId">,
    copy: RunsCopy
): string {
    if (run.executor === "cloud") {
        return copy.cloud;
    }
    if (run.executor === "fake") {
        return copy.fake;
    }
    if (run.runnerName !== null) {
        return fillMessage(copy.runner, { name: run.runnerName });
    }
    if (run.runnerShortId !== null) {
        return fillMessage(copy.runnerUnknown, { id: run.runnerShortId });
    }
    return copy.noRunner;
}

export function runResumeLabel(
    resume: CardRunDTO["resume"],
    copy: RunsCopy
): string | null {
    return resume ? copy.resume[resume] : null;
}

export function runTurnsLabel(turns: number, copy: RunsCopy): string {
    return turns === 1
        ? copy.turnsOne
        : fillMessage(copy.turns, { count: turns });
}

export function runPermissionDenialsLabel(
    count: number,
    copy: RunsCopy
): string {
    return count === 1
        ? copy.permissionDenialsOne
        : fillMessage(copy.permissionDenials, { count });
}

export type RunSessionEmptyReason = keyof RunsCopy["session"]["empty"];

/** Why a run has no session to show, so the empty state says it instead of looking broken. */
export function runSessionEmptyReason(
    run: Pick<CardRunDTO, "executor" | "status" | "finishedAt">,
    session: Pick<RunSessionDTO, "recorded"> | undefined,
    now: number
): RunSessionEmptyReason {
    if (run.executor === "cloud") {
        return "cloud";
    }
    if (run.executor === "fake") {
        return "notSent";
    }
    if (run.status === "queued" || run.status === "running") {
        return "waiting";
    }
    if (run.executor === null) {
        return "notSent";
    }
    if (
        session?.recorded === false &&
        run.finishedAt !== null &&
        now - Date.parse(run.finishedAt) > RUN_SESSION_RETENTION_MS
    ) {
        return "expired";
    }
    return "none";
}
