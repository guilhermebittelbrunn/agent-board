import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@repo/design-system/components/ui/accordion";
import { TextWithCode } from "@/shared/components/ui/TextWithCode";
import type { RunnerProblem } from "@/shared/lib/runnerGuide";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { GuideCommands, OfficialPageLink } from "./GuideCommands";

export function RunnerProblems({
    problems,
    boardsDictionary,
}: {
    problems: RunnerProblem[];
    boardsDictionary: BoardsDictionary;
}) {
    const copy = boardsDictionary.credentials.register.problems;
    return (
        <div className="flex min-w-0 flex-col border-t pt-4 text-sm">
            <p className="font-medium">{copy.title}</p>
            <Accordion type="multiple">
                {problems.map((problem) => {
                    const text = copy.items[problem.id];
                    const fix = "fix" in text ? text.fix : null;
                    return (
                        <AccordionItem key={problem.id} value={problem.id}>
                            <AccordionTrigger className="min-w-0 py-3">
                                <span className="flex min-w-0 flex-col gap-1">
                                    <span>{text.title}</span>
                                    <span className="break-words font-normal text-muted-foreground text-xs">
                                        <TextWithCode>
                                            {text.symptom}
                                        </TextWithCode>
                                    </span>
                                </span>
                            </AccordionTrigger>
                            <AccordionContent className="flex min-w-0 flex-col gap-2">
                                <p className="text-pretty">
                                    <span className="font-medium">
                                        {copy.cause}:{" "}
                                    </span>
                                    <TextWithCode>{text.cause}</TextWithCode>
                                </p>
                                {fix ? (
                                    <p className="text-pretty">
                                        <span className="font-medium">
                                            {copy.fix}:{" "}
                                        </span>
                                        <TextWithCode>{fix}</TextWithCode>
                                    </p>
                                ) : (
                                    <p className="font-medium">{copy.fix}</p>
                                )}
                                <GuideCommands
                                    boardsDictionary={boardsDictionary}
                                    commands={problem.commands}
                                />
                                {problem.link ? (
                                    <OfficialPageLink
                                        boardsDictionary={boardsDictionary}
                                        href={problem.link}
                                    />
                                ) : null}
                            </AccordionContent>
                        </AccordionItem>
                    );
                })}
            </Accordion>
        </div>
    );
}
