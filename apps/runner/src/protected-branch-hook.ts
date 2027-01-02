import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
    findProtectedWrite,
    headOfGit,
    refusalNote,
    refusalReason,
} from "./protected-branch.ts";
import {
    runQuietly,
    type ScanResult,
    type ScanScope,
    type ScanTarget,
    scanCardRepository,
    scanFailureNote,
    secretRefusalNote,
    secretRefusalReason,
    secretScanTargets,
} from "./secret-scan.ts";
import {
    COMPLETE_STAGE_TOOL,
    cleanName,
    findUnpushedWork,
    type UnpushedWork,
    type UnpushedWorkScope,
} from "./unpushed-work.ts";

export type HookConfig = {
    protectedBranches: string[];
    cardBranch: string;
    kind: "card" | "discovery" | "audit" | "setup" | "cycle";
    apiUrl: string;
    runToken: string;
    cardId: string;
    stageKey: string;
    /** `null` when the scan is off, or this machine has no Gitleaks. */
    secretScan: ScanScope | null;
    /** `null` on a run with no card branch to push. */
    unpushedWork: UnpushedWorkScope | null;
};

export type HookDeps = {
    headOf: (dir: string) => string | null;
    fetch: typeof fetch;
    scan: (target: ScanTarget, scope: ScanScope) => Promise<ScanResult>;
    findUnpushedWork: (
        scope: UnpushedWorkScope
    ) => Promise<UnpushedWork | null>;
    /** `null` when the count exists and cannot be read. */
    readRefusals: (file: string) => number | null;
    writeRefusals: (file: string, refusals: number) => boolean;
};

const POST_UPDATE_TIMEOUT_MS = 3000;
const TRAILING_SLASH = /\/$/;
const REFUSALS_BEFORE_CLOSING = 3;
const MAX_REFUSAL_FILES = 10;
/** The `summary` limit of the contract. */
const MAX_SUMMARY = 20_000;

type PreToolUseInput = {
    cwd?: unknown;
    tool_name?: unknown;
    tool_input?: Record<string, unknown>;
};

type PendingWork = Extract<UnpushedWork, { state: "pending" }>;

function parseInput(raw: string): PreToolUseInput | null {
    try {
        return JSON.parse(raw) as PreToolUseInput | null;
    } catch {
        return null;
    }
}

function commandOf(
    input: PreToolUseInput | null
): { command: string; cwd: string } | null {
    const command = input?.tool_input?.command;
    if (typeof command !== "string") {
        return null;
    }
    return {
        command,
        cwd: typeof input?.cwd === "string" ? input.cwd : process.cwd(),
    };
}

async function tellCard(
    config: HookConfig,
    markdown: string,
    deps: HookDeps
): Promise<void> {
    try {
        await deps.fetch(
            `${config.apiUrl.replace(TRAILING_SLASH, "")}/agent/tools/post_update`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${config.runToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    cardId: config.cardId,
                    stage: config.stageKey,
                    markdown,
                }),
                signal: AbortSignal.timeout(POST_UPDATE_TIMEOUT_MS),
            }
        );
    } catch {
        // The refusal already holds; a card the board cannot reach right now only misses the note.
    }
}

export function denyOutput(reason: string): string {
    return JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: reason,
        },
    });
}

function allowOutput(updatedInput: object): string {
    return JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "allow",
            updatedInput,
        },
    });
}

const plural = (count: number, one: string, many: string) =>
    count === 1 ? `1 ${one}` : `${count} ${many}`;

/** Numbers only: the summary of a report goes into the pull request body. */
function pendingCounts(work: PendingWork): string {
    const parts = [
        work.commits > 0 ? plural(work.commits, "commit", "commits") : null,
        work.fileCount > 0
            ? plural(work.fileCount, "arquivo", "arquivos")
            : null,
    ].filter((part) => part !== null);
    return parts.join(" e ");
}

function unpushedReason(
    work: PendingWork,
    scope: UnpushedWorkScope,
    attempt: number,
    head: string | null
): string {
    const listed = work.files.slice(0, MAX_REFUSAL_FILES);
    const rest = work.fileCount - listed.length;
    return [
        "A etapa não foi encerrada: o worktree é apagado no fim da execução e parte do trabalho não está na branch do remoto.",
        ...(work.commits > 0
            ? [
                  `${plural(work.commits, "commit", "commits")} fora de \`origin/${scope.branch}\`.`,
              ]
            : []),
        ...(work.fileCount > 0
            ? [
                  `${plural(work.fileCount, "arquivo", "arquivos")} sem commit:`,
                  ...listed.map((file) => `- \`${file}\``),
                  ...(rest > 0 ? [`e outros ${rest}`] : []),
              ]
            : []),
        ...(head === scope.branch
            ? []
            : [
                  head === null
                      ? "O HEAD está solto, fora da branch do card."
                      : `O HEAD está em \`${cleanName(head)}\`, e não na branch do card.`,
              ]),
        `Commite o que faz parte da tarefa, apague o que não faz e rode \`git push -u origin ${scope.branch}\`. Depois chame complete_stage de novo.`,
        `Se o push não for possível, encerre com \`failed\` e explique o motivo. (recusa ${attempt} de ${REFUSALS_BEFORE_CLOSING})`,
    ].join("\n");
}

/** In a cycle nobody looks before the next stage starts, so lost work must not count as done. */
function asFailedForUnpushedWork(
    asked: Record<string, unknown>,
    work: PendingWork,
    refusals: number
): Record<string, unknown> {
    const { result: _verdict, ...kept } = asked;
    const warned =
        refusals >= REFUSALS_BEFORE_CLOSING ? "depois de três avisos, " : "";
    const absent =
        work.commits + work.fileCount === 1
            ? "ainda não estava"
            : "ainda não estavam";
    const note = `O runner fechou esta etapa como falha: ${warned}${pendingCounts(work)} ${absent} na branch do remoto.`;
    return {
        ...kept,
        outcome: "failed",
        summary: `${note}\n\n${String(asked.summary ?? "")}`.slice(
            0,
            MAX_SUMMARY
        ),
    };
}

/**
 * `success` with work that is not on the remote is refused a few times, then let through with the
 * measure attached. Whatever the agent itself sent as `unpushedWork` is replaced.
 */
async function completeStageAnswer(
    input: Record<string, unknown>,
    scope: UnpushedWorkScope,
    deps: HookDeps
): Promise<string> {
    const { unpushedWork: claimed, ...asked } = input;
    const work = await deps.findUnpushedWork(scope);
    if (work === null) {
        return claimed === undefined ? "" : allowOutput(asked);
    }
    if (asked.outcome !== "success" || work.state !== "pending") {
        return allowOutput({ ...asked, unpushedWork: work });
    }
    const refusals = deps.readRefusals(scope.stateFile);
    // A count that cannot be kept would refuse forever, so the stage closes with the warning.
    if (
        refusals !== null &&
        refusals < REFUSALS_BEFORE_CLOSING &&
        deps.writeRefusals(scope.stateFile, refusals + 1)
    ) {
        return denyOutput(
            unpushedReason(
                work,
                scope,
                refusals + 1,
                deps.headOf(scope.worktreeDir)
            )
        );
    }
    const closing = scope.inCycle
        ? asFailedForUnpushedWork(asked, work, refusals ?? 0)
        : asked;
    return allowOutput({ ...closing, unpushedWork: work });
}

/** A scan that cannot run lets the command through and says so on the card: the scan fails open. */
async function secretScanAnswer(
    input: { command: string; cwd: string },
    scope: ScanScope,
    config: HookConfig,
    deps: HookDeps
): Promise<string> {
    for (const target of secretScanTargets(input.command, input.cwd)) {
        const result = await deps.scan(target, scope);
        if (result.status === "leaks") {
            if (config.kind === "card") {
                await tellCard(
                    config,
                    secretRefusalNote(target.kind, result.findings),
                    deps
                );
            }
            return denyOutput(
                secretRefusalReason(target.kind, result.findings)
            );
        }
        if (result.status === "error" && config.kind === "card") {
            await tellCard(
                config,
                scanFailureNote(target.kind, result.reason),
                deps
            );
        }
    }
    return "";
}

/**
 * Answers one PreToolUse call, of `Bash` or of `complete_stage`: an empty string lets it run, the
 * deny JSON refuses it with the reason the agent reads. Anything unexpected lets it run, so a
 * broken hook never becomes a refusal nor stops the session.
 */
export async function handleHookInput(
    raw: string,
    config: HookConfig,
    deps: HookDeps
): Promise<string> {
    const call = parseInput(raw);
    if (call?.tool_name === COMPLETE_STAGE_TOOL) {
        return config.unpushedWork && call.tool_input
            ? await completeStageAnswer(
                  call.tool_input,
                  config.unpushedWork,
                  deps
              )
            : "";
    }
    const input = commandOf(call);
    if (input === null || !input.command.toLowerCase().includes("git")) {
        return "";
    }
    const refusal = findProtectedWrite(input.command, {
        cwd: input.cwd,
        protectedBranches: config.protectedBranches,
        headOf: deps.headOf,
    });
    if (refusal === null) {
        return config.secretScan === null
            ? ""
            : await secretScanAnswer(input, config.secretScan, config, deps);
    }
    if (config.kind === "card") {
        await tellCard(config, refusalNote(refusal), deps);
    }
    return denyOutput(refusalReason(refusal, config.cardBranch));
}

export function readRefusals(file: string): number | null {
    try {
        const { refusals } = JSON.parse(readFileSync(file, "utf8"));
        return Number.isInteger(refusals) ? refusals : null;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ENOENT" ? 0 : null;
    }
}

export function writeRefusals(file: string, refusals: number): boolean {
    try {
        writeFileSync(file, JSON.stringify({ refusals }), { mode: 0o600 });
        return true;
    } catch {
        return false;
    }
}

function isEntryPoint(): boolean {
    const entry = process.argv[1];
    if (entry === undefined) {
        return false;
    }
    try {
        return import.meta.url === pathToFileURL(realpathSync(entry)).href;
    } catch {
        return false;
    }
}

/** An unreadable config lets the call run, as any other failure of this hook. */
export async function answerFromConfig(
    raw: string,
    configFile: string
): Promise<string> {
    try {
        const config = JSON.parse(
            readFileSync(configFile, "utf8")
        ) as HookConfig;
        return await handleHookInput(raw, config, {
            headOf: headOfGit,
            fetch,
            findUnpushedWork: (scope) => findUnpushedWork(scope, runQuietly),
            readRefusals,
            writeRefusals,
            scan: (target, scope) =>
                scanCardRepository(target, scope, {
                    run: runQuietly,
                    now: Date.now,
                }),
        });
    } catch {
        return "";
    }
}

async function main(): Promise<void> {
    try {
        const output = await answerFromConfig(
            readFileSync(0, "utf8"),
            process.argv[2] ?? ""
        );
        if (output !== "") {
            await new Promise<void>((resolve) => {
                process.stdout.write(output, () => resolve());
            });
        }
    } catch {
        // An unreadable stdin lets the command run too.
    }
    process.exit(0);
}

if (isEntryPoint()) {
    main();
}
