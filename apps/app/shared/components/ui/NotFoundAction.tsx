import { buttonVariants } from "@repo/design-system/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

type NotFoundActionProps = {
    href: string;
    label: string;
};

export function NotFoundAction({ href, label }: NotFoundActionProps) {
    return (
        <Link className={buttonVariants()} href={href}>
            <span className="flex items-center gap-1.5">
                <ArrowLeft aria-hidden />
                {label}
            </span>
        </Link>
    );
}
