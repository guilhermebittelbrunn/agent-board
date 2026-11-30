import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { resolvePreferredBoardView } from "@/lib/server/boardViewMode";
import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";

const SKELETON_COLUMNS = ["drafts", "tasks", "stage", "review", "done"];
const SKELETON_SECTIONS = ["tasks", "stage", "done"];
const SKELETON_ROWS = ["first", "second", "third"];

export default async function Loading() {
    const view = await resolvePreferredBoardView();

    return (
        <PageSkeleton actions description>
            {view === "list" ? (
                <div className="flex w-full flex-col gap-3">
                    {SKELETON_SECTIONS.map((section) => (
                        <div className="flex flex-col gap-1.5" key={section}>
                            <Skeleton className="h-8 w-40" />
                            <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
                                {SKELETON_ROWS.map((row) => (
                                    <div className="px-3 py-3" key={row}>
                                        <Skeleton className="h-4 w-2/3" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex w-full items-start gap-3 overflow-hidden">
                    {SKELETON_COLUMNS.map((column) => (
                        <div
                            className="flex w-[min(20rem,calc(100vw-3rem))] shrink-0 flex-col gap-2 rounded-lg bg-muted/50 p-1.5 md:w-72 dark:bg-muted/30"
                            key={column}
                        >
                            <div className="flex min-h-11 flex-col gap-1.5 px-1.5 pt-1">
                                <Skeleton className="h-4 w-24" />
                                <Skeleton className="h-3 w-36" />
                            </div>
                            <Skeleton className="h-20 w-full rounded-md" />
                            <Skeleton className="h-16 w-full rounded-md" />
                        </div>
                    ))}
                </div>
            )}
        </PageSkeleton>
    );
}
