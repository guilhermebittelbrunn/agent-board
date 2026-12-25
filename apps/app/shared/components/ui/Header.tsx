"use client";

import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";
import { PageTrail } from "@/shared/components/ui/PageTrail";
import { PAGE_TOPBAR_CLASS } from "@/shared/components/ui/pageLayout";

type HeaderProps = {
    page: string;
    breadcrumbs?: { label: string; href: string }[];
    children?: ReactNode;
    sideElement?: ReactNode;
    center?: ReactNode;
};

export const Header = ({
    breadcrumbs = [],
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
        <PageTrail steps={[...breadcrumbs, { label: page }]} />
        {center}
        {(sideElement || center) && (
            <div className="flex shrink-0 items-center justify-end gap-2">
                {sideElement}
            </div>
        )}
        {children}
    </header>
);
