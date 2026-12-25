import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type { RunnerQueueDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

/** Shows the new order at once; a refused save puts the old one back and reloads the queue. */
export function useReorderRunnerQueue() {
    const queryClient = useQueryClient();
    const { errorAlert } = useAlert();
    const { locale } = getDictionary();
    const queryKey = queryKeys.runners.queue();

    return useMutation({
        mutationFn: (runIds: string[]) =>
            apiClient.runner.reorderQueue({ runIds }),
        onMutate: async (runIds) => {
            await queryClient.cancelQueries({ queryKey });
            const previous = queryClient.getQueryData<RunnerQueueDTO>(queryKey);
            if (previous) {
                const byId = new Map(
                    previous.waiting.map((item) => [item.runId, item])
                );
                queryClient.setQueryData<RunnerQueueDTO>(queryKey, {
                    ...previous,
                    waiting: runIds.flatMap((id) => byId.get(id) ?? []),
                });
            }
            return { previous };
        },
        onSuccess: (queue) => queryClient.setQueryData(queryKey, queue),
        onError: (error, _runIds, context) => {
            if (context?.previous) {
                queryClient.setQueryData(queryKey, context.previous);
            }
            errorAlert(handleClientError(new FormattedError(error, locale)));
            queryClient.invalidateQueries({ queryKey });
        },
    });
}
