import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type { OpenRepoSetupRequest, RepoSetupDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

const POLL_INTERVAL_MS = 3000;
const POLLED_STATUSES: RepoSetupDTO["status"][] = [
    "writing",
    "adapting",
    "checking",
    "ready",
];

export async function findRepoSetupById(
    id: string | null
): Promise<RepoSetupDTO | undefined> {
    if (!id) {
        return;
    }
    return await apiClient.repoSetup.findById(id);
}

export function useFindRepoSetupById(id: string | null) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.setup(id ?? ""),
        queryFn: () => findRepoSetupById(id),
        enabled: Boolean(id),
        refetchInterval: (query) =>
            query.state.data &&
            POLLED_STATUSES.includes(query.state.data.status)
                ? POLL_INTERVAL_MS
                : false,
        refetchIntervalInBackground: false,
    });

    return { data, isLoading, error };
}

export const useRepoSetupCrud = () => {
    const { errorAlert } = useAlert();
    const { locale } = getDictionary();
    const queryClient = useQueryClient();

    const store = (setup: RepoSetupDTO) =>
        queryClient.setQueryData(queryKeys.boards.setup(setup.id), setup);
    const onError = (error: unknown) =>
        errorAlert(handleClientError(new FormattedError(error, locale)));

    const openMutation = useMutation({
        mutationFn: (body: OpenRepoSetupRequest) =>
            apiClient.repoSetup.open(body),
        onSuccess: store,
        onError,
    });
    const retryMutation = useMutation({
        mutationFn: (id: string) => apiClient.repoSetup.retry(id),
        onSuccess: store,
        onError,
    });
    const mergeMutation = useMutation({
        mutationFn: (id: string) => apiClient.repoSetup.merge(id),
        onSuccess: store,
        onError,
    });

    const skipAdaptationMutation = useMutation({
        mutationFn: (id: string) => apiClient.repoSetup.skipAdaptation(id),
        onSuccess: store,
        onError,
    });

    return {
        openMutation,
        retryMutation,
        mergeMutation,
        skipAdaptationMutation,
    };
};
