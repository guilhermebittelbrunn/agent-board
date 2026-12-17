import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import type { ReactNode } from "react";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";

export const routeParamOf = (
    override: string | undefined,
    param: string | string[] | undefined
): string => override ?? (typeof param === "string" ? param : "");

export function loadErrorMessage(
    error: unknown,
    locale: ConstructorParameters<typeof FormattedError>[1]
): string | null {
    return error ? handleClientError(new FormattedError(error, locale)) : null;
}

type EmbeddedDetailProps = {
    error: string | null;
    isLoading: boolean;
    header?: ReactNode;
    children: ReactNode;
};

/** The body of a detail shown inside the modal or panel: no page chrome, only content and states. */
export function EmbeddedDetail({
    error,
    isLoading,
    header,
    children,
}: EmbeddedDetailProps) {
    return (
        <div className="flex min-w-0 flex-col gap-6">
            {header}
            {error ? <LoadErrorState message={error} /> : null}
            {isLoading ? <Skeleton className="h-40 w-full" /> : null}
            {children}
        </div>
    );
}
