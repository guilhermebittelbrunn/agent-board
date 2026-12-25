"use client";

import { getDictionary } from "@repo/internationalization/client";
import { useParams } from "next/navigation";
import { Header } from "@/shared/components/ui/Header";
import { COMMON_ROUTES } from "../../../../../../paths";
import { boardAncestors } from "../../../../(components)/boardAncestors";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";

export function CardNotFoundHeader({ page }: { page: string }) {
    const { id } = useParams<{ id: string }>();
    const { dictionary, locale } = getDictionary();
    const { data: board } = useFindBoardById(id);

    return (
        <Header
            breadcrumbs={boardAncestors(
                COMMON_ROUTES(dictionary, locale).boards,
                id,
                board?.name
            )}
            page={page}
        />
    );
}
