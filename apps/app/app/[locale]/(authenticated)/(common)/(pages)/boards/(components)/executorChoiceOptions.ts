import type { RadioOption } from "@repo/design-system/components/ui/radio-group-input";
import type {
    RequestedExecutor,
    StageExecutorOptions,
} from "@repo/kanban-contract";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

export type ExecutorChoiceCopy = BoardsDictionary["executorChoice"];

/** Automatic is always there; the other two appear as the options of the stage say. */
export function executorChoiceOptions(
    options: StageExecutorOptions,
    copy: ExecutorChoiceCopy
): RadioOption[] {
    const choices: RadioOption[] = [
        {
            value: "auto",
            label: copy.auto,
            description: copy.autoDescription,
        },
    ];
    if (options.local !== null) {
        choices.push({
            value: "local",
            label: copy.local,
            description:
                options.local === "busy"
                    ? copy.localBusy
                    : copy.localDescription,
        });
    }
    if (options.cloud) {
        choices.push({
            value: "cloud",
            label: copy.cloud,
            description: copy.cloudDescription,
        });
    }
    return choices;
}

export const executorChoiceLabel = (
    requested: RequestedExecutor,
    copy: ExecutorChoiceCopy
): string => copy[requested];
