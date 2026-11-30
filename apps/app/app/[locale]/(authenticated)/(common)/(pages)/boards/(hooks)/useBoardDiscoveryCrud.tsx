import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type {
    CreateDiscoveryRequest,
    DiscoveryDetailDTO,
    DiscoveryProposalDTO,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

type ProposalTarget = { discoveryId: string; proposalId: string };

export const useBoardDiscoveryCrud = (boardId: string) => {
    const { successAlert, errorAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();
    const discoveriesCopy = dictionary.apps.app.pages.common.boards.discoveries;

    const showError = (error: unknown) =>
        errorAlert(handleClientError(new FormattedError(error, locale)));

    const refreshList = () =>
        queryClient.invalidateQueries({
            queryKey: queryKeys.boards.discoveries(boardId),
        });

    const writeProposal = (
        discoveryId: string,
        proposal: DiscoveryProposalDTO
    ) =>
        queryClient.setQueryData<DiscoveryDetailDTO>(
            queryKeys.boards.discovery(boardId, discoveryId),
            (current) =>
                current && {
                    ...current,
                    proposals: current.proposals.map((item) =>
                        item.id === proposal.id ? proposal : item
                    ),
                }
        );

    const createDiscoveryMutation = useMutation({
        mutationFn: (body: CreateDiscoveryRequest) =>
            apiClient.boardDiscovery.create(boardId, body),
        onSuccess: async () => {
            successAlert(discoveriesCopy.new.started);
            await refreshList();
        },
        onError: showError,
    });

    const acceptProposalMutation = useMutation({
        mutationFn: (input: ProposalTarget & { refine: boolean }) =>
            apiClient.boardDiscovery.accept(
                boardId,
                input.discoveryId,
                input.proposalId,
                { refine: input.refine }
            ),
        onSuccess: async (result, input) => {
            writeProposal(input.discoveryId, result.proposal);
            successAlert(
                result.run === null
                    ? discoveriesCopy.proposal.acceptedNotQueued
                    : discoveriesCopy.proposal.accepted
            );
            await Promise.all([
                refreshList(),
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.cards(boardId),
                }),
            ]);
        },
        onError: showError,
    });

    const discardProposalMutation = useMutation({
        mutationFn: (input: ProposalTarget & { reason: string }) =>
            apiClient.boardDiscovery.discard(
                boardId,
                input.discoveryId,
                input.proposalId,
                { reason: input.reason }
            ),
        onSuccess: async (proposal, input) => {
            writeProposal(input.discoveryId, proposal);
            successAlert(discoveriesCopy.proposal.discarded);
            await refreshList();
        },
        onError: showError,
    });

    return {
        createDiscoveryMutation,
        acceptProposalMutation,
        discardProposalMutation,
    };
};
