import { redirect } from "next/navigation";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { withLocalePath } from "@/shared/lib/localePath";

export const generateMetadata = panelPageMetadata("/boards/[id]/activity");

type BoardActivityRedirectProps = {
    params: Promise<{ id: string; locale: string }>;
};

export default async function BoardActivityRedirect({
    params,
}: BoardActivityRedirectProps) {
    const { id, locale } = await params;
    redirect(
        withLocalePath(
            locale,
            `/boards/${encodeURIComponent(id)}/settings?section=activity`
        )
    );
}
