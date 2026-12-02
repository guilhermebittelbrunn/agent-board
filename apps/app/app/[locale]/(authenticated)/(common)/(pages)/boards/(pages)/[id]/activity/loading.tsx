import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

const SKELETON_ROWS = ["first", "second", "third", "fourth", "fifth"];

export default function Loading() {
    return (
        <PageSkeleton description>
            <div className="flex w-full flex-col gap-5">
                {SKELETON_ROWS.map((row) => (
                    <div className="flex flex-col gap-1.5" key={row}>
                        <Skeleton className="h-3.5 w-2/3" />
                        <Skeleton className="h-3 w-1/3" />
                    </div>
                ))}
            </div>
        </PageSkeleton>
    );
}
