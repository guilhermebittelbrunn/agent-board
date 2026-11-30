import { Card } from "@repo/design-system/components/ui/card";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { TimelineSkeleton } from "../../../../(components)/CardTimeline";

export function SpecSkeleton() {
    return (
        <Card className="gap-5 p-4 sm:p-6">
            <Skeleton className="h-3 w-64 max-w-full" />
            <div className="flex max-w-[70ch] flex-col gap-2.5">
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
            </div>
        </Card>
    );
}

const ROW_KEYS = ["first", "second", "third", "fourth"];

function AsidePanelSkeleton({ rows }: { rows: number }) {
    return (
        <Card className="gap-3 p-4">
            <Skeleton className="h-4 w-24" />
            <div className="flex flex-col gap-2.5">
                {ROW_KEYS.slice(0, rows).map((key) => (
                    <div
                        className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3"
                        key={key}
                    >
                        <Skeleton className="h-4 w-14" />
                        <Skeleton className="h-4 w-full" />
                    </div>
                ))}
            </div>
        </Card>
    );
}

/** Same columns as the card page, so nothing jumps when the card arrives. */
export function CardDetailSkeleton() {
    return (
        <div className="grid w-full min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="flex min-w-0 flex-col gap-5">
                <div className="flex h-9 items-center gap-4 border-border border-b">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-12" />
                </div>
                <TimelineSkeleton />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
                <AsidePanelSkeleton rows={3} />
                <AsidePanelSkeleton rows={2} />
            </div>
        </div>
    );
}
