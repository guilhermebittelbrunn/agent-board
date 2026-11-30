import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from "@repo/design-system/components/ui/avatar";
import { cn } from "@repo/design-system/lib/utils";
import { getBrand } from "@repo/next-config/brand";
import { KanbanIcon } from "lucide-react";

type BrandMarkProps = {
    className?: string;
};

export function BrandMark({ className }: BrandMarkProps) {
    const brand = getBrand();

    return (
        <span className={cn("flex min-w-0 items-center gap-2", className)}>
            <Avatar className="size-6 rounded-md">
                <AvatarImage alt="" src={brand.logoUrl ?? undefined} />
                <AvatarFallback className="rounded-md bg-primary text-primary-foreground">
                    <KanbanIcon aria-hidden className="size-3.5" />
                </AvatarFallback>
            </Avatar>
            <span className="truncate font-semibold text-sm tracking-tight">
                {brand.name}
            </span>
        </span>
    );
}
