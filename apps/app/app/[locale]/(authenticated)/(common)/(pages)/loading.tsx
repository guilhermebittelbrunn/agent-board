import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

const stepKeys = ["step-1", "step-2", "step-3"];

export default function Loading() {
    return (
        <PageSkeleton description>
            <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
                <div className="flex flex-col gap-2">
                    {stepKeys.map((key) => (
                        <Skeleton className="h-8 w-full rounded-md" key={key} />
                    ))}
                </div>
                <Skeleton className="h-64 w-full rounded-lg" />
            </div>
        </PageSkeleton>
    );
}
