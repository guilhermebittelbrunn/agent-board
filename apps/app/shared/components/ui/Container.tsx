"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { Spinner } from "@repo/design-system/components/ui/spinner";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { useRouter } from "next/navigation";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import {
    PAGE_BODY_CLASS,
    PAGE_FILL_CLASS,
    PAGE_FILL_HEADER_CLASS,
    PAGE_HEADER_SPACING_CLASS,
    PAGE_NARROW_CLASS,
    type PageWidth,
    STICKY_ACTION_BAR_CLASS,
} from "@/shared/components/ui/pageLayout";

type ContainerProps = {
    children?: React.ReactNode;
    className?: string;
    loading?: boolean;
    loadError?: string | null;
    footer?: React.ReactNode;
    showGoBack?: boolean;
    contentOnly?: boolean;
    header?: React.ReactNode;
    width?: PageWidth;
    /** Ends the page at the bottom of the window; the body scrolls inside its own areas. */
    fill?: boolean;
};

type StickyParts = {
    stickyBar: (inner: React.ReactNode) => React.ReactNode;
    backButton: React.ReactNode;
};

function LoadingPanel() {
    return (
        <div className="flex min-h-[40vh] w-full flex-1 items-center justify-center">
            <Spinner className="size-5 text-muted-foreground" />
        </div>
    );
}

function contentOnlyLayout(
    props: {
        body: React.ReactNode;
        showGoBack?: boolean;
    } & StickyParts
) {
    const { body, showGoBack, stickyBar, backButton } = props;
    return (
        <>
            <div className="flex min-h-[50vh] w-full flex-1 flex-col">
                {body}
            </div>
            {showGoBack ? stickyBar(backButton) : null}
        </>
    );
}

function defaultLayout(
    props: {
        body: React.ReactNode;
        footer?: React.ReactNode;
        showGoBack?: boolean;
        fill?: boolean;
    } & StickyParts
) {
    const { body, footer, showGoBack, fill, stickyBar, backButton } = props;
    return (
        <>
            <div
                className={cn(
                    "flex w-full flex-1 flex-col",
                    fill ? "min-h-0" : "min-h-[50vh] md:min-h-min"
                )}
            >
                {body}
            </div>
            {(footer || showGoBack) &&
                stickyBar(
                    <>
                        {showGoBack ? backButton : null}
                        {footer}
                    </>
                )}
        </>
    );
}

export const Container = ({
    children,
    className,
    loading,
    loadError,
    footer,
    showGoBack,
    contentOnly = false,
    header,
    width = "full",
    fill = false,
}: ContainerProps) => {
    const router = useRouter();
    const { dictionary } = getDictionary();
    const backLabel = dictionary.components.footer.back;

    const stickyBar = (inner: React.ReactNode) => (
        <div className={STICKY_ACTION_BAR_CLASS} data-sticky-action-bar="">
            {inner}
        </div>
    );

    const backButton = (
        <Button onClick={() => router.back()} type="button" variant="outline">
            {backLabel}
        </Button>
    );

    const parts: StickyParts = { stickyBar, backButton };

    const renderBody = () => {
        if (loading) {
            return <LoadingPanel />;
        }

        if (loadError) {
            if (contentOnly) {
                return contentOnlyLayout({
                    body: <LoadErrorState message={loadError} />,
                    showGoBack,
                    ...parts,
                });
            }
            return defaultLayout({
                body: <LoadErrorState message={loadError} />,
                footer,
                showGoBack,
                ...parts,
            });
        }

        if (contentOnly) {
            return contentOnlyLayout({
                body: children,
                showGoBack,
                ...parts,
            });
        }

        return defaultLayout({
            body: children,
            footer,
            showGoBack,
            fill,
            ...parts,
        });
    };

    return (
        <div
            className={cn(PAGE_BODY_CLASS, fill && PAGE_FILL_CLASS, className)}
            data-fill-viewport={fill ? "" : undefined}
        >
            {header ? (
                <div
                    className={cn(
                        PAGE_HEADER_SPACING_CLASS,
                        fill && PAGE_FILL_HEADER_CLASS
                    )}
                >
                    {header}
                </div>
            ) : null}
            {width === "narrow" ? (
                <div className={PAGE_NARROW_CLASS}>{renderBody()}</div>
            ) : (
                renderBody()
            )}
        </div>
    );
};
