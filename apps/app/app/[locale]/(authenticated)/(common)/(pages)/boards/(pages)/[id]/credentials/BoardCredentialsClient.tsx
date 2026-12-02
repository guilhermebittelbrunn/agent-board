"use client";

import { getDictionary } from "@repo/internationalization/client";
import type { RunnerDTO, RunnerRegistrationDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import {
    CalendarClockIcon,
    CpuIcon,
    KeyRoundIcon,
    PlayIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { env } from "@/env";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SectionMenuLayout } from "@/shared/components/ui/SectionMenuLayout";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { COMMON_ROUTES } from "../../../../../paths";
import { BoardSearchTrigger } from "../../../(components)/BoardSearchTrigger";
import { BoardSectionNav } from "../../../(components)/BoardSectionNav";
import { RevokeRunnerDialog } from "../../../(components)/RevokeRunnerDialog";
import { RunnerList } from "../../../(components)/RunnerList";
import { RunnerRegistrationPanel } from "../../../(components)/RunnerRegistrationPanel";
import { ScheduledTaskSection } from "../../../(components)/ScheduledTaskSection";
import { SettingsHelp } from "../../../(components)/SettingsHelp";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";
import { useRunnerCrud } from "../../../(hooks)/useRunnerCrud";

const API_URL = env.NEXT_PUBLIC_API_URL ?? "";

const CLOCK_TICK_MS = 1000;

type OpenRegistration = RunnerRegistrationDTO & { knownIds: string[] };

function useNow(active: boolean): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) {
            return;
        }
        const timer = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
        return () => clearInterval(timer);
    }, [active]);
    return now;
}

export function BoardCredentialsClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const [registration, setRegistration] = useState<OpenRegistration | null>(
        null
    );
    const [runnerToRevoke, setRunnerToRevoke] = useState<RunnerDTO | null>(
        null
    );
    const now = useNow(registration !== null);
    const expired =
        registration !== null && Date.parse(registration.expiresAt) <= now;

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
    const busy = runners.some((runner) => runner.currentRun !== null);
    useEffect(() => {
        setPoll(waiting || busy);
    }, [waiting, busy]);

    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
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
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                ]}
                center={
                    <BoardSectionNav
                        active="credentials"
                        boardId={id}
                        boardsDictionary={boardsDictionary}
                    />
                }
                page={board?.name ?? credentialsCopy.title}
                sideElement={
                    <BoardSearchTrigger
                        boardsDictionary={boardsDictionary}
                        compact
                    />
                }
            />
            <Container
                header={
                    <div className="flex flex-col gap-4">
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
                                    key: "execution",
                                    label: credentialsCopy.menu.execution,
                                    icon: <KeyRoundIcon aria-hidden />,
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
                                            title={
                                                credentialsCopy.runners.title
                                            }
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
                                                boardsDictionary={
                                                    boardsDictionary
                                                }
                                                canRevoke
                                                onRevoke={setRunnerToRevoke}
                                                runners={runners}
                                            />
                                            <RunnerRegistrationPanel
                                                apiUrl={API_URL}
                                                boardsDictionary={
                                                    boardsDictionary
                                                }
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
                                    {section === "execution" ? (
                                        <>
                                            <SettingsSection
                                                icon={<PlayIcon aria-hidden />}
                                                title={
                                                    credentialsCopy.howItRuns
                                                        .title
                                                }
                                            >
                                                <SettingsHelp
                                                    summary={
                                                        credentialsCopy
                                                            .howItRuns.summary
                                                    }
                                                >
                                                    {
                                                        credentialsCopy
                                                            .howItRuns.own
                                                    }{" "}
                                                    {
                                                        credentialsCopy
                                                            .howItRuns.refused
                                                    }
                                                </SettingsHelp>
                                            </SettingsSection>
                                            <SettingsSection
                                                icon={
                                                    <KeyRoundIcon aria-hidden />
                                                }
                                                title={
                                                    credentialsCopy.secrets
                                                        .title
                                                }
                                            >
                                                <SettingsHelp
                                                    summary={
                                                        credentialsCopy.secrets
                                                            .summary
                                                    }
                                                >
                                                    {
                                                        credentialsCopy.secrets
                                                            .body
                                                    }
                                                </SettingsHelp>
                                            </SettingsSection>
                                        </>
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
        </>
    );
}
