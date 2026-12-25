import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type {
    CreateCycleRequest,
    CycleDetailDTO,
    EditCycleQueueRequest,
    ReviewCycleDecisionRequest,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import { COMMON_ROUTES } from "../../../paths";

export const useBoardCycleCrud = (boardId: string) => {
    const { successAlert, errorAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();
    const router = useRouter();
    const cyclesCopy = dictionary.apps.app.pages.common.boards.cycles;
    const routes = COMMON_ROUTES(dictionary, locale);

    const showError = (error: unknown) =>
        errorAlert(handleClientError(new FormattedError(error, locale)));

    const refreshBoard = () =>
        Promise.all([
            queryClient.invalidateQueries({
                queryKey: queryKeys.boards.cycles(boardId),
            }),
            queryClient.invalidateQueries({
                queryKey: queryKeys.boards.cards(boardId),
            }),
        ]);

    const createCycleMutation = useMutation({
        mutationFn: (body: CreateCycleRequest) =>
            apiClient.boardCycle.create(boardId, body),
        onSuccess: async (cycle) => {
            successAlert(
                cycle.status === "queued"
                    ? cyclesCopy.new.queued
                    : cyclesCopy.new.created
            );
            await refreshBoard();
            router.push(routes.boards.cycle(boardId, cycle.id).url);
        },
        onError: showError,
    });

    const stopCycleMutation = useMutation({
        mutationFn: (cycleId: string) =>
            apiClient.boardCycle.stop(boardId, cycleId),
        onSuccess: async () => {
            successAlert(cyclesCopy.detail.stop.done);
            await refreshBoard();
        },
        onError: showError,
    });

    const pauseCycleMutation = useMutation({
        mutationFn: (cycleId: string) =>
            apiClient.boardCycle.pause(boardId, cycleId),
        onSuccess: async () => {
            successAlert(cyclesCopy.detail.pause.done);
            await refreshBoard();
        },
        onError: showError,
    });

    const resumeCycleMutation = useMutation({
        mutationFn: (cycleId: string) =>
            apiClient.boardCycle.resume(boardId, cycleId),
        onSuccess: async () => {
            successAlert(cyclesCopy.detail.pause.resumed);
            await refreshBoard();
        },
        onError: showError,
    });

    const reviewDecisionMutation = useMutation({
        mutationFn: ({
            cycleId,
            ...body
        }: ReviewCycleDecisionRequest & { cycleId: string }) =>
            apiClient.boardCycle.reviewDecision(boardId, cycleId, body),
        onSuccess: async (_decision, variables) => {
            const reviewCopy = cyclesCopy.detail.decisions.review;
            successAlert(
                variables.verdict === "agree"
                    ? reviewCopy.agreedToast
                    : reviewCopy.changedToast
            );
            await refreshBoard();
        },
        onError: showError,
    });

    const editCycleQueueMutation = useMutation({
        mutationFn: ({
            cycleId,
            edit,
        }: {
            cycleId: string;
            edit: EditCycleQueueRequest;
        }) => apiClient.boardCycle.editQueue(boardId, cycleId, edit),
        // A read already in flight would bring the old order back over the answer.
        onMutate: ({ cycleId }) =>
            queryClient.cancelQueries({
                queryKey: queryKeys.boards.cycle(boardId, cycleId),
            }),
        onSuccess: (cycle, { edit }) => {
            queryClient.setQueryData<CycleDetailDTO>(
                queryKeys.boards.cycle(boardId, cycle.id),
                (detail) => (detail ? { ...detail, cycle } : detail)
            );
            // Not awaited, so the buttons answer again without waiting for the reads.
            if (edit.action === "remove") {
                refreshBoard();
                return;
            }
            queryClient.invalidateQueries({
                queryKey: queryKeys.boards.cycles(boardId),
            });
        },
        onError: (error) => {
            showError(error);
            refreshBoard();
        },
    });

    return {
        createCycleMutation,
        editCycleQueueMutation,
        stopCycleMutation,
        pauseCycleMutation,
        resumeCycleMutation,
        reviewDecisionMutation,
    };
};
