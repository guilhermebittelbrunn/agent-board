import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type {
    BoardReloadResultDTO,
    BoardViewDTO,
    UpdateBoardCycleScheduleRequest,
    UpdateBoardDiscoverySettingsRequest,
    UpdateBoardFlowSettingsRequest,
    UpdateBoardStageSettingsRequest,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiErrorCodeOf } from "@/shared/lib/apiErrorCode";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

/** The file changed between the preview and the click: read it again so the screen shows why. */
const STALE_PREVIEW_CODES = new Set([
    "BOARD_CONFIG_INVALID",
    "BOARD_CONFIG_NOT_FOUND",
    "BOARD_ALREADY_EXISTS",
]);

type UseBoardCrudOptions = {
    onCreated?: (board: BoardViewDTO) => void;
};

export const useBoardCrud = ({ onCreated }: UseBoardCrudOptions = {}) => {
    const { errorAlert, successAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();

    const formatClientError = (error: unknown) =>
        handleClientError(new FormattedError(error, locale));

    const createBoardMutation = useMutation({
        mutationFn: (repository: string) =>
            apiClient.board.create({ repository }),
        onSuccess: async (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.list(),
            });
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.repositories(),
            });
            onCreated?.(board);
        },
        onError: async (error, repository) => {
            errorAlert(formatClientError(error));
            const code = apiErrorCodeOf(error);
            if (code && STALE_PREVIEW_CODES.has(code)) {
                await queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.preview(repository),
                });
            }
        },
    });

    const reloadBoardMutation = useMutation({
        mutationFn: (id: string): Promise<BoardReloadResultDTO> =>
            apiClient.board.reload(id),
        onSuccess: async (result, id) => {
            queryClient.setQueryData(queryKeys.boards.detail(id), result.board);
            if (result.outcome !== "updated") {
                return;
            }
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.list(),
            });
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    const updateStageSettingsMutation = useMutation({
        mutationFn: (input: {
            id: string;
            body: UpdateBoardStageSettingsRequest;
        }): Promise<BoardViewDTO> =>
            apiClient.board.updateStageSettings(input.id, input.body),
        onSuccess: async (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            successAlert(
                dictionary.apps.app.pages.common.boards.settings.stageSettings
                    .saved
            );
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.list(),
            });
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    const updateDiscoverySettingsMutation = useMutation({
        mutationFn: (input: {
            id: string;
            body: UpdateBoardDiscoverySettingsRequest;
        }): Promise<BoardViewDTO> =>
            apiClient.board.updateDiscoverySettings(input.id, input.body),
        onSuccess: (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            successAlert(
                dictionary.apps.app.pages.common.boards.settings.specs.saved
            );
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    const updateFlowSettingsMutation = useMutation({
        mutationFn: (input: {
            id: string;
            body: UpdateBoardFlowSettingsRequest;
        }): Promise<BoardViewDTO> =>
            apiClient.board.updateFlowSettings(input.id, input.body),
        onSuccess: (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            successAlert(
                dictionary.apps.app.pages.common.boards.settings.flow.saved
            );
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    const updateCycleScheduleMutation = useMutation({
        mutationFn: (input: {
            id: string;
            body: UpdateBoardCycleScheduleRequest;
        }): Promise<BoardViewDTO> =>
            apiClient.board.updateCycleSchedule(input.id, input.body),
        onSuccess: (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            successAlert(
                dictionary.apps.app.pages.common.boards.settings.cycle.saved
            );
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    const pauseDispatchesMutation = useMutation({
        mutationFn: (input: {
            id: string;
            stopRuns: boolean;
        }): Promise<BoardViewDTO> =>
            apiClient.board.pauseDispatches(input.id, {
                stopRuns: input.stopRuns,
            }),
        onSuccess: async (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            successAlert(
                dictionary.apps.app.pages.common.boards.board.dispatchPause
                    .paused
            );
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.cards(board.id),
            });
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    const resumeDispatchesMutation = useMutation({
        mutationFn: (id: string): Promise<BoardViewDTO> =>
            apiClient.board.resumeDispatches(id),
        onSuccess: async (board) => {
            queryClient.setQueryData(queryKeys.boards.detail(board.id), board);
            successAlert(
                dictionary.apps.app.pages.common.boards.board.dispatchPause
                    .resumed
            );
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.cards(board.id),
            });
        },
        onError: (error) => errorAlert(formatClientError(error)),
    });

    return {
        pauseDispatchesMutation,
        resumeDispatchesMutation,
        createBoardMutation,
        reloadBoardMutation,
        updateStageSettingsMutation,
        updateDiscoverySettingsMutation,
        updateFlowSettingsMutation,
        updateCycleScheduleMutation,
    };
};
