import { buttonVariants } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/server";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { resolveNotFoundHomePath } from "@/lib/server/notFoundHome";

export async function NotFoundPage() {
    const { dictionary, locale } = await getDictionary();
    const notFoundCopy = dictionary.apps.app.pages.common.notFound;
    const homePath = await resolveNotFoundHomePath(locale);

    return (
        <main className="flex min-h-dvh w-full flex-1 items-center justify-center px-4 py-16">
            <div className="flex w-full max-w-sm flex-col items-start gap-6">
                <div className="flex flex-col gap-2">
                    <p className="font-mono text-muted-foreground text-xs tabular-nums">
                        {notFoundCopy.code}
                    </p>
                    <h1 className="font-semibold text-xl tracking-tight sm:text-2xl">
                        {notFoundCopy.title}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {notFoundCopy.description}
                    </p>
                </div>
                <Link className={buttonVariants()} href={homePath}>
                    <span className="flex items-center gap-1.5">
                        <ArrowLeft />
                        {notFoundCopy.goHome}
                    </span>
                </Link>
            </div>
        </main>
    );
}
