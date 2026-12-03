"use client";

import { Select } from "@repo/design-system/components/ui/select";
import { cn } from "@repo/design-system/lib/utils";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

export type SectionMenuItem = {
    key: string;
    label: string;
    icon: ReactNode;
};

type SectionMenuLayoutProps = {
    items: SectionMenuItem[];
    /** Accessible name of the menu and label of the compact select. */
    label: string;
    children: (activeKey: string) => ReactNode;
};

export function SectionMenuLayout({
    items,
    label,
    children,
}: SectionMenuLayoutProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const requested = searchParams.get("section");
    const active = items.some((item) => item.key === requested)
        ? (requested as string)
        : (items[0]?.key ?? "");

    const select = (key: string) => {
        const next = new URLSearchParams(searchParams.toString());
        next.set("section", key);
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    };

    return (
        <div className="grid w-full gap-6 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
            <nav
                aria-label={label}
                className="hidden md:sticky md:top-[calc(3.5rem+1rem)] md:block md:self-start"
            >
                <ul className="flex flex-col gap-1">
                    {items.map((item) => (
                        <li key={item.key}>
                            <button
                                aria-current={
                                    item.key === active ? "page" : undefined
                                }
                                className={cn(
                                    "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
                                    item.key === active
                                        ? "bg-muted font-medium text-foreground"
                                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                                )}
                                onClick={() => select(item.key)}
                                type="button"
                            >
                                {item.icon}
                                {item.label}
                            </button>
                        </li>
                    ))}
                </ul>
            </nav>
            <div className="md:hidden">
                <Select
                    label={label}
                    onValueChange={select}
                    options={items.map(({ key, label: itemLabel, icon }) => ({
                        value: key,
                        label: itemLabel,
                        icon,
                    }))}
                    searchable={false}
                    value={active}
                />
            </div>
            <div className="flex min-w-0 max-w-3xl flex-col gap-6">
                {children(active)}
            </div>
        </div>
    );
}
