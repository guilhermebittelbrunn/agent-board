import { ModeToggle } from "@repo/design-system/components/ui/mode-toggle";
import type { ReactNode } from "react";
import { BrandMark } from "@/shared/components/ui/BrandMark";
import { PAGE_GUTTER_CLASS } from "@/shared/components/ui/pageLayout";

type AuthLayoutProps = {
    readonly children: ReactNode;
};

const AuthLayout = ({ children }: AuthLayoutProps) => (
    <div className="flex min-h-dvh flex-col">
        <header
            className={`flex h-14 shrink-0 items-center justify-between gap-2 ${PAGE_GUTTER_CLASS}`}
        >
            <BrandMark />
            <ModeToggle triggerProps={{ size: "icon" }} />
        </header>
        <main className="flex flex-1 items-center justify-center px-4 pt-6 pb-24 [body:has([data-cookie-banner])_&]:pb-96">
            <div className="flex w-full max-w-sm flex-col">{children}</div>
        </main>
    </div>
);

export default AuthLayout;
