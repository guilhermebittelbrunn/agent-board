"use client";

import { getDictionary } from "@repo/internationalization/client";
import { canPrioritizeCards, canTriggerStages } from "@repo/kanban-contract";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Container } from "@/shared/components/ui/Container";
import { COMMON_ROUTES } from "../../../../../../paths";
import { BoardBreadcrumb } from "../../../../(components)/BoardBreadcrumb";
import { BoardSearchTrigger } from "../../../../(components)/BoardSearchTrigger";
import { DetailModeSwitch } from "../../../../(components)/DetailModeSwitch";
import { DiscardProposalDialog } from "../../../../(components)/DiscardProposalDialog";
import { DiscoveryDetailHeader } from "../../../../(components)/DiscoveryDetailHeader";
import { DiscoveryNotices } from "../../../../(components)/DiscoveryNotices";
import { DiscoveryProposals } from "../../../../(components)/DiscoveryProposals";
import {
    EmbeddedDetail,
    loadErrorMessage,
    routeParamOf,
} from "../../../../(components)/EmbeddedDetail";
import { startedSlugsOf } from "../../../../(components)/hideStartedProposals";
import { useBoardDiscoveryCrud } from "../../../../(hooks)/useBoardDiscoveryCrud";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";
import { useFindBoardDiscoveryById } from "../../../../(hooks)/useFindBoardDiscoveryById";
import { useListBoardCards } from "../../../../(hooks)/useListBoardCards";

type DiscoveryDetailClientProps = {
    embedded?: { boardId: string; discoveryId: string };
};

export function DiscoveryDetailClient({
    embedded,
}: DiscoveryDetailClientProps = {}) {
    const params = useParams<{ id: string; discoveryId: string }>();
    const id = routeParamOf(embedded?.boardId, params.id);
    const discoveryId = routeParamOf(embedded?.discoveryId, params.discoveryId);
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
    const { data: boardCards } = useListBoardCards(id);
    const startedSlugs = startedSlugsOf(boardCards);

    const error = boardError ?? discoveryError;
    const isLoading = isBoardLoading || isDiscoveryLoading;
    const shownError =
        loadErrorMessage(error, locale) ??
        (discovery || isLoading ? null : copy.detail.notFound);
    const role = board?.access.effectiveRole ?? null;
    const canAccept = canTriggerStages(role) && board?.executor !== null;
    const canDiscard = canPrioritizeCards(role);
    const acceptingId = acceptProposalMutation.isPending
        ? (acceptProposalMutation.variables?.proposalId ?? null)
        : null;

    const content =
        discovery && board ? (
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
                    startedSlugs={startedSlugs}
                />
            </div>
        ) : null;

    const dialog = (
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
    );

    if (embedded) {
        return (
            <EmbeddedDetail error={shownError} isLoading={isLoading}>
                {content}
                {dialog}
            </EmbeddedDetail>
        );
    }

    return (
        <>
            <Container
                header={
                    <div className="flex flex-col gap-3">
                        <BoardBreadcrumb
                            boardId={id}
                            boardName={board?.name}
                            side={
                                <BoardSearchTrigger
                                    boardsDictionary={boardsDictionary}
                                    compact
                                />
                            }
                            trail={[
                                {
                                    label: boardsDictionary.nav.discoveries,
                                    href: routes.boards.discoveries(id).url,
                                },
                                {
                                    label: routes.boards.discovery(
                                        id,
                                        discoveryId
                                    ).label,
                                },
                            ]}
                        />
                        <div className="flex justify-end">
                            <DetailModeSwitch
                                boardsDictionary={boardsDictionary}
                                reopen={{
                                    target: { kind: "discovery", discoveryId },
                                    href: routes.boards.discovery(
                                        id,
                                        discoveryId
                                    ).url,
                                    baseHref: routes.boards.discoveries(id).url,
                                }}
                            />
                        </div>
                    </div>
                }
                loadError={shownError}
                loading={isLoading}
                width="narrow"
            >
                {content}
            </Container>
            {dialog}
        </>
    );
}
