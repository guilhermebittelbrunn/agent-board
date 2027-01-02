"use client";

import { getDictionary } from "@repo/internationalization/client";
import type {
    BoardViewDTO,
    RunnerDTO,
    RunnerRegistrationDTO,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { CpuIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { env } from "@/env";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useListRunners } from "@/shared/hooks/useListRunners";
import type { MachineSystem } from "@/shared/lib/machineSystem";
import { useExpired } from "../(hooks)/useExpired";
import { useRunnerCrud } from "../(hooks)/useRunnerCrud";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { RevokeRunnerDialog } from "./RevokeRunnerDialog";
import { RunnerList } from "./RunnerList";
import { RunnerRegistrationPanel } from "./RunnerRegistrationPanel";
import { SettingsHelp } from "./SettingsHelp";

const API_URL = env.NEXT_PUBLIC_API_URL ?? "";

type OpenRegistration = RunnerRegistrationDTO & { knownIds: string[] };

type BoardRunnersSectionProps = {
    board: Pick<BoardViewDTO, "id" | "config">;
    boardsDictionary: BoardsDictionary;
    initialSystem: MachineSystem;
};

export function BoardRunnersSection({
    board,
    boardsDictionary,
    initialSystem,
}: BoardRunnersSectionProps) {
    const { locale } = getDictionary();
    const runnersCopy = boardsDictionary.credentials.runners;
    const [registration, setRegistration] = useState<OpenRegistration | null>(
        null
    );
    const [runnerToRevoke, setRunnerToRevoke] = useState<RunnerDTO | null>(
        null
    );
    const expired = useExpired(registration?.expiresAt ?? null);
    const [poll, setPoll] = useState(false);
    const { data: runners, error } = useListRunners({ poll });
    const { createRegistrationMutation, revokeMutation } = useRunnerCrud();

    const newRunner = registration
        ? (runners.find(
              (runner) => !registration.knownIds.includes(runner.id)
          ) ?? null)
        : null;
    const waiting = registration !== null && !expired && newRunner === null;
    const busy = runners.some((runner) => runner.currentRuns.length > 0);
    useEffect(() => {
        setPoll(waiting || busy);
    }, [waiting, busy]);

    const generate = async () => {
        const created = await createRegistrationMutation.mutateAsync();
        setRegistration({
            ...created,
            knownIds: runners.map((runner) => runner.id),
        });
    };

    if (error) {
        return (
            <p className="text-destructive text-sm" role="alert">
                {handleClientError(new FormattedError(error, locale))}
            </p>
        );
    }

    return (
        <>
            <SettingsSection
                icon={<CpuIcon aria-hidden />}
                title={runnersCopy.title}
            >
                <SettingsHelp summary={runnersCopy.descriptionShort}>
                    {runnersCopy.description}
                </SettingsHelp>
                <RunnerList
                    board={board}
                    boardsDictionary={boardsDictionary}
                    canRevoke
                    onRevoke={setRunnerToRevoke}
                    runners={runners}
                />
                <RunnerRegistrationPanel
                    apiUrl={API_URL}
                    boardsDictionary={boardsDictionary}
                    canGenerate
                    expired={expired}
                    hasRunners={runners.length > 0}
                    initialSystem={initialSystem}
                    isGenerating={createRegistrationMutation.isPending}
                    onGenerate={generate}
                    registeredName={newRunner?.name ?? null}
                    registration={registration}
                />
            </SettingsSection>
            <RevokeRunnerDialog
                boardsDictionary={boardsDictionary}
                isPending={revokeMutation.isPending}
                onCancel={() => setRunnerToRevoke(null)}
                onConfirm={(runner) =>
                    revokeMutation.mutate(runner, {
                        onSettled: () => setRunnerToRevoke(null),
                    })
                }
                runner={runnerToRevoke}
            />
        </>
    );
}
