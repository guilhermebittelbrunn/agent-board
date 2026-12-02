import type { ReactNode } from "react";
import { resolveIsApplePlatform } from "@/lib/server/shortcutPlatform";
import { BoardSearchProvider } from "../../(components)/BoardSearchProvider";

type BoardLayoutProps = {
    readonly children: ReactNode;
    readonly params: Promise<{ id: string }>;
};

export default async function BoardLayout({
    children,
    params,
}: BoardLayoutProps) {
    const { id } = await params;
    const isApplePlatform = await resolveIsApplePlatform();
    return (
        <BoardSearchProvider boardId={id} isApplePlatform={isApplePlatform}>
            {children}
        </BoardSearchProvider>
    );
}
