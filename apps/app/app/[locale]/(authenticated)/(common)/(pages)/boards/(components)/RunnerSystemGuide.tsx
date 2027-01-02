import { buttonVariants } from "@repo/design-system/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import { cn } from "@repo/design-system/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { TextWithCode } from "@/shared/components/ui/TextWithCode";
import type { MachineSystem } from "@/shared/lib/machineSystem";
import { RUNNER_SETUP_COMMANDS } from "@/shared/lib/runnerCommands";
import { RUNNER_GUIDES } from "@/shared/lib/runnerGuide";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { GuideCommands, GuideItemList } from "./GuideCommands";
import { RunnerProblems } from "./RunnerProblems";

/** Before you start, and install; Windows adds WSL2 in front. */
const NATIVE_FIRST_STEPS = 2;

export function SetupStep({
    title,
    why,
    children,
}: {
    title: string;
    why: string;
    children?: ReactNode;
}) {
    return (
        <li className="min-w-0 pl-1 marker:font-mono marker:text-muted-foreground marker:text-xs">
            <div className="flex min-w-0 flex-col gap-1.5">
                <p className="font-medium">{title}</p>
                <p className="text-pretty text-muted-foreground">
                    <TextWithCode>{why}</TextWithCode>
                </p>
                {children}
            </div>
        </li>
    );
}

type RunnerSystemGuideProps = {
    system: MachineSystem;
    hasRunners: boolean;
    firstStepsOpen: boolean;
    onFirstStepsOpenChange: (open: boolean) => void;
    registerStep: ReactNode;
    boardsDictionary: BoardsDictionary;
};

export function RunnerSystemGuide({
    system,
    hasRunners,
    firstStepsOpen,
    onFirstStepsOpenChange,
    registerStep,
    boardsDictionary,
}: RunnerSystemGuideProps) {
    const registerCopy = boardsDictionary.credentials.register;
    const guide = RUNNER_GUIDES[system];
    const shared = (...commands: string[]) =>
        commands.map((command) => ({ command, terminal: guide.terminal }));
    const firstStepsCount = NATIVE_FIRST_STEPS + (guide.wsl ? 1 : 0);

    const firstSteps = (
        <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm">
            {guide.wsl ? (
                <SetupStep
                    title={registerCopy.wsl.title}
                    why={registerCopy.wsl.why}
                >
                    <GuideItemList
                        boardsDictionary={boardsDictionary}
                        items={guide.wsl}
                        texts={registerCopy.wsl.items}
                    />
                </SetupStep>
            ) : null}
            <SetupStep
                title={registerCopy.prerequisites.title}
                why={registerCopy.prerequisites.why}
            >
                <GuideItemList
                    boardsDictionary={boardsDictionary}
                    items={guide.prerequisites}
                    texts={registerCopy.prerequisites.items}
                />
            </SetupStep>
            <SetupStep
                title={registerCopy.install.title}
                why={registerCopy.install.why}
            >
                <GuideCommands
                    boardsDictionary={boardsDictionary}
                    commands={shared(
                        guide.clone,
                        RUNNER_SETUP_COMMANDS.install
                    )}
                />
            </SetupStep>
        </ol>
    );

    return (
        <div className="flex min-w-0 flex-col gap-5">
            {hasRunners ? (
                <Collapsible
                    className="flex min-w-0 flex-col gap-3"
                    onOpenChange={onFirstStepsOpenChange}
                    open={firstStepsOpen}
                >
                    <CollapsibleTrigger
                        // Through tailwind-merge, so the button's `whitespace-nowrap` is dropped.
                        className={cn(
                            buttonVariants({ variant: "ghost" }),
                            "group -ml-2 h-auto w-fit max-w-full shrink gap-2 whitespace-normal px-2 py-1 text-left font-medium text-sm [&[data-state=open]>svg]:rotate-180"
                        )}
                    >
                        {registerCopy.firstTime}
                        <ChevronDownIcon
                            aria-hidden
                            className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-(--ease-out)"
                        />
                    </CollapsibleTrigger>
                    <CollapsibleContent>{firstSteps}</CollapsibleContent>
                </Collapsible>
            ) : (
                firstSteps
            )}
            <ol
                className="flex list-decimal flex-col gap-4 pl-5 text-sm"
                start={firstStepsCount + 1}
            >
                {registerStep}
                <SetupStep
                    title={registerCopy.startStep.title}
                    why={registerCopy.startStep.why}
                >
                    <GuideCommands
                        boardsDictionary={boardsDictionary}
                        commands={shared(RUNNER_SETUP_COMMANDS.start)}
                    />
                </SetupStep>
                <SetupStep
                    title={registerCopy.service.title}
                    why={registerCopy.service.why[system]}
                >
                    <GuideCommands
                        boardsDictionary={boardsDictionary}
                        commands={shared(RUNNER_SETUP_COMMANDS.service)}
                    />
                    {guide.linger ? (
                        <>
                            <p className="text-pretty text-muted-foreground">
                                {registerCopy.service.linger}
                            </p>
                            <GuideCommands
                                boardsDictionary={boardsDictionary}
                                commands={shared(guide.linger)}
                            />
                        </>
                    ) : null}
                </SetupStep>
                <SetupStep
                    title={registerCopy.parallel.title}
                    why={registerCopy.parallel.why}
                >
                    <GuideCommands
                        boardsDictionary={boardsDictionary}
                        commands={shared(RUNNER_SETUP_COMMANDS.list)}
                    />
                </SetupStep>
            </ol>
            <div className="flex min-w-0 flex-col gap-1.5 border-t pt-4 text-sm">
                <p className="font-medium">{registerCopy.update.title}</p>
                <p className="text-pretty text-muted-foreground">
                    <TextWithCode>{registerCopy.update.why}</TextWithCode>
                </p>
                <GuideCommands
                    boardsDictionary={boardsDictionary}
                    commands={shared(RUNNER_SETUP_COMMANDS.update)}
                />
            </div>
            <RunnerProblems
                boardsDictionary={boardsDictionary}
                problems={guide.problems}
            />
        </div>
    );
}
