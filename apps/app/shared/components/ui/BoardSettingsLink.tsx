"use client";

import { buttonVariants } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import { Settings2Icon } from "lucide-react";
import Link from "next/link";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";

export function BoardSettingsLink({ boardId }: { boardId: string }) {
    const { dictionary, locale } = getDictionary();
    const label = dictionary.apps.app.pages.navbar.settingsLink;

    return (
        <Link
            aria-label={label}
            className={buttonVariants({ size: "icon", variant: "ghost" })}
            href={
                COMMON_ROUTES(dictionary, locale).boards.settings(boardId).url
            }
            title={label}
        >
            <Settings2Icon aria-hidden className="size-4" />
        </Link>
    );
}
