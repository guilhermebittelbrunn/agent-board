import { PageSkeleton } from "@/shared/components/ui/PageSkeleton";
import { CardDetailSkeleton } from "./CardDetailSkeleton";

export default function Loading() {
    return (
        <PageSkeleton description>
            <CardDetailSkeleton />
        </PageSkeleton>
    );
}
