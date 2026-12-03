import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/server";
import type { ReactNode } from "react";
import { resolveNotFoundHomePath } from "@/lib/server/notFoundHome";
import { NotFoundAction } from "@/shared/components/ui/NotFoundAction";

type NotFoundPageProps = {
    title?: string;
    description?: string;
    action?: ReactNode;
    /** Inside the panel shell, which already renders the `main` landmark. */
    embedded?: boolean;
};

export async function NotFoundPage({
    title,
    description,
    action,
    embedded = false,
}: NotFoundPageProps = {}) {
    const { dictionary, locale } = await getDictionary();
    const notFoundCopy = dictionary.apps.app.pages.common.notFound;
    const Region = embedded ? "div" : "main";

    return (
        <Region
            className={cn(
                "flex w-full flex-1 items-center justify-center px-4 py-16",
                embedded ? "min-h-[60vh]" : "min-h-dvh"
            )}
        >
            <div className="flex w-full max-w-sm flex-col items-start gap-6">
                <div className="flex flex-col gap-2">
                    <p className="font-mono text-muted-foreground text-xs tabular-nums">
                        {notFoundCopy.code}
                    </p>
                    <h1 className="font-semibold text-xl tracking-tight sm:text-2xl">
                        {title ?? notFoundCopy.title}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {description ?? notFoundCopy.description}
                    </p>
                </div>
                {action ?? (
                    <NotFoundAction
                        href={await resolveNotFoundHomePath(locale)}
                        label={notFoundCopy.goHome}
                    />
                )}
            </div>
        </Region>
    );
}
