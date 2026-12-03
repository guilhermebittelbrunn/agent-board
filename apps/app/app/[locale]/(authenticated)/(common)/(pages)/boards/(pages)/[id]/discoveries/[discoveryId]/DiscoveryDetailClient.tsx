"use client";

import { getDictionary } from "@repo/internationalization/client";
import { canPrioritizeCards, canTriggerStages } from "@repo/kanban-contract";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { COMMON_ROUTES } from "../../../../../../paths";
import { activityLinkFor } from "../../../../(components)/activityLinkFor";
import { BoardSectionNav } from "../../../../(components)/BoardSectionNav";
import { DiscardProposalDialog } from "../../../../(components)/DiscardProposalDialog";
import { DiscoveryDetailHeader } from "../../../../(components)/DiscoveryDetailHeader";
import { DiscoveryNotices } from "../../../../(components)/DiscoveryNotices";
import { DiscoveryProposals } from "../../../../(components)/DiscoveryProposals";
import { useBoardDiscoveryCrud } from "../../../../(hooks)/useBoardDiscoveryCrud";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";
import { useFindBoardDiscoveryById } from "../../../../(hooks)/useFindBoardDiscoveryById";

export function DiscoveryDetailClient() {
    const params = useParams<{ id: string; discoveryId: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const discoveryId =
        typeof params.discoveryId === "string" ? params.discoveryId : "";
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const copy = boardsDictionary.discoveries;
    const [discarding, setDiscarding] = useState<DiscoveryProposalDTO | null>(
        null
    );

    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: discovery,
        isLoading: isDiscoveryLoading,
        error: discoveryError,
    } = useFindBoardDiscoveryById(id, discoveryId);
    const { acceptProposalMutation, discardProposalMutation } =
        useBoardDiscoveryCrud(id);

    const error = boardError ?? discoveryError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || isDiscoveryLoading;
    const role = board?.access.effectiveRole ?? null;
    const canAccept = canTriggerStages(role) && board?.executor !== null;
    const canDiscard = canPrioritizeCards(role);
    const acceptingId = acceptProposalMutation.isPending
        ? (acceptProposalMutation.variables?.proposalId ?? null)
        : null;

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                    {
                        label: board?.name ?? copy.detail.back,
                        href: routes.boards.discoveries(id).url,
                    },
                ]}
                page={routes.boards.discovery(id, discoveryId).label}
            />
            <Container
                header={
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
                }
                loadError={
                    loadError ??
                    (discovery || isLoading ? null : copy.detail.notFound)
                }
                loading={isLoading}
                width="narrow"
            >
                {discovery && board ? (
                    <div className="flex w-full min-w-0 flex-col gap-6">
                        <DiscoveryDetailHeader
                            backUrl={routes.boards.discoveries(id).url}
                            boardsDictionary={boardsDictionary}
                            discovery={discovery}
                        />
                        <DiscoveryNotices
                            boardsDictionary={boardsDictionary}
                            discovery={discovery}
                        />
                        <DiscoveryProposals
                            acceptingId={acceptingId}
                            boardsDictionary={boardsDictionary}
                            canAccept={canAccept}
                            canDiscard={canDiscard}
                            cardUrl={(slug) => routes.boards.card(id, slug).url}
                            onAccept={(target, refine) =>
                                acceptProposalMutation.mutate({
                                    discoveryId,
                                    proposalId: target.id,
                                    refine,
                                })
                            }
                            onDiscard={setDiscarding}
                            proposals={discovery.proposals}
                        />
                    </div>
                ) : null}
            </Container>
            <DiscardProposalDialog
                boardsDictionary={boardsDictionary}
                isPending={discardProposalMutation.isPending}
                onCancel={() => setDiscarding(null)}
                onConfirm={async (proposal, reason) => {
                    await discardProposalMutation.mutateAsync({
                        discoveryId,
                        proposalId: proposal.id,
                        reason,
                    });
                    setDiscarding(null);
                }}
                proposal={discarding}
            />
        </>
    );
}
