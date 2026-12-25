import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

const ROWS = ["a", "b", "c", "d"];

export default function Loading() {
    return (
        <PageSkeleton description>
            <div className="flex w-full flex-col gap-2">
                {ROWS.map((row) => (
                    <Skeleton className="h-14 w-full rounded-lg" key={row} />
                ))}
            </div>
        </PageSkeleton>
    );
}
