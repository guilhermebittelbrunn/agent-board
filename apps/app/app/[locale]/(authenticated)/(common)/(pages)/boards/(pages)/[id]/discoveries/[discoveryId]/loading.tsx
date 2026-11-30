import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

export default function Loading() {
    return (
        <PageSkeleton description>
            <div className="flex w-full flex-col gap-4">
                <Skeleton className="h-60 w-full rounded-lg" />
                <Skeleton className="h-60 w-full rounded-lg" />
            </div>
        </PageSkeleton>
    );
}
