import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { resolvePreferredBoardView } from "@/lib/server/boardViewMode";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

const SKELETON_COLUMNS = ["tasks", "stage", "done"];
const SKELETON_ROWS = ["first", "second", "third"];

export default async function Loading() {
    const view = await resolvePreferredBoardView();

    return (
        <PageSkeleton actions description>
            {view === "list" ? (
                <div className="flex w-full flex-col gap-6">
                    {SKELETON_COLUMNS.map((section) => (
                        <div className="flex flex-col gap-2" key={section}>
                            <Skeleton className="h-8 w-48" />
                            {SKELETON_ROWS.map((row) => (
                                <Skeleton
                                    className="h-12 w-full rounded-lg"
                                    key={row}
                                />
                            ))}
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex w-full flex-col gap-6 md:flex-row">
                    {SKELETON_COLUMNS.map((column) => (
                        <div
                            className="flex flex-col gap-3 md:w-72 md:shrink-0"
                            key={column}
                        >
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-20 w-full rounded-xl" />
                            <Skeleton className="h-20 w-full rounded-xl" />
                        </div>
                    ))}
                </div>
            )}
        </PageSkeleton>
    );
}
