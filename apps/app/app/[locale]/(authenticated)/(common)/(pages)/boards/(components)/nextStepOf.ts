import { type BoardConfig, isDiscarding } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import type { RunnerAvailability } from "@/shared/lib/runnerAvailability";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { type CardTurnStatus, retryWhen } from "./cardTurnStatus";
import { stageColumnName } from "./stageColumnName";

export type NextStepTone = "runner" | "waiting" | "you" | "failed" | "none";

export type NextStep = {
    tone: NextStepTone;
    message: string;
    /** No runner of the person is online, so the screen shows how to start one. */
    needsRunner: boolean;
};

export type NextStepInput = {
    card: CardDTO;
    status: CardTurnStatus;
    config: Pick<BoardConfig, "stages">;
    /** `null` while the person's runners are still loading, so no "none online" too early. */
    availability: RunnerAvailability | null;
    /** Date and time of an instant in the display zone. */
    formatDateTime: (instant: string) => string;
};

const pullRequestOpenMessage = (
    card: CardDTO,
    stepCopy: BoardsDictionary["cardDetail"]["nextStep"]
) =>
    isDiscarding(card)
        ? stepCopy.pullRequestOpenDiscard
        : stepCopy.pullRequestOpen;

/** One sentence for what happens next on the card. */
export function nextStepOf(
    { card, status, config, availability, formatDateTime }: NextStepInput,
    boardsDictionary: BoardsDictionary
): NextStep {
    const stepCopy = boardsDictionary.cardDetail.nextStep;
    const columnOf = (stageKey: string | null | undefined) =>
        stageColumnName(config, stageKey ?? null, boardsDictionary) ??
        stepCopy.unknownStage;
    const column = columnOf(card.stageKey);
    const offline = availability?.tone === "offline";

    switch (status.kind) {
        case "running":
            return {
                tone: "runner",
                needsRunner: false,
                message: status.runnerName
                    ? fillMessage(stepCopy.running, {
                          runner: status.runnerName,
                          column,
                      })
                    : fillMessage(stepCopy.runningBoard, { column }),
            };
        case "retry": {
            const when = retryWhen(status.inMs, boardsDictionary);
            return {
                tone: "waiting",
                needsRunner: offline,
                message: fillMessage(
                    offline ? stepCopy.retryOffline : stepCopy.retry,
                    { column, when }
                ),
            };
        }
        case "usage_limit":
            return {
                tone: "waiting",
                needsRunner: offline,
                message: fillMessage(
                    offline ? stepCopy.usageLimitOffline : stepCopy.usageLimit,
                    { column, when: formatDateTime(status.resumeAt) }
                ),
            };
        case "queued":
            return {
                tone: "waiting",
                needsRunner: false,
                message: fillMessage(stepCopy.queued, { column }),
            };
        case "dispatch_paused":
            return {
                tone: "waiting",
                needsRunner: false,
                message: fillMessage(stepCopy.dispatchPaused, { column }),
            };
        case "waiting_runner": {
            let template = stepCopy.waitingRunner;
            if (offline) {
                template = stepCopy.waitingRunnerOffline;
            } else if (availability?.tone === "busy") {
                template = stepCopy.waitingRunnerBusy;
            }
            return {
                tone: "waiting",
                needsRunner: offline,
                message: fillMessage(template, { column }),
            };
        }
        case "failed":
            return {
                tone: "failed",
                needsRunner: false,
                message: fillMessage(stepCopy.failed, {
                    column: columnOf(card.lastRun?.stageKey ?? card.stageKey),
                }),
            };
        case "your_turn":
            return {
                tone: "you",
                needsRunner: false,
                message:
                    status.reason === "approve"
                        ? fillMessage(stepCopy.approve, {
                              column: columnOf(card.lastRun?.stageKey),
                              next: column,
                          })
                        : stepCopy[status.reason],
            };
        case "pull_request_open":
            return {
                tone: "waiting",
                needsRunner: false,
                message: pullRequestOpenMessage(card, stepCopy),
            };
        default:
            return { tone: "none", needsRunner: false, message: stepCopy.none };
    }
}
