import { readFileSync, realpathSync } from "node:fs";
import { request } from "node:http";
import { pathToFileURL } from "node:url";
import { answerFromConfig, denyOutput } from "./protected-branch-hook.ts";
import { GATE_TOKEN_HEADER, type GateConfig } from "./stage-gate-server.ts";

const HTTP_OK = 200;

/**
 * `node:http`, not `fetch`: Node's `fetch` gives up on the response headers after 5 minutes,
 * and a verification may take longer.
 */
function askRunner(
    config: GateConfig,
    outcome: unknown
): Promise<string | null> {
    return new Promise((resolve, reject) => {
        const call = request(
            {
                host: "127.0.0.1",
                port: config.port,
                path: "/close",
                method: "POST",
                headers: { [GATE_TOKEN_HEADER]: config.token },
            },
            (response) => {
                let raw = "";
                response.setEncoding("utf8");
                response.on("data", (chunk: string) => {
                    raw += chunk;
                });
                response.on("error", reject);
                response.on("end", () => {
                    if (response.statusCode !== HTTP_OK) {
                        reject(
                            new Error(`gate answered ${response.statusCode}`)
                        );
                        return;
                    }
                    try {
                        resolve(
                            (JSON.parse(raw) as { deny: string | null }).deny
                        );
                    } catch (error) {
                        reject(error);
                    }
                });
            }
        );
        call.on("error", reject);
        call.end(JSON.stringify({ outcome }));
    });
}

type PushAnswer = {
    permissionDecision?: string;
    updatedInput?: { outcome?: unknown };
};

/**
 * Answers one PreToolUse call of `complete_stage`: an empty string lets it through. The push
 * check comes first, because it may refuse the call or change its outcome, and what is left to
 * verify is the outcome it let through.
 */
export async function handleGateInput(
    raw: string,
    config: GateConfig,
    checkPush: (call: string) => Promise<string> = () => Promise.resolve("")
): Promise<string> {
    const input = JSON.parse(raw) as { tool_input?: { outcome?: unknown } };
    const pushOutput = await checkPush(raw);
    const push: PushAnswer | null =
        pushOutput === "" ? null : JSON.parse(pushOutput).hookSpecificOutput;
    if (push?.permissionDecision === "deny") {
        return pushOutput;
    }
    const asked = push?.updatedInput ?? input.tool_input;
    const deny = await askRunner(config, asked?.outcome);
    return deny === null ? pushOutput : denyOutput(deny);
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

/** A failure exits with 1, which the session's `onFailure: "block"` turns into a refusal. */
async function main(): Promise<void> {
    try {
        const config = JSON.parse(
            readFileSync(process.argv[2] ?? "", "utf8")
        ) as GateConfig;
        const hookConfigFile = process.argv[3];
        const output = await handleGateInput(
            readFileSync(0, "utf8"),
            config,
            hookConfigFile === undefined
                ? undefined
                : (call) => answerFromConfig(call, hookConfigFile)
        );
        await new Promise<void>((resolve) => {
            process.stdout.write(output, () => resolve());
        });
    } catch (error) {
        process.stderr.write(`stage gate: ${(error as Error).message}\n`);
        process.exit(1);
    }
    process.exit(0);
}

if (isEntryPoint()) {
    main();
}
