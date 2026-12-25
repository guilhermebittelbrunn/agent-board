"use client";

import { getDictionary } from "@repo/internationalization/client";
import type { ReactNode } from "react";
import { PageTrail, type TrailStep } from "@/shared/components/ui/PageTrail";
import { COMMON_ROUTES } from "../../../paths";
import { boardAncestors } from "./boardAncestors";

type BoardBreadcrumbProps = {
    boardId: string;
    boardName: string | undefined;
    /** Pages under the board; the last one is the current page. Empty on the kanban. */
    trail?: TrailStep[];
    /** Sits at the end of the breadcrumb line. */
    side?: ReactNode;
};

export function BoardBreadcrumb({
    boardId,
    boardName,
    trail = [],
    side,
}: BoardBreadcrumbProps) {
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale).boards;

    return (
        <div className="flex items-center justify-between gap-3">
            <PageTrail
                steps={[
                    ...boardAncestors(routes, boardId, boardName),
                    ...trail,
                ]}
            />
            {side ? <div className="shrink-0">{side}</div> : null}
        </div>
    );
}
