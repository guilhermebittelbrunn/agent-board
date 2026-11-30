import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

export default function Loading() {
    return (
        <PageSkeleton description>
            <div className="grid w-full gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <Skeleton className="h-[34rem] w-full rounded-lg" />
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-20 w-full rounded-lg" />
                    <Skeleton className="h-20 w-full rounded-lg" />
                    <Skeleton className="h-20 w-full rounded-lg" />
                </div>
            </div>
        </PageSkeleton>
    );
}
