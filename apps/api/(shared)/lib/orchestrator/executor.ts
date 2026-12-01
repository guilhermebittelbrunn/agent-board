import { isEmulated } from "@repo/auth/emulator";
import type { StageExecutor, StageExecutorKind } from "@repo/kanban-contract";
import db from "@/(shared)/infra/database";
import { issueRunToken } from "@/(shared)/lib/agent-contract/run-token";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { credentialRepository } from "@/(shared)/repositories/credential.repository";
import { cloudSettings } from "./cloud-config";
import { createCloudExecutor } from "./cloud-executor";

import {
    claimOutcome,
    createFakeExecutor,
    FAKE_EXECUTOR_SCRIPT_TABLE,
    type FakeOutcome,
    toFakeScript,
} from "./fake-executor";
import { createLocalExecutor } from "./local-executor";

async function claimFromScript(
    cardId: string,
    runId: string
): Promise<FakeOutcome | null> {
    const ref = db.collection(FAKE_EXECUTOR_SCRIPT_TABLE).doc(cardId);
    return await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const claimed = claimOutcome(toFakeScript(snapshot.data()), runId);
        if (claimed === null) {
            return null;
        }
        transaction.set(ref, claimed.script);
        return claimed.outcome;
    });
}

let fakeExecutor: StageExecutor | null = null;
const localExecutor = createLocalExecutor();
let cloudExecutor: StageExecutor | null = null;

function getCloudExecutor(): StageExecutor | null {
    const settings = cloudSettings();
    if (settings === null) {
        return null;
    }
    const { key, apiUrl } = settings;
    cloudExecutor ??= createCloudExecutor({
        openTask: (owner) => credentialRepository.openScheduledTask(owner, key),
        issueToken: issueRunToken,
        recordCheck: (owner, status, now) =>
            credentialRepository.recordCheck(owner, status, now),
        fetch: (...args) => fetch(...args),
        apiUrl,
        now: () => new Date(),
    });
    return cloudExecutor;
}

export function getStageExecutor(
    kind: StageExecutorKind
): StageExecutor | null {
    if (kind === "local") {
        return localExecutor;
    }
    if (kind === "cloud") {
        return getCloudExecutor();
    }
    if (!isEmulated()) {
        return null;
    }
    fakeExecutor ??= createFakeExecutor({
        claim: claimFromScript,
        async note(input, markdown) {
            if (input.kind === "discovery") {
                return;
            }
            await cardEventRepository.appendAgentEvent(
                { id: input.cardId },
                {
                    boardId: input.boardId,
                    cardId: input.cardId,
                    stageKey: input.stageKey,
                    lane: "stage",
                    type: "update",
                    author: {
                        kind: "agent",
                        name: input.agent ?? input.command,
                    },
                    markdown,
                    runId: input.runId,
                    cycleId: input.cycleId,
                }
            );
        },
    });
    return fakeExecutor;
}
