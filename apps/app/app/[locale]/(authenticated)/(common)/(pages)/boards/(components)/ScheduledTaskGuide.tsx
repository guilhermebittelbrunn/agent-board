import { SCHEDULED_TASK_PROMPT } from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { RunnerCommandLine } from "./RunnerCommandLine";

type ScheduledTaskGuideProps = {
    boardsDictionary: BoardsDictionary;
    apiUrl: string;
};

function hostOf(apiUrl: string): string | null {
    try {
        return new URL(apiUrl).host;
    } catch {
        return null;
    }
}

export function ScheduledTaskGuide({
    boardsDictionary,
    apiUrl,
}: ScheduledTaskGuideProps) {
    const guideCopy = boardsDictionary.credentials.cloud.guide;
    const registerCopy = boardsDictionary.credentials.register;
    const stepsCopy = guideCopy.steps;

    return (
        <details className="group rounded-lg border bg-card text-sm">
            <summary className="cursor-pointer rounded-lg px-4 py-3 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {guideCopy.title}
            </summary>
            <div className="flex flex-col gap-3 border-t px-4 py-3">
                <ol className="flex list-decimal flex-col gap-2 text-pretty pl-5 text-muted-foreground">
                    <li>{stepsCopy.create}</li>
                    <li>{stepsCopy.prompt}</li>
                    <li>{stepsCopy.model}</li>
                    <li>
                        {fillMessage(stepsCopy.environment, {
                            host: hostOf(apiUrl) ?? guideCopy.hostUnknown,
                        })}
                    </li>
                    <li>{stepsCopy.trigger}</li>
                </ol>
                <div className="flex flex-col gap-1">
                    <span className="font-medium text-xs">
                        {guideCopy.promptLabel}
                    </span>
                    <RunnerCommandLine
                        boardsDictionary={boardsDictionary}
                        command={SCHEDULED_TASK_PROMPT}
                        labels={{
                            copy: guideCopy.copy,
                            copied: guideCopy.copied,
                            copyFailed: registerCopy.copyFailed,
                            copyAria: guideCopy.copyAria,
                        }}
                        multiline
                    />
                </div>
            </div>
        </details>
    );
}
