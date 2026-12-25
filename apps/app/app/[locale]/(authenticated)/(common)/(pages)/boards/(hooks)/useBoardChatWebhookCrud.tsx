import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type {
    BoardChatWebhookDTO,
    SaveBoardChatWebhookRequest,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export const useBoardChatWebhookCrud = (boardId: string) => {
    const { successAlert, errorAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();
    const chatCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook;
    const queryKey = queryKeys.boards.chatWebhook(boardId);

    const showError = (error: unknown) =>
        errorAlert(handleClientError(new FormattedError(error, locale)));
    const refreshActivity = () =>
        queryClient.invalidateQueries({
            queryKey: queryKeys.boards.activity(boardId),
        });

    const saveMutation = useMutation({
        mutationFn: (body: SaveBoardChatWebhookRequest) =>
            apiClient.boardChatWebhook.save(boardId, body),
        onSuccess: (saved) => {
            queryClient.setQueryData<BoardChatWebhookDTO>(queryKey, saved);
            refreshActivity();
            successAlert(chatCopy.saved);
        },
        onError: showError,
    });

    const removeMutation = useMutation({
        mutationFn: () => apiClient.boardChatWebhook.remove(boardId),
        onSuccess: () => {
            refreshActivity();
            successAlert(chatCopy.removed);
            return queryClient.invalidateQueries({ queryKey });
        },
        onError: showError,
    });

    const testMutation = useMutation({
        mutationFn: () => apiClient.boardChatWebhook.sendTest(boardId),
        onSuccess: ({ accepted, lastError }) => {
            queryClient.setQueryData<BoardChatWebhookDTO>(
                queryKey,
                (current) => current && { ...current, lastError }
            );
            if (accepted) {
                successAlert(chatCopy.testAccepted);
                return;
            }
            errorAlert(chatCopy.testRefused);
        },
        onError: showError,
    });

    return { saveMutation, removeMutation, testMutation };
};
