import type { BoardConfig } from "@repo/kanban-contract";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type BoardSandboxSummaryProps = {
    sandbox: BoardConfig["sandbox"];
    boardsDictionary: BoardsDictionary;
};

export function BoardSandboxSummary({
    sandbox,
    boardsDictionary,
}: BoardSandboxSummaryProps) {
    const sandboxCopy = boardsDictionary.settings.sandbox;
    const hasDomains = sandbox.allowedDomains.length > 0;

    return (
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1">
                <dt className="text-muted-foreground text-xs">
                    {sandboxCopy.status}
                </dt>
                <dd className="text-sm">
                    {sandbox.enabled ? sandboxCopy.on : sandboxCopy.off}
                </dd>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
                <dt className="text-muted-foreground text-xs">
                    {sandboxCopy.domains}
                </dt>
                <dd
                    className={
                        hasDomains
                            ? "break-all font-mono text-[13px]"
                            : "text-sm"
                    }
                    translate={hasDomains ? "no" : undefined}
                >
                    {hasDomains
                        ? sandbox.allowedDomains.join(", ")
                        : boardsDictionary.wizard.rules.none}
                </dd>
            </div>
        </dl>
    );
}
