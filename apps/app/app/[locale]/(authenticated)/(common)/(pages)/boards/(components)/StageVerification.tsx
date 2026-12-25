import { Badge } from "@repo/design-system/components/ui/badge";
import { buttonVariants } from "@repo/design-system/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import {
    STAGE_VERIFICATION_MAX_FAILURES,
    type StageVerificationReport,
} from "@repo/kanban-contract";
import { ChevronDownIcon } from "lucide-react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { formatRunDuration } from "./cardRunLabels";

type StageVerificationProps = {
    verification: StageVerificationReport;
    boardsDictionary: BoardsDictionary;
};

export function StageVerification({
    verification,
    boardsDictionary,
}: StageVerificationProps) {
    const copy = boardsDictionary.cardDetail.verification;

    return (
        <div className="flex min-w-0 flex-col items-start gap-1.5 border-b pb-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-medium text-sm">{copy.title}</h3>
                {verification.measured ? (
                    <>
                        <Badge
                            variant={
                                verification.status === "passed"
                                    ? "success"
                                    : "destructive"
                            }
                        >
                            {copy[verification.status]}
                        </Badge>
                        {verification.status === "passed" ? null : (
                            <span className="text-muted-foreground text-xs tabular-nums">
                                {fillMessage(copy.failures, {
                                    count: verification.failures,
                                    max: STAGE_VERIFICATION_MAX_FAILURES,
                                })}
                            </span>
                        )}
                        {verification.status === "passed" ||
                        verification.exitCode === null ? null : (
                            <span className="text-muted-foreground text-xs tabular-nums">
                                {fillMessage(copy.exitCode, {
                                    code: verification.exitCode,
                                })}
                            </span>
                        )}
                        <span className="text-muted-foreground text-xs tabular-nums">
                            {formatRunDuration(
                                verification.durationMs,
                                boardsDictionary.cardDetail.runs
                            )}
                        </span>
                    </>
                ) : (
                    <Badge variant="outline">{copy.notMeasured}</Badge>
                )}
            </div>
            {verification.measured ? null : (
                <p className="max-w-[70ch] text-muted-foreground text-sm">
                    {copy.reasons[verification.reason]}
                </p>
            )}
            <code
                className="max-w-full break-all font-mono text-xs"
                translate="no"
            >
                {verification.command}
            </code>
            {verification.measured &&
            verification.status === "passed" &&
            verification.failures > 0 ? (
                <p className="text-muted-foreground text-xs">
                    {copy.passedAfterFailure}
                </p>
            ) : null}
            {verification.measured && verification.status !== "passed" ? (
                <VerificationOutput copy={copy} output={verification.output} />
            ) : null}
        </div>
    );
}

function VerificationOutput({
    output,
    copy,
}: {
    output: string;
    copy: BoardsDictionary["cardDetail"]["verification"];
}) {
    if (output === "") {
        return <p className="text-muted-foreground text-xs">{copy.noOutput}</p>;
    }
    return (
        <Collapsible className="flex w-full min-w-0 flex-col items-start gap-2">
            <CollapsibleTrigger
                className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className:
                        "-ml-2 gap-2 px-2 [&[data-state=open]>svg]:rotate-180",
                })}
            >
                {copy.output}
                <ChevronDownIcon
                    aria-hidden
                    className="size-4 transition-transform duration-150 ease-(--ease-out) motion-reduce:transition-none"
                />
            </CollapsibleTrigger>
            <CollapsibleContent className="w-full min-w-0">
                <section
                    aria-label={copy.outputLabel}
                    className="max-h-72 w-full overflow-auto rounded-md border border-border bg-muted p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    // biome-ignore lint/a11y/noNoninteractiveTabindex: the log scrolls on its own, and only a focused region scrolls by keyboard
                    tabIndex={0}
                >
                    <pre className="font-mono text-xs" translate="no">
                        {output}
                    </pre>
                </section>
            </CollapsibleContent>
        </Collapsible>
    );
}
