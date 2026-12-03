"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import { canConfigureBoard } from "@repo/kanban-contract";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { RefreshCwIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../../../paths";
import { activityLinkFor } from "../../../(components)/activityLinkFor";
import { BoardDiscoverySettingsForm } from "../../../(components)/BoardDiscoverySettingsForm";
import { BoardFlowSettingsForm } from "../../../(components)/BoardFlowSettingsForm";
import { BoardReloadResult } from "../../../(components)/BoardReloadResult";
import { BoardSandboxSummary } from "../../../(components)/BoardSandboxSummary";
import { BoardSectionNav } from "../../../(components)/BoardSectionNav";
import { BoardStageSettingsForm } from "../../../(components)/BoardStageSettingsForm";
import { BoardStagesTable } from "../../../(components)/BoardStagesTable";
import { fillMessage } from "../../../(components)/boardConfigIssueMessage";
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
    const formatDateTime = useFormatDisplayDateTime();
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
                page={board?.name ?? settingsCopy.title}
            />
            <Container
                header={
                    <div className="flex flex-col gap-4">
                        <BoardSectionNav
                            active="settings"
                            boardsDictionary={boardsDictionary}
                            links={{
                                board: routes.boards.detail(id).url,
                                cycles: routes.boards.cycles(id).url,
                                discoveries: routes.boards.discoveries(id).url,
                                settings: routes.boards.settings(id).url,
                                members: routes.boards.members(id).url,
                                credentials: routes.boards.credentials(id).url,
                                activity: activityLinkFor(
                                    board,
                                    routes.boards.activity(id).url
                                ),
                            }}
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
                width="narrow"
            >
                {board ? (
                    <div className="flex w-full flex-col gap-6">
                        <SettingsSection
                            description={fillMessage(settingsCopy.readAt, {
                                ref: board.configSource.ref,
                                sha: shortSha(board.configSource.sha),
                                date: formatDateTime(board.configSource.readAt),
                            })}
                            title={settingsCopy.sourceTitle}
                        >
                            <SettingsHelp>
                                {settingsCopy.help.source}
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
                                        isPending={
                                            reloadBoardMutation.isPending
                                        }
                                        label={settingsCopy.reload}
                                        onReload={() =>
                                            reloadBoardMutation.mutate(board.id)
                                        }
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
                        <SettingsSection title={settingsCopy.stagesTitle}>
                            <SettingsHelp>
                                {settingsCopy.help.stages}
                            </SettingsHelp>
                            <BoardStagesTable
                                boardsDictionary={boardsDictionary}
                                config={board.config}
                            />
                        </SettingsSection>
                        <SettingsSection title={settingsCopy.sandbox.title}>
                            <SettingsHelp>
                                {settingsCopy.help.sandbox}
                            </SettingsHelp>
                            <BoardSandboxSummary
                                boardsDictionary={boardsDictionary}
                                sandbox={board.config.sandbox}
                            />
                        </SettingsSection>
                        <BoardStageSettingsForm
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
                    </div>
                ) : null}
            </Container>
        </>
    );
}
