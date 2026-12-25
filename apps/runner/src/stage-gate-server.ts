import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { createStageGate, type StageGateInput } from "./stage-gate.ts";

export type GateConfig = { port: number; token: string };

export const GATE_TOKEN_HEADER = "x-gate-token";
export const GATE_CONFIG_FILE = "gate.json";
const TOKEN_BYTES = 32;
const PRIVATE_FILE_MODE = 0o600;
const HTTP_FORBIDDEN = 403;
const HTTP_ERROR = 500;

async function outcomeOf(request: IncomingMessage): Promise<unknown> {
    let raw = "";
    for await (const chunk of request) {
        raw += chunk;
    }
    return (JSON.parse(raw) as { outcome?: unknown }).outcome;
}

/** The door the `complete_stage` hook knocks on: loopback only, with a token of this run. */
export async function openStageGate(
    input: StageGateInput & { runDir: string }
): Promise<{ shutdown: () => Promise<void> }> {
    const gate = createStageGate(input);
    const token = randomBytes(TOKEN_BYTES).toString("hex");
    const server = createServer(async (request, response) => {
        if (
            request.method !== "POST" ||
            request.url !== "/close" ||
            request.headers[GATE_TOKEN_HEADER] !== token
        ) {
            response.writeHead(HTTP_FORBIDDEN).end();
            return;
        }
        try {
            const deny = await gate.close(await outcomeOf(request));
            response.end(JSON.stringify({ deny }));
        } catch (error) {
            input.log(`erro na verificação: ${(error as Error).message}`);
            response.writeHead(HTTP_ERROR).end();
        }
    });
    // A verification lasts longer than the default limit on one request.
    server.requestTimeout = 0;
    await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    const configFile = path.join(input.runDir, GATE_CONFIG_FILE);
    const config: GateConfig = {
        port: (server.address() as AddressInfo).port,
        token,
    };
    await writeFile(configFile, JSON.stringify(config), {
        mode: PRIVATE_FILE_MODE,
    });
    return {
        async shutdown() {
            await gate.shutdown();
            server.closeAllConnections();
            server.close();
        },
    };
}
