import { redirect } from "next/navigation";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { withLocalePath } from "@/shared/lib/localePath";

export const generateMetadata = panelPageMetadata("/boards/[id]/members");

type BoardMembersRedirectProps = {
    params: Promise<{ id: string; locale: string }>;
};

export default async function BoardMembersRedirect({
    params,
}: BoardMembersRedirectProps) {
    const { id, locale } = await params;
    redirect(
        withLocalePath(
            locale,
            `/boards/${encodeURIComponent(id)}/settings?section=members`
        )
    );
}
