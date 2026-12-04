import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { notFound } from "next/navigation";

/** Reads the prefetch result already in the cache, so a missing resource costs no extra request. */
export function notFoundIfMissing(
    queryClient: QueryClient,
    ...keys: QueryKey[]
): void {
    const missing = keys.some((key) => {
        const error = queryClient.getQueryState(key)?.error;
        return (
            error != null &&
            new FormattedError(error).status === HTTP_STATUS.NOT_FOUND
        );
    });
    if (missing) {
        notFound();
    }
}
