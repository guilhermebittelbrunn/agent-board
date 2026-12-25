import { redirect } from "next/navigation";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { withLocalePath } from "@/shared/lib/localePath";

export const generateMetadata = panelPageMetadata("/boards/[id]/credentials");

type BoardCredentialsRedirectProps = {
    params: Promise<{ id: string; locale: string }>;
    searchParams: Promise<{ section?: string }>;
};

export default async function BoardCredentialsRedirect({
    params,
    searchParams,
}: BoardCredentialsRedirectProps) {
    const { id, locale } = await params;
    const { section } = await searchParams;
    const target = section === "scheduled" ? "scheduled" : "runners";
    redirect(
        withLocalePath(
            locale,
            `/boards/${encodeURIComponent(id)}/settings?section=${target}`
        )
    );
}
