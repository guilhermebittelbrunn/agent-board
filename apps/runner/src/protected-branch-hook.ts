import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
    findProtectedWrite,
    headOfGit,
    refusalNote,
    refusalReason,
} from "./protected-branch.ts";

export type HookConfig = {
    protectedBranches: string[];
    cardBranch: string;
    kind: "card" | "discovery" | "audit";
    apiUrl: string;
    runToken: string;
    cardId: string;
    stageKey: string;
};

export type HookDeps = {
    headOf: (dir: string) => string | null;
    fetch: typeof fetch;
};

const POST_UPDATE_TIMEOUT_MS = 3000;
const TRAILING_SLASH = /\/$/;

type PreToolUseInput = { cwd?: unknown; tool_input?: { command?: unknown } };

function commandOf(raw: string): { command: string; cwd: string } | null {
    try {
        const input = JSON.parse(raw) as PreToolUseInput;
        const command = input.tool_input?.command;
        if (typeof command !== "string") {
            return null;
        }
        return {
            command,
            cwd: typeof input.cwd === "string" ? input.cwd : process.cwd(),
        };
    } catch {
        return null;
    }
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

/**
 * Answers one PreToolUse call of the `Bash` tool: an empty string lets the command run, the
 * deny JSON refuses it with the reason the agent reads. Anything unexpected lets it run, so a
 * broken hook never becomes a refusal nor stops the session.
 */
export async function handleHookInput(
    raw: string,
    config: HookConfig,
    deps: HookDeps
): Promise<string> {
    const input = commandOf(raw);
    if (input === null || !input.command.toLowerCase().includes("git")) {
        return "";
    }
    const refusal = findProtectedWrite(input.command, {
        cwd: input.cwd,
        protectedBranches: config.protectedBranches,
        headOf: deps.headOf,
    });
    if (refusal === null) {
        return "";
    }
    const output = JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: refusalReason(refusal, config.cardBranch),
        },
    });
    if (config.kind === "card") {
        await tellCard(config, refusalNote(refusal), deps);
    }
    return output;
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

async function main(): Promise<void> {
    try {
        const raw = readFileSync(0, "utf8");
        const config = JSON.parse(
            readFileSync(process.argv[2] ?? "", "utf8")
        ) as HookConfig;
        const output = await handleHookInput(raw, config, {
            headOf: headOfGit,
            fetch,
        });
        if (output !== "") {
            await new Promise<void>((resolve) => {
                process.stdout.write(output, () => resolve());
            });
        }
    } catch {
        // An unreadable config or stdin lets the command run, as any other hook failure.
    }
    process.exit(0);
}

if (isEntryPoint()) {
    main();
}
