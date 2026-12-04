"use client";

import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@repo/design-system/components/ui/breadcrumb";
import { getDictionary } from "@repo/internationalization/client";
import { Fragment, type ReactNode } from "react";
import { COMMON_ROUTES } from "../../../paths";

export type BoardBreadcrumbStep = { label: string; href?: string };

type BoardBreadcrumbProps = {
    boardId: string;
    boardName: string | undefined;
    /** Pages under the board; the last one is the current page. Empty on the kanban. */
    trail?: BoardBreadcrumbStep[];
    /** Stays visible on small screens, where the breadcrumb itself is hidden. */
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
    const steps: BoardBreadcrumbStep[] = [
        { label: routes.list.label, href: routes.list.url },
        {
            label:
                boardName ?? dictionary.apps.app.pages.common.boards.nav.board,
            href: trail.length > 0 ? routes.detail(boardId).url : undefined,
        },
        ...trail,
    ];

    return (
        <div className="flex items-center justify-between gap-3">
            <Breadcrumb className="hidden min-w-0 md:block">
                <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-2">
                    {steps.map((step, index) => (
                        <Fragment key={`${index}-${step.label}`}>
                            {index > 0 && <BreadcrumbSeparator />}
                            <BreadcrumbItem className="min-w-0">
                                {step.href ? (
                                    <BreadcrumbLink
                                        className="truncate"
                                        href={step.href}
                                        title={step.label}
                                    >
                                        {step.label}
                                    </BreadcrumbLink>
                                ) : (
                                    <BreadcrumbPage
                                        className="truncate font-medium"
                                        title={step.label}
                                    >
                                        {step.label}
                                    </BreadcrumbPage>
                                )}
                            </BreadcrumbItem>
                        </Fragment>
                    ))}
                </BreadcrumbList>
            </Breadcrumb>
            {side ? <div className="ms-auto shrink-0">{side}</div> : null}
        </div>
    );
}
