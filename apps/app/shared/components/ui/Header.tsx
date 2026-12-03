"use client";

import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@repo/design-system/components/ui/breadcrumb";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { ChevronLeftIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { PAGE_TOPBAR_CLASS } from "@/shared/components/ui/pageLayout";

type HeaderProps = {
    page: string;
    breadcrumbs?: { label: string; href: string }[];
    children?: ReactNode;
    sideElement?: ReactNode;
    center?: ReactNode;
};

export const Header = ({
    breadcrumbs,
    page,
    children,
    sideElement,
    center,
}: HeaderProps) => {
    const { dictionary } = getDictionary();
    const parent = breadcrumbs?.at(-1);

    return (
        <header
            className={cn(
                PAGE_TOPBAR_CLASS,
                center
                    ? "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                    : "justify-between"
            )}
        >
            <Breadcrumb className="min-w-0">
                <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-2">
                    {parent ? (
                        <BreadcrumbItem className="min-w-0 md:hidden">
                            <BreadcrumbLink
                                aria-label={dictionary.components.breadcrumb.backTo.replace(
                                    "{page}",
                                    parent.label
                                )}
                                className="inline-flex min-w-0 items-center gap-1"
                                href={parent.href}
                            >
                                <ChevronLeftIcon
                                    aria-hidden
                                    className="size-4 shrink-0"
                                />
                                <span className="truncate" title={parent.label}>
                                    {parent.label}
                                </span>
                            </BreadcrumbLink>
                        </BreadcrumbItem>
                    ) : null}
                    {breadcrumbs?.map((breadcrumb, index) => (
                        <Fragment key={breadcrumb.label}>
                            {index > 0 && (
                                <BreadcrumbSeparator className="hidden md:block" />
                            )}
                            <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
                                <BreadcrumbLink
                                    className="truncate"
                                    href={breadcrumb.href}
                                    title={breadcrumb.label}
                                >
                                    {breadcrumb.label}
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                        </Fragment>
                    ))}
                    {parent && (
                        <BreadcrumbSeparator className="hidden md:block" />
                    )}
                    <BreadcrumbItem
                        className={cn(
                            "min-w-0",
                            parent && "hidden md:inline-flex"
                        )}
                    >
                        <BreadcrumbPage
                            className="truncate font-medium"
                            title={page}
                        >
                            {page}
                        </BreadcrumbPage>
                    </BreadcrumbItem>
                </BreadcrumbList>
            </Breadcrumb>
            {center}
            {(sideElement || center) && (
                <div className="flex shrink-0 items-center justify-end gap-2">
                    {sideElement}
                </div>
            )}
            {children}
        </header>
    );
};
