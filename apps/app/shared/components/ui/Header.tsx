import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@repo/design-system/components/ui/breadcrumb";
import { cn } from "@repo/design-system/lib/utils";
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
}: HeaderProps) => (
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
                {breadcrumbs?.map((breadcrumb, index) => (
                    <Fragment key={breadcrumb.label}>
                        {index > 0 && (
                            <BreadcrumbSeparator className="hidden md:block" />
                        )}
                        <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
                            <BreadcrumbLink
                                className="truncate"
                                href={breadcrumb.href}
                            >
                                {breadcrumb.label}
                            </BreadcrumbLink>
                        </BreadcrumbItem>
                    </Fragment>
                ))}
                {breadcrumbs && breadcrumbs.length > 0 && (
                    <BreadcrumbSeparator className="hidden md:block" />
                )}
                <BreadcrumbItem className="min-w-0">
                    <BreadcrumbPage className="truncate font-medium">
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
