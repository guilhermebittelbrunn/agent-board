import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

const sectionNavKeys = ["nav-1", "nav-2"];

export default function Loading() {
    return (
        <PageSkeleton description width="narrow">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
                <Skeleton className="h-8 w-56 rounded-md lg:hidden" />
                <div className="hidden w-44 shrink-0 flex-col gap-1 lg:flex">
                    {sectionNavKeys.map((key) => (
                        <Skeleton className="h-8 w-full rounded-md" key={key} />
                    ))}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-6">
                    <div className="flex flex-col gap-1">
                        <Skeleton className="h-6 w-32" />
                        <Skeleton className="h-4 w-64 max-w-full" />
                    </div>
                    <Skeleton className="h-64 w-full rounded-lg" />
                </div>
            </div>
        </PageSkeleton>
    );
}
