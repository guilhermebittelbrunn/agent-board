"use client";

import { getDictionary } from "@repo/internationalization/client";
import type { RunnerDTO, RunnerRegistrationDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { CalendarClockIcon, CpuIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { env } from "@/env";
import { Container } from "@/shared/components/ui/Container";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SectionMenuLayout } from "@/shared/components/ui/SectionMenuLayout";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { BoardBreadcrumb } from "../../../(components)/BoardBreadcrumb";
import { BoardSearchTrigger } from "../../../(components)/BoardSearchTrigger";
import { RevokeRunnerDialog } from "../../../(components)/RevokeRunnerDialog";
import { RunnerList } from "../../../(components)/RunnerList";
import { RunnerRegistrationPanel } from "../../../(components)/RunnerRegistrationPanel";
import { ScheduledTaskSection } from "../../../(components)/ScheduledTaskSection";
import { SettingsHelp } from "../../../(components)/SettingsHelp";
import { useExpired } from "../../../(hooks)/useExpired";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";
import { useRunnerCrud } from "../../../(hooks)/useRunnerCrud";

const API_URL = env.NEXT_PUBLIC_API_URL ?? "";

type OpenRegistration = RunnerRegistrationDTO & { knownIds: string[] };

export function BoardCredentialsClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const [registration, setRegistration] = useState<OpenRegistration | null>(
        null
    );
    const [runnerToRevoke, setRunnerToRevoke] = useState<RunnerDTO | null>(
        null
    );
    const expired = useExpired(registration?.expiresAt ?? null);

    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const [poll, setPoll] = useState(false);
    const {
        data: runners,
        isLoading: areRunnersLoading,
        error: runnersError,
    } = useListRunners({ poll });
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

    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const credentialsCopy = boardsDictionary.credentials;

    const error = boardError ?? runnersError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || areRunnersLoading;

    const generate = async () => {
        const created = await createRegistrationMutation.mutateAsync();
        setRegistration({
            ...created,
            knownIds: runners.map((runner) => runner.id),
        });
    };

    return (
        <Container
            header={
                <div className="flex flex-col gap-4">
                    <BoardBreadcrumb
                        boardId={id}
                        boardName={board?.name}
                        side={
                            <BoardSearchTrigger
                                boardsDictionary={boardsDictionary}
                                compact
                            />
                        }
                        trail={[{ label: boardsDictionary.nav.credentials }]}
                    />
                    <PageHeader
                        description={credentialsCopy.description}
                        title={credentialsCopy.title}
                    />
                </div>
            }
            loadError={
                loadError ??
                (board || isLoading ? null : credentialsCopy.loadError)
            }
            loading={isLoading}
        >
            {board ? (
                <>
                    <SectionMenuLayout
                        items={[
                            {
                                key: "runners",
                                label: credentialsCopy.menu.runners,
                                icon: <CpuIcon aria-hidden />,
                            },
                            {
                                key: "scheduled",
                                label: credentialsCopy.menu.scheduled,
                                icon: <CalendarClockIcon aria-hidden />,
                            },
                        ]}
                        label={credentialsCopy.menu.label}
                    >
                        {(section) => (
                            <>
                                {section === "runners" ? (
                                    <SettingsSection
                                        icon={<CpuIcon aria-hidden />}
                                        title={credentialsCopy.runners.title}
                                    >
                                        <SettingsHelp
                                            summary={
                                                credentialsCopy.runners
                                                    .descriptionShort
                                            }
                                        >
                                            {
                                                credentialsCopy.runners
                                                    .description
                                            }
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
                                            isGenerating={
                                                createRegistrationMutation.isPending
                                            }
                                            onGenerate={generate}
                                            registeredName={
                                                newRunner?.name ?? null
                                            }
                                            registration={registration}
                                        />
                                    </SettingsSection>
                                ) : null}
                                {section === "scheduled" ? (
                                    <ScheduledTaskSection
                                        apiUrl={API_URL}
                                        board={board}
                                        boardsDictionary={boardsDictionary}
                                    />
                                ) : null}
                            </>
                        )}
                    </SectionMenuLayout>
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
            ) : null}
        </Container>
    );
}
