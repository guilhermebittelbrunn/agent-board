import {
    REPO_SETUP_BRANCH,
    REPO_SETUP_STATUSES,
    REPO_SETUP_STEPS,
    type RepoSetupOptions,
    type RepoSetupStatus,
    type RepoSetupStep,
} from "@repo/kanban-contract";
import type { BoardRepositoryDTO, RepoSetupDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";
import type { RunRecord } from "./run.mapper";

export const REPO_SETUP_TABLE = "repoSetup";
const MAX_CHECK_PROBLEMS = 20;

export type RepoSetupFirestoreRow = Record<string, unknown> & { id: string };

export type RepoSetupProgress = {
    step: RepoSetupStep;
    skillsDone: string[];
    skillsTotal: number;
    treeSha: string | null;
    commitSha: string | null;
};

export type RepoSetupRecord = {
    id: string;
    repository: BoardRepositoryDTO;
    userId: string;
    presetRef: string;
    options: RepoSetupOptions;
    choices: Record<string, "keep" | "preset">;
    counts: RepoSetupDTO["counts"];
    status: RepoSetupStatus;
    progress: RepoSetupProgress;
    branch: string;
    baseSha: string | null;
    headSha: string | null;
    runId: string | null;
    pullRequest: { number: number; url: string; draft: boolean } | null;
    checkProblems: string[];
    failure: { code: string; detail: string | null } | null;
    leaseUntil: string | null;
    prCheckedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const numberOr = (value: unknown, fallback: number): number =>
    typeof value === "number" ? value : fallback;

function toProgress(value: unknown): RepoSetupProgress {
    const progress = asRecord(value);
    return {
        step: REPO_SETUP_STEPS.includes(progress.step as RepoSetupStep)
            ? (progress.step as RepoSetupStep)
            : "base",
        skillsDone: Array.isArray(progress.skillsDone)
            ? progress.skillsDone.filter(
                  (name): name is string => typeof name === "string"
              )
            : [],
        skillsTotal: numberOr(progress.skillsTotal, 0),
        treeSha: textOrNull(progress.treeSha),
        commitSha: textOrNull(progress.commitSha),
    };
}

function toPullRequest(value: unknown): RepoSetupRecord["pullRequest"] {
    const pullRequest = asRecord(value);
    const url = textOrNull(pullRequest.url);
    if (typeof pullRequest.number !== "number" || url === null) {
        return null;
    }
    return {
        number: pullRequest.number,
        url,
        draft: pullRequest.draft === true,
    };
}

function toFailure(value: unknown): RepoSetupRecord["failure"] {
    const failure = asRecord(value);
    const code = textOrNull(failure.code);
    return code === null ? null : { code, detail: textOrNull(failure.detail) };
}

function toCounts(value: unknown): RepoSetupRecord["counts"] {
    const counts = asRecord(value);
    return {
        created: numberOr(counts.created, 0),
        sections: numberOr(counts.sections, 0),
        kept: numberOr(counts.kept, 0),
        skills: numberOr(counts.skills, 0),
    };
}

class RepoSetupMapper extends Mapper<RepoSetupFirestoreRow, RepoSetupRecord> {
    toDTO(row: RepoSetupFirestoreRow): RepoSetupRecord {
        const { id, ...record } = row;
        return {
            id,
            repository: record.repository as BoardRepositoryDTO,
            userId: String(record.userId ?? ""),
            presetRef: String(record.presetRef ?? ""),
            options: record.options as RepoSetupOptions,
            choices: asRecord(record.choices) as RepoSetupRecord["choices"],
            counts: toCounts(record.counts),
            status: REPO_SETUP_STATUSES.includes(
                record.status as RepoSetupStatus
            )
                ? (record.status as RepoSetupStatus)
                : "failed",
            progress: toProgress(record.progress),
            branch: textOrNull(record.branch) ?? REPO_SETUP_BRANCH,
            baseSha: textOrNull(record.baseSha),
            headSha: textOrNull(record.headSha),
            runId: textOrNull(record.runId),
            pullRequest: toPullRequest(record.pullRequest),
            checkProblems: Array.isArray(record.checkProblems)
                ? record.checkProblems
                      .filter(
                          (line): line is string => typeof line === "string"
                      )
                      .slice(0, MAX_CHECK_PROBLEMS)
                : [],
            failure: toFailure(record.failure),
            leaseUntil: instantOrNull(record.leaseUntil),
            prCheckedAt: instantOrNull(record.prCheckedAt),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
        };
    }

    /** Setups are written by the repository's transactions and patches, never through here. */
    toPersistence(
        input: AllOptional<RepoSetupRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const repoSetupMapper = new RepoSetupMapper();

export function toRepoSetupDTO(
    setup: RepoSetupRecord,
    run: Pick<RunRecord, "queuedAt" | "runnerId"> | null = null
): RepoSetupDTO {
    return {
        id: setup.id,
        repository: setup.repository,
        presetRef: setup.presetRef,
        status: setup.status,
        progress: {
            step: setup.progress.step,
            skillsDone: setup.progress.skillsDone.length,
            skillsTotal: setup.progress.skillsTotal,
        },
        branch: setup.branch,
        baseBranch: setup.options.baseBranch,
        commitSha: setup.progress.commitSha,
        pullRequest: setup.pullRequest,
        checkProblems: setup.checkProblems,
        failure: setup.failure,
        counts: setup.counts,
        adaptation: {
            queuedAt: run?.queuedAt ?? null,
            claimed: run?.runnerId != null,
        },
        createdAt: setup.createdAt,
        updatedAt: setup.updatedAt,
    };
}
