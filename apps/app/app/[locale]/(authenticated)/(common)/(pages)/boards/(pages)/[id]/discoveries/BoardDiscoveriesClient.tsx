"use client";

import { getDictionary } from "@repo/internationalization/client";
import { canTriggerStages, isDiscoveryLive } from "@repo/kanban-contract";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useParams } from "next/navigation";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { COMMON_ROUTES } from "../../../../../paths";
import { activityLinkFor } from "../../../(components)/activityLinkFor";
import { BoardSectionNav } from "../../../(components)/BoardSectionNav";
import { DiscoveryHistory } from "../../../(components)/DiscoveryHistory";
import { NewDiscoveryForm } from "../../../(components)/NewDiscoveryForm";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";
import { useListBoardDiscoveries } from "../../../(hooks)/useListBoardDiscoveries";

export function BoardDiscoveriesClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: discoveries,
        isLoading: areDiscoveriesLoading,
        error: discoveriesError,
    } = useListBoardDiscoveries(id);
    const { data: runners } = useListRunners({ poll: false });
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const copy = boardsDictionary.discoveries;

    const error = boardError ?? discoveriesError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || areDiscoveriesLoading;
    const canTrigger = canTriggerStages(board?.access.effectiveRole ?? null);
    const hasLiveDiscovery = discoveries.some((discovery) =>
        isDiscoveryLive(discovery.status)
    );
    const runnerName = runners.find((runner) => runner.online)?.name ?? null;

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                ]}
                page={board?.name ?? copy.title}
            />
            <Container
                header={
                    <div className="flex flex-col gap-4">
                        <BoardSectionNav
                            active="discoveries"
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
                            description={copy.subtitle}
                            title={copy.title}
                        />
                    </div>
                }
                loadError={
                    loadError ?? (board || isLoading ? null : copy.loadError)
                }
                loading={isLoading}
            >
                {board ? (
                    <div className="grid w-full items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                        {canTrigger ? (
                            <NewDiscoveryForm
                                board={board}
                                boardsDictionary={boardsDictionary}
                                hasLiveDiscovery={hasLiveDiscovery}
                                runnerName={runnerName}
                            />
                        ) : null}
                        <div className={canTrigger ? "" : "lg:col-span-2"}>
                            <DiscoveryHistory
                                boardsDictionary={boardsDictionary}
                                discoveries={discoveries}
                                discoveryUrl={(discoveryId) =>
                                    routes.boards.discovery(id, discoveryId).url
                                }
                            />
                        </div>
                    </div>
                ) : null}
            </Container>
        </>
    );
}
