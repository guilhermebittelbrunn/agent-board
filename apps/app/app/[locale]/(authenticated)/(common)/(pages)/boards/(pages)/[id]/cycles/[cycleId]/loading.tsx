import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

export default function Loading() {
    return (
        <PageSkeleton description>
            <div className="flex w-full flex-col gap-6">
                <Skeleton className="h-[5.5rem] w-full rounded-lg" />
                <Skeleton className="h-48 w-full rounded-lg" />
                <Skeleton className="h-36 w-full rounded-lg" />
            </div>
        </PageSkeleton>
    );
}
