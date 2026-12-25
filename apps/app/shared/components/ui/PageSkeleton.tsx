import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";
import {
    PAGE_BODY_CLASS,
    PAGE_HEADER_SPACING_CLASS,
    PAGE_NARROW_CLASS,
    PAGE_TOPBAR_CLASS,
    type PageWidth,
} from "@/shared/components/ui/pageLayout";

type PageSkeletonProps = {
    description?: boolean;
    actions?: boolean;
    /** `false` draws one row the height of an action bar, for a screen with no visible title. */
    title?: boolean;
    width?: PageWidth;
    children?: ReactNode;
};

/** Mirrors `Header` + `Container header` so the title does not shift when the page replaces it. */
export function PageSkeleton({
    description = false,
    actions = false,
    title = true,
    width = "full",
    children,
}: PageSkeletonProps) {
    return (
        <>
            <div className={PAGE_TOPBAR_CLASS}>
                <Skeleton className="h-3.5 w-40" />
            </div>
            <div className={PAGE_BODY_CLASS}>
                {title ? (
                    <div
                        className={cn(
                            "flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
                            PAGE_HEADER_SPACING_CLASS
                        )}
                    >
                        <div className="flex flex-col gap-1">
                            <div className="flex h-7 items-center sm:h-8">
                                <Skeleton className="h-5 w-48 sm:h-6" />
                            </div>
                            {description ? (
                                <div className="flex h-5 items-center">
                                    <Skeleton className="h-3.5 w-72 max-w-full" />
                                </div>
                            ) : null}
                        </div>
                        {actions ? (
                            <Skeleton className="h-8 w-28 rounded-md" />
                        ) : null}
                    </div>
                ) : (
                    <div className={PAGE_HEADER_SPACING_CLASS}>
                        <Skeleton className="h-11 w-full md:h-8" />
                    </div>
                )}
                {width === "narrow" ? (
                    <div className={PAGE_NARROW_CLASS}>{children}</div>
                ) : (
                    children
                )}
            </div>
        </>
    );
}
