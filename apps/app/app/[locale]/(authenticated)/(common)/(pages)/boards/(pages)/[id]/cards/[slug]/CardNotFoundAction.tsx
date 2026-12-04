"use client";

import { getDictionary } from "@repo/internationalization/client";
import { useParams } from "next/navigation";
import { NotFoundAction } from "@/shared/components/ui/NotFoundAction";
import { COMMON_ROUTES } from "../../../../../../paths";

export function CardNotFoundAction({ label }: { label: string }) {
    const { id } = useParams<{ id: string }>();
    const { dictionary, locale } = getDictionary();

    return (
        <NotFoundAction
            href={COMMON_ROUTES(dictionary, locale).boards.detail(id).url}
            label={label}
        />
    );
}
