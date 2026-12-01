import type { ReactNode } from "react";

type ServiceLayoutProps = {
    readonly children: ReactNode;
};

export default function ServiceLayout({ children }: ServiceLayoutProps) {
    return children;
}
