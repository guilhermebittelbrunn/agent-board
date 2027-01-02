"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@repo/design-system/components/ui/tabs";
import { cn } from "@repo/design-system/lib/utils";
import type { RunnerRegistrationDTO } from "@repo/sdk/src/types";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { TextWithCode } from "@/shared/components/ui/TextWithCode";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import {
    MACHINE_SYSTEMS,
    type MachineSystem,
} from "@/shared/lib/machineSystem";
import { runnerRegisterCommand } from "@/shared/lib/runnerCommands";
import { type MachineTerminal, RUNNER_GUIDES } from "@/shared/lib/runnerGuide";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { GuideCommands } from "./GuideCommands";
import { RunnerSystemGuide, SetupStep } from "./RunnerSystemGuide";

function RegistrationStatus({
    expired,
    registeredName,
    registerCopy,
}: {
    expired: boolean;
    registeredName: string | null;
    registerCopy: BoardsDictionary["credentials"]["register"];
}) {
    let statusLine = registerCopy.waiting;
    if (registeredName) {
        statusLine = fillMessage(registerCopy.registered, {
            name: registeredName,
        });
    } else if (expired) {
        statusLine = "";
    }

    return (
        <output
            aria-live="polite"
            className={cn(
                "flex items-center gap-2 text-sm",
                registeredName ? "text-success" : "text-muted-foreground"
            )}
        >
            {statusLine ? (
                <span
                    aria-hidden
                    className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        registeredName
                            ? "bg-success"
                            : "bg-signal motion-safe:animate-pulse"
                    )}
                />
            ) : null}
            {statusLine}
        </output>
    );
}

type RegisterStepProps = {
    registration: RunnerRegistrationDTO | null;
    expired: boolean;
    registeredName: string | null;
    apiUrl: string;
    canGenerate: boolean;
    isGenerating: boolean;
    boardsDictionary: BoardsDictionary;
    onGenerate: () => void;
};

function RegisterStep({
    terminal,
    registration,
    expired,
    registeredName,
    apiUrl,
    canGenerate,
    isGenerating,
    boardsDictionary,
    onGenerate,
}: RegisterStepProps & { terminal: MachineTerminal | undefined }) {
    const registerCopy = boardsDictionary.credentials.register;
    const formatDateTime = useFormatDisplayDateTime();

    return (
        <SetupStep
            title={registerCopy.registerStep.title}
            why={registerCopy.registerStep.why}
        >
            {registration ? (
                <>
                    <GuideCommands
                        boardsDictionary={boardsDictionary}
                        commands={[
                            {
                                command: runnerRegisterCommand(
                                    registration.code,
                                    apiUrl
                                ),
                                terminal,
                            },
                        ]}
                    />
                    <p
                        className={cn(
                            "text-xs tabular-nums",
                            expired ? "text-warning" : "text-muted-foreground"
                        )}
                    >
                        {expired
                            ? registerCopy.expired
                            : fillMessage(registerCopy.expiresAt, {
                                  time: formatDateTime(registration.expiresAt),
                              })}
                    </p>
                </>
            ) : (
                <p className="text-muted-foreground text-xs">
                    {registerCopy.registerStep.hint}
                </p>
            )}
            <Button
                className="self-start"
                disabled={!canGenerate}
                icon={<PlusIcon aria-hidden />}
                loading={isGenerating}
                onClick={onGenerate}
                size="sm"
                type="button"
                variant={registration ? "outline" : "default"}
            >
                {isGenerating ? registerCopy.generating : registerCopy.generate}
            </Button>
            {registration ? (
                <RegistrationStatus
                    expired={expired}
                    registerCopy={registerCopy}
                    registeredName={registeredName}
                />
            ) : null}
        </SetupStep>
    );
}

type RunnerRegistrationPanelProps = RegisterStepProps & {
    hasRunners: boolean;
    initialSystem: MachineSystem;
};

/**
 * The whole setup of a local runner, one tab per operating system. Someone who already has a
 * runner sees the first-time steps folded, since they only repeat on a new machine.
 */
export function RunnerRegistrationPanel({
    hasRunners,
    initialSystem,
    ...registerStepProps
}: RunnerRegistrationPanelProps) {
    const { boardsDictionary } = registerStepProps;
    const registerCopy = boardsDictionary.credentials.register;
    const [system, setSystem] = useState<MachineSystem>(initialSystem);
    const [firstStepsOpen, setFirstStepsOpen] = useState(false);

    return (
        <section
            aria-labelledby="runner-register-title"
            className="flex min-w-0 flex-col gap-5 rounded-lg border bg-card px-4 py-4 sm:px-5"
        >
            <div className="flex flex-col gap-1">
                <h3
                    className="font-semibold text-sm"
                    id="runner-register-title"
                >
                    {hasRunners
                        ? registerCopy.titleAnother
                        : registerCopy.title}
                </h3>
                <p className="text-pretty text-muted-foreground text-sm">
                    <TextWithCode>{registerCopy.intro}</TextWithCode>
                </p>
            </div>
            <Tabs
                className="min-w-0 gap-4"
                onValueChange={(value) => setSystem(value as MachineSystem)}
                value={system}
            >
                <TabsList
                    aria-label={registerCopy.systems.label}
                    className="w-full sm:w-fit"
                >
                    {MACHINE_SYSTEMS.map((value) => (
                        <TabsTrigger key={value} value={value}>
                            {registerCopy.systems.tabs[value]}
                        </TabsTrigger>
                    ))}
                </TabsList>
                {MACHINE_SYSTEMS.map((value) => (
                    <TabsContent className="min-w-0" key={value} value={value}>
                        <RunnerSystemGuide
                            boardsDictionary={boardsDictionary}
                            firstStepsOpen={firstStepsOpen}
                            hasRunners={hasRunners}
                            onFirstStepsOpenChange={setFirstStepsOpen}
                            registerStep={
                                <RegisterStep
                                    {...registerStepProps}
                                    terminal={RUNNER_GUIDES[value].terminal}
                                />
                            }
                            system={value}
                        />
                    </TabsContent>
                ))}
            </Tabs>
        </section>
    );
}
