import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export const useBoardBacklogAuditCrud = (boardId: string) => {
    const { successAlert, errorAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();
    const auditCopy =
        dictionary.apps.app.pages.common.boards.board.backlogAudit;
    const auditKey = queryKeys.boards.backlogAudit(boardId);

    const createAuditMutation = useMutation({
        mutationFn: () => apiClient.boardBacklogAudit.create(boardId),
        onSuccess: (audit) => {
            queryClient.setQueryData(auditKey, audit);
            successAlert(auditCopy.started);
        },
        onError: async (error) => {
            errorAlert(handleClientError(new FormattedError(error, locale)));
            await queryClient.invalidateQueries({ queryKey: auditKey });
        },
    });

    return { createAuditMutation };
};
