"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import {
    canConfigureBoard,
    canEditCycleSchedule,
    canManageMembers,
} from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import {
    CalendarClockIcon,
    CpuIcon,
    FileCode2Icon,
    HistoryIcon,
    LayersIcon,
    MessageSquareIcon,
    RefreshCwIcon,
    ShieldCheckIcon,
    TelescopeIcon,
    UsersIcon,
    WorkflowIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import type { ComponentProps, ReactNode } from "react";
import { env } from "@/env";
import { Container } from "@/shared/components/ui/Container";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SectionMenuLayout } from "@/shared/components/ui/SectionMenuLayout";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useMyAccount } from "@/shared/hooks/useMyAccount";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import type { MachineSystem } from "@/shared/lib/machineSystem";
import { BoardActivitySection } from "../../../(components)/BoardActivitySection";
import { BoardBreadcrumb } from "../../../(components)/BoardBreadcrumb";
import { BoardChatWebhookSection } from "../../../(components)/BoardChatWebhookSection";
import { BoardCycleScheduleForm } from "../../../(components)/BoardCycleScheduleForm";
import { BoardDiscoverySettingsForm } from "../../../(components)/BoardDiscoverySettingsForm";
import { BoardFlowSettingsForm } from "../../../(components)/BoardFlowSettingsForm";
import { BoardKitVersionNotice } from "../../../(components)/BoardKitVersionNotice";
import { BoardMembersSection } from "../../../(components)/BoardMembersSection";
import { BoardReloadResult } from "../../../(components)/BoardReloadResult";
import { BoardRunnersSection } from "../../../(components)/BoardRunnersSection";
import { BoardSandboxSummary } from "../../../(components)/BoardSandboxSummary";
import { BoardSearchTrigger } from "../../../(components)/BoardSearchTrigger";
import { BoardStageSettingsForm } from "../../../(components)/BoardStageSettingsForm";
import { BoardStagesTable } from "../../../(components)/BoardStagesTable";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../../(components)/boardConfigIssueMessage";
import { ScheduledTaskSection } from "../../../(components)/ScheduledTaskSection";
import { SettingsHelp } from "../../../(components)/SettingsHelp";
import { shortSha } from "../../../(components)/shortSha";
import { useBoardCrud } from "../../../(hooks)/useBoardCrud";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";

const API_URL = env.NEXT_PUBLIC_API_URL ?? "";

type ReloadConfigButtonProps = {
    isPending: boolean;
    label: string;
    onReload: () => void;
};

function ReloadConfigButton({
    isPending,
    label,
    onReload,
}: ReloadConfigButtonProps) {
    return (
        <Button
            icon={<RefreshCwIcon aria-hidden />}
            loading={isPending}
            onClick={onReload}
            size="sm"
            type="button"
            variant="outline"
        >
            {label}
        </Button>
    );
}

type SourceSectionProps = {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
    canReload: boolean;
    isReloading: boolean;
    onReload: () => void;
    reloadResult: ComponentProps<typeof BoardReloadResult>["result"] | null;
};

function SourceSection({
    board,
    boardsDictionary,
    canReload,
    isReloading,
    onReload,
    reloadResult,
}: SourceSectionProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const settingsCopy = boardsDictionary.settings;

    return (
        <SettingsSection
            actions={
                canReload ? (
                    <ReloadConfigButton
                        isPending={isReloading}
                        label={settingsCopy.reload}
                        onReload={onReload}
                    />
                ) : null
            }
            description={fillMessage(settingsCopy.readAt, {
                ref: board.configSource.ref,
                sha: shortSha(board.configSource.sha),
                date: formatDateTime(board.configSource.readAt),
            })}
            icon={<FileCode2Icon aria-hidden />}
            title={settingsCopy.sourceTitle}
        >
            <SettingsHelp summary={settingsCopy.help.source.short}>
                {settingsCopy.help.source.full}
            </SettingsHelp>
            <code
                className="min-w-0 break-all rounded-sm bg-muted px-2 py-1 font-mono text-[13px]"
                translate="no"
            >
                {board.configSource.path}
            </code>
            <BoardKitVersionNotice
                board={board}
                boardsDictionary={boardsDictionary}
            />
            {reloadResult ? (
                <BoardReloadResult
                    boardsDictionary={boardsDictionary}
                    result={reloadResult}
                />
            ) : null}
        </SettingsSection>
    );
}

type StagesSectionProps = {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
    canEdit: boolean;
    isSaving: boolean;
    onSave: ComponentProps<typeof BoardStageSettingsForm>["onSave"];
};

function StagesSection({
    board,
    boardsDictionary,
    canEdit,
    isSaving,
    onSave,
}: StagesSectionProps) {
    const settingsCopy = boardsDictionary.settings;

    return (
        <>
            <SettingsSection
                icon={<LayersIcon aria-hidden />}
                title={settingsCopy.stagesTitle}
            >
                <SettingsHelp summary={settingsCopy.help.stages.short}>
                    {settingsCopy.help.stages.full}
                </SettingsHelp>
                <BoardStagesTable
                    boardsDictionary={boardsDictionary}
                    config={board.config}
                />
            </SettingsSection>
            <SettingsSection
                icon={<ShieldCheckIcon aria-hidden />}
                title={settingsCopy.sandbox.title}
            >
                <SettingsHelp summary={settingsCopy.help.sandbox.short}>
                    {settingsCopy.help.sandbox.full}
                </SettingsHelp>
                <BoardSandboxSummary
                    boardsDictionary={boardsDictionary}
                    sandbox={board.config.sandbox}
                />
            </SettingsSection>
            <BoardStageSettingsForm
                board={board}
                boardsDictionary={boardsDictionary}
                canEdit={canEdit}
                isSaving={isSaving}
                onSave={onSave}
            />
        </>
    );
}

function settingsMenuItems(
    settingsCopy: BoardsDictionary["settings"],
    canConfigure: boolean,
    canReadActivity: boolean
) {
    return [
        {
            key: "source",
            label: settingsCopy.menu.source,
            icon: <FileCode2Icon aria-hidden />,
        },
        {
            key: "stages",
            label: settingsCopy.menu.stages,
            icon: <LayersIcon aria-hidden />,
        },
        {
            key: "flow",
            label: settingsCopy.menu.flow,
            icon: <WorkflowIcon aria-hidden />,
        },
        {
            key: "cycle",
            label: settingsCopy.menu.cycle,
            icon: <CalendarClockIcon aria-hidden />,
        },
        {
            key: "discovery",
            label: settingsCopy.menu.discovery,
            icon: <TelescopeIcon aria-hidden />,
        },
        {
            key: "members",
            label: settingsCopy.menu.members,
            icon: <UsersIcon aria-hidden />,
        },
        {
            key: "runners",
            label: settingsCopy.menu.runners,
            icon: <CpuIcon aria-hidden />,
        },
        {
            key: "scheduled",
            label: settingsCopy.menu.scheduled,
            icon: <CalendarClockIcon aria-hidden />,
        },
        ...(canConfigure
            ? [
                  {
                      key: "chat",
                      label: settingsCopy.menu.chat,
                      icon: <MessageSquareIcon aria-hidden />,
                  },
              ]
            : []),
        ...(canReadActivity
            ? [
                  {
                      key: "activity",
                      label: settingsCopy.menu.activity,
                      icon: <HistoryIcon aria-hidden />,
                  },
              ]
            : []),
    ];
}

export function BoardSettingsClient({
    initialSystem,
}: {
    initialSystem: MachineSystem;
}) {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const { data: board, isLoading, error } = useFindBoardById(id);
    const {
        reloadBoardMutation,
        updateStageSettingsMutation,
        updateDiscoverySettingsMutation,
        updateFlowSettingsMutation,
        updateCycleScheduleMutation,
    } = useBoardCrud();
    const { data: account } = useMyAccount();
    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const settingsCopy = boardsDictionary.settings;

    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const role = board?.access.effectiveRole ?? null;
    const canReload = canConfigureBoard(role);
    const canReadActivity = canManageMembers(role);
    const canEditSchedule = canEditCycleSchedule(role);
    const reloadResult =
        reloadBoardMutation.data && reloadBoardMutation.variables === id
            ? reloadBoardMutation.data
            : null;

    const sectionContent: Record<string, ReactNode> = board
        ? {
              source: (
                  <SourceSection
                      board={board}
                      boardsDictionary={boardsDictionary}
                      canReload={canReload}
                      isReloading={reloadBoardMutation.isPending}
                      onReload={() => reloadBoardMutation.mutate(board.id)}
                      reloadResult={reloadResult}
                  />
              ),
              stages: (
                  <StagesSection
                      board={board}
                      boardsDictionary={boardsDictionary}
                      canEdit={canReload}
                      isSaving={updateStageSettingsMutation.isPending}
                      onSave={(body) =>
                          updateStageSettingsMutation.mutateAsync({
                              id: board.id,
                              body,
                          })
                      }
                  />
              ),
              flow: (
                  <BoardFlowSettingsForm
                      board={board}
                      boardsDictionary={boardsDictionary}
                      canEdit={canReload}
                      isSaving={updateFlowSettingsMutation.isPending}
                      onSave={(body) =>
                          updateFlowSettingsMutation.mutateAsync({
                              id: board.id,
                              body,
                          })
                      }
                  />
              ),
              cycle: (
                  <BoardCycleScheduleForm
                      board={board}
                      boardsDictionary={boardsDictionary}
                      canEdit={canEditSchedule}
                      currentUserId={account?.id}
                      isSaving={updateCycleScheduleMutation.isPending}
                      onSave={(body) =>
                          updateCycleScheduleMutation.mutateAsync({
                              id: board.id,
                              body,
                          })
                      }
                  />
              ),
              discovery: (
                  <BoardDiscoverySettingsForm
                      board={board}
                      boardsDictionary={boardsDictionary}
                      canEdit={canReload}
                      isSaving={updateDiscoverySettingsMutation.isPending}
                      onSave={(body) =>
                          updateDiscoverySettingsMutation.mutateAsync({
                              id: board.id,
                              body,
                          })
                      }
                  />
              ),
              members: <BoardMembersSection board={board} />,
              runners: (
                  <BoardRunnersSection
                      board={board}
                      boardsDictionary={boardsDictionary}
                      initialSystem={initialSystem}
                  />
              ),
              scheduled: (
                  <ScheduledTaskSection
                      apiUrl={API_URL}
                      board={board}
                      boardsDictionary={boardsDictionary}
                  />
              ),
              chat: canReload ? (
                  <BoardChatWebhookSection board={board} />
              ) : null,
              activity: canReadActivity ? (
                  <BoardActivitySection board={board} />
              ) : null,
          }
        : {};

    return (
        <Container
            header={
                <div className="flex flex-col gap-2 md:gap-4">
                    <BoardBreadcrumb
                        boardId={id}
                        boardName={board?.name}
                        side={
                            <BoardSearchTrigger
                                boardsDictionary={boardsDictionary}
                                compact
                            />
                        }
                        trail={[{ label: boardsDictionary.nav.settings }]}
                    />
                    <PageHeader
                        description={settingsCopy.subtitle}
                        title={settingsCopy.title}
                    />
                </div>
            }
            loadError={
                loadError ??
                (board || isLoading ? null : settingsCopy.loadError)
            }
            loading={isLoading}
        >
            {board ? (
                <SectionMenuLayout
                    items={settingsMenuItems(
                        settingsCopy,
                        canReload,
                        canReadActivity
                    )}
                    label={settingsCopy.menu.label}
                >
                    {(section) => sectionContent[section] ?? null}
                </SectionMenuLayout>
            ) : null}
        </Container>
    );
}
