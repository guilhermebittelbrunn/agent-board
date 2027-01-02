import {
    type CardCycleWork,
    CYCLE_BRANCH_PHASES,
    CYCLE_INTEGRATION_STEPS,
    CYCLE_WORK_STATES,
    type CycleBranch,
    type CycleBranchRequest,
    type CycleIntegration,
    type CycleItemProgress,
    type CycleMerge,
    MAX_CYCLE_BRANCH_LOG,
} from "@repo/kanban-contract";
import { normalizeFirestoreInstant } from "@repo/shared/utils";

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const counter = (value: unknown): number =>
    typeof value === "number" && value > 0 ? value : 0;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const textList = (value: unknown): string[] =>
    list(value).filter(
        (item): item is string => typeof item === "string" && item !== ""
    );

const toMerges = (value: unknown): CycleMerge[] =>
    list(value).flatMap((raw) => {
        const merge = asRecord(raw);
        const sha = textOrNull(merge.sha);
        return sha !== null && typeof merge.number === "number"
            ? [{ number: merge.number, sha }]
            : [];
    });

function toIntegration(value: unknown): CycleIntegration | null {
    const integration = asRecord(value);
    const step = CYCLE_INTEGRATION_STEPS.find(
        (known) => known === integration.step
    );
    return step === undefined
        ? null
        : {
              step,
              queuedAt: instantOrNull(integration.queuedAt) ?? "",
              gateFailures: counter(integration.gateFailures),
              conflictRuns: counter(integration.conflictRuns),
              headSha: textOrNull(integration.headSha),
              cycleSha: textOrNull(integration.cycleSha),
              error: textOrNull(integration.error),
          };
}

export function toItemProgress(
    item: Record<string, unknown>
): CycleItemProgress & { taskBranch?: string | null } {
    return {
        ...(textOrNull(item.taskBranch)
            ? { taskBranch: textOrNull(item.taskBranch) }
            : {}),
        dependsOn: textList(item.dependsOn),
        files: textList(item.files),
        merges: toMerges(item.merges),
        reverts: textList(item.reverts),
        integration: toIntegration(item.integration),
        redo:
            item.redo === "working" || item.redo === "integrating"
                ? item.redo
                : null,
    };
}

export function toCardCycleWork(value: unknown): CardCycleWork | null {
    const work = asRecord(value);
    const cycleId = textOrNull(work.cycleId);
    const branch = textOrNull(work.branch);
    const state = CYCLE_WORK_STATES.find((known) => known === work.state);
    return cycleId === null || branch === null || state === undefined
        ? null
        : {
              cycleId,
              branch,
              state,
              merges: toMerges(work.merges),
              reverts: textList(work.reverts),
              deliveredAt: instantOrNull(work.deliveredAt),
              reapply: textList(work.reapply),
          };
}

function toRequest(value: unknown): CycleBranchRequest | null {
    const request = asRecord(value);
    const { kind } = request;
    return kind === "finish" || kind === "withdraw" || kind === "discard"
        ? {
              kind,
              slugs: textList(request.slugs),
              by: String(request.by ?? ""),
              at: instantOrNull(request.at) ?? "",
          }
        : null;
}

/** The pull request and the revert are read by the card mapper, which owns their shape. */
export function toCycleBranch(
    value: unknown,
    read: {
        pullRequest: (stored: unknown) => CycleBranch["pullRequest"];
        revert: (stored: unknown) => CycleBranch["revert"];
    }
): CycleBranch | null {
    const branch = asRecord(value);
    const name = textOrNull(branch.name);
    if (name === null) {
        return null;
    }
    const error = asRecord(branch.error);
    const code = textOrNull(error.code);
    return {
        name,
        phase:
            CYCLE_BRANCH_PHASES.find((known) => known === branch.phase) ??
            "active",
        activeRunId: textOrNull(branch.activeRunId),
        request: toRequest(branch.request),
        gateFailures: counter(branch.gateFailures),
        conflictRuns: counter(branch.conflictRuns),
        pullRequest: read.pullRequest(branch.pullRequest),
        error:
            code === null
                ? null
                : {
                      code,
                      at: instantOrNull(error.at) ?? "",
                      slugs: textList(error.slugs),
                  },
        isolatedRevert:
            typeof branch.isolatedRevert === "boolean"
                ? branch.isolatedRevert
                : null,
        revert: read.revert(branch.revert),
        log: list(branch.log)
            .flatMap((raw) => {
                const entry = asRecord(raw);
                const kind = textOrNull(entry.kind);
                const at = instantOrNull(entry.at);
                return kind === null || at === null
                    ? []
                    : [
                          {
                              kind,
                              params: asRecord(entry.params) as Record<
                                  string,
                                  string | number
                              >,
                              at,
                          },
                      ];
            })
            .slice(-MAX_CYCLE_BRANCH_LOG),
    };
}
