import { Skeleton } from "@repo/design-system/components/ui/skeleton";

type TableSkeletonProps = {
    rows?: number;
};

const CELL_WIDTHS = ["w-2/5", "w-1/4", "w-1/5", "w-16"];

/** Mirrors the design-system `Table`: toolbar, bordered frame, header row and body rows. */
export function TableSkeleton({ rows = 8 }: TableSkeletonProps) {
    const rowKeys = Array.from({ length: rows }, (_, index) => `row-${index}`);

    return (
        <div className="flex w-full flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Skeleton className="h-8 w-full max-w-sm rounded-md" />
                <Skeleton className="h-8 w-24 rounded-md" />
            </div>
            <div className="w-full overflow-hidden rounded-lg border bg-card">
                <div className="flex h-9 items-center gap-6 border-b bg-muted/50 px-3">
                    {CELL_WIDTHS.map((width) => (
                        <Skeleton
                            className={`h-3 ${width} bg-border`}
                            key={width}
                        />
                    ))}
                </div>
                {rowKeys.map((key) => (
                    <div
                        className="flex h-11 items-center gap-6 border-b px-3 last:border-b-0"
                        key={key}
                    >
                        {CELL_WIDTHS.map((width) => (
                            <Skeleton className={`h-4 ${width}`} key={width} />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}
