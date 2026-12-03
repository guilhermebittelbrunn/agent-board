"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import { canConfigureBoard } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import {
    FileCode2Icon,
    LayersIcon,
    RefreshCwIcon,
    ShieldCheckIcon,
    TelescopeIcon,
    WorkflowIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import type { ComponentProps } from "react";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SectionMenuLayout } from "@/shared/components/ui/SectionMenuLayout";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../../../paths";
import { BoardDiscoverySettingsForm } from "../../../(components)/BoardDiscoverySettingsForm";
import { BoardFlowSettingsForm } from "../../../(components)/BoardFlowSettingsForm";
import { BoardReloadResult } from "../../../(components)/BoardReloadResult";
import { BoardSandboxSummary } from "../../../(components)/BoardSandboxSummary";
import { BoardSearchTrigger } from "../../../(components)/BoardSearchTrigger";
import { BoardSectionNav } from "../../../(components)/BoardSectionNav";
import { BoardStageSettingsForm } from "../../../(components)/BoardStageSettingsForm";
import { BoardStagesTable } from "../../../(components)/BoardStagesTable";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../../(components)/boardConfigIssueMessage";
import { SettingsHelp } from "../../../(components)/SettingsHelp";
import { shortSha } from "../../../(components)/shortSha";
import { useBoardCrud } from "../../../(hooks)/useBoardCrud";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";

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
            <div className="flex flex-wrap items-center justify-between gap-3">
                <code
                    className="min-w-0 break-all rounded-sm bg-muted px-2 py-1 font-mono text-[13px]"
                    translate="no"
                >
                    {board.configSource.path}
                </code>
                {canReload ? (
                    <ReloadConfigButton
                        isPending={isReloading}
                        label={settingsCopy.reload}
                        onReload={onReload}
                    />
                ) : null}
            </div>
            {reloadResult ? (
                <BoardReloadResult
                    boardsDictionary={boardsDictionary}
                    result={reloadResult}
                />
            ) : null}
        </SettingsSection>
    );
}

export function BoardSettingsClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const { data: board, isLoading, error } = useFindBoardById(id);
    const {
        reloadBoardMutation,
        updateStageSettingsMutation,
        updateDiscoverySettingsMutation,
        updateFlowSettingsMutation,
    } = useBoardCrud();
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const settingsCopy = boardsDictionary.settings;

    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const canReload = canConfigureBoard(board?.access.effectiveRole ?? null);
    const reloadResult =
        reloadBoardMutation.data && reloadBoardMutation.variables === id
            ? reloadBoardMutation.data
            : null;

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
                        active="settings"
                        board={board}
                        boardId={id}
                        boardsDictionary={boardsDictionary}
                    />
                }
                page={board?.name ?? settingsCopy.title}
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
                width="narrow"
            >
                {board ? (
                    <SectionMenuLayout
                        items={[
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
                                key: "discovery",
                                label: settingsCopy.menu.discovery,
                                icon: <TelescopeIcon aria-hidden />,
                            },
                        ]}
                        label={settingsCopy.menu.label}
                    >
                        {(section) => (
                            <>
                                {section === "source" ? (
                                    <SourceSection
                                        board={board}
                                        boardsDictionary={boardsDictionary}
                                        canReload={canReload}
                                        isReloading={
                                            reloadBoardMutation.isPending
                                        }
                                        onReload={() =>
                                            reloadBoardMutation.mutate(board.id)
                                        }
                                        reloadResult={reloadResult}
                                    />
                                ) : null}
                                {section === "stages" ? (
                                    <>
                                        <SettingsSection
                                            icon={<LayersIcon aria-hidden />}
                                            title={settingsCopy.stagesTitle}
                                        >
                                            <SettingsHelp
                                                summary={
                                                    settingsCopy.help.stages
                                                        .short
                                                }
                                            >
                                                {settingsCopy.help.stages.full}
                                            </SettingsHelp>
                                            <BoardStagesTable
                                                boardsDictionary={
                                                    boardsDictionary
                                                }
                                                config={board.config}
                                            />
                                        </SettingsSection>
                                        <SettingsSection
                                            icon={
                                                <ShieldCheckIcon aria-hidden />
                                            }
                                            title={settingsCopy.sandbox.title}
                                        >
                                            <SettingsHelp
                                                summary={
                                                    settingsCopy.help.sandbox
                                                        .short
                                                }
                                            >
                                                {settingsCopy.help.sandbox.full}
                                            </SettingsHelp>
                                            <BoardSandboxSummary
                                                boardsDictionary={
                                                    boardsDictionary
                                                }
                                                sandbox={board.config.sandbox}
                                            />
                                        </SettingsSection>
                                        <BoardStageSettingsForm
                                            board={board}
                                            boardsDictionary={boardsDictionary}
                                            canEdit={canReload}
                                            isSaving={
                                                updateStageSettingsMutation.isPending
                                            }
                                            onSave={(body) =>
                                                updateStageSettingsMutation.mutateAsync(
                                                    { id: board.id, body }
                                                )
                                            }
                                        />
                                    </>
                                ) : null}
                                {section === "flow" ? (
                                    <BoardFlowSettingsForm
                                        board={board}
                                        boardsDictionary={boardsDictionary}
                                        canEdit={canReload}
                                        isSaving={
                                            updateFlowSettingsMutation.isPending
                                        }
                                        onSave={(body) =>
                                            updateFlowSettingsMutation.mutateAsync(
                                                { id: board.id, body }
                                            )
                                        }
                                    />
                                ) : null}
                                {section === "discovery" ? (
                                    <BoardDiscoverySettingsForm
                                        board={board}
                                        boardsDictionary={boardsDictionary}
                                        canEdit={canReload}
                                        isSaving={
                                            updateDiscoverySettingsMutation.isPending
                                        }
                                        onSave={(body) =>
                                            updateDiscoverySettingsMutation.mutateAsync(
                                                { id: board.id, body }
                                            )
                                        }
                                    />
                                ) : null}
                            </>
                        )}
                    </SectionMenuLayout>
                ) : null}
            </Container>
        </>
    );
}
