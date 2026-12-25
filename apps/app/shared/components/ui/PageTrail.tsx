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
import Link from "next/link";
import { Fragment, type MouseEvent } from "react";

export type TrailStep = { label: string; href?: string };

type PageTrailProps = {
    /** From the top level to the current page; the last one is never a link. */
    steps: TrailStep[];
    /** Lets the detail overlay close itself before the navigation. */
    onStepClick?: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
};

const DEPTH_OF_A_HALF_WIDTH_STEP = 3;

/**
 * How each step gives up width so the trail stays on one line: the top level never does, the
 * second keeps a share of the line and the current page takes the cut first.
 */
function stepWidthClass(index: number, total: number): string {
    if (index === 0) {
        return "shrink-0";
    }
    if (index === total - 1) {
        return "min-w-6 shrink-[9999]";
    }
    if (index === 1) {
        return cn(
            "shrink-0",
            total > DEPTH_OF_A_HALF_WIDTH_STEP ? "max-w-1/3" : "max-w-1/2"
        );
    }
    return "min-w-10";
}

export function PageTrail({ steps, onStepClick }: PageTrailProps) {
    return (
        <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap gap-0.5 sm:gap-1.5">
                {steps.map(({ label, href }, index) => (
                    <Fragment key={`${index}-${label}`}>
                        {index > 0 && (
                            <BreadcrumbSeparator className="shrink-0" />
                        )}
                        <BreadcrumbItem
                            className={stepWidthClass(index, steps.length)}
                        >
                            {href && index < steps.length - 1 ? (
                                <BreadcrumbLink
                                    asChild
                                    className="inline-flex h-10 min-w-10 items-center rounded-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:h-auto md:min-w-0"
                                >
                                    <Link
                                        href={href}
                                        onClick={(event) =>
                                            onStepClick?.(event, href)
                                        }
                                        title={label}
                                    >
                                        <span className="truncate">
                                            {label}
                                        </span>
                                    </Link>
                                </BreadcrumbLink>
                            ) : (
                                <BreadcrumbPage
                                    className="truncate font-medium"
                                    title={label}
                                >
                                    {label}
                                </BreadcrumbPage>
                            )}
                        </BreadcrumbItem>
                    </Fragment>
                ))}
            </BreadcrumbList>
        </Breadcrumb>
    );
}
