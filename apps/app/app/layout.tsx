import { QueryProvider } from "@/shared/providers/QueryProvider";
import "./styles.css";
import { AnalyticsProvider } from "@repo/analytics/provider";
import { resolveConsentBootstrap } from "@repo/analytics/server";
import { fonts } from "@repo/design-system/lib/fonts";
import { cn } from "@repo/design-system/lib/utils";
import { LocaleProvider } from "@repo/internationalization/client";
import { getDictionary } from "@repo/internationalization/server";
import type { Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { getAppSessionUser } from "@/lib/server/authSession";
import { resolvePreferredTimeZone } from "@/lib/server/displayTimeZone";
import { DocumentLangSync } from "@/shared/components/DocumentLangSync";
import { AppDesignProvider } from "@/shared/providers/AppDesignProvider";
import { DisplayTimeZoneProvider } from "@/shared/providers/DisplayTimeZoneProvider";
import ClientLayout from "./[locale]/clientLayout";

type RootLayoutProps = {
    readonly children: ReactNode;
};

export const viewport: Viewport = {
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#fbfaf9" },
        { media: "(prefers-color-scheme: dark)", color: "#0f0e0c" },
    ],
};

const THEME_COOKIE = "x-theme";
const themeClassNames = ["light", "dark"];

/**
 * The account preference is projected into a cookie at sign-in so the very first paint
 * on a new device already matches it. `system` carries no class: it is resolved in the
 * browser, against the OS setting.
 */
async function resolvePreferredTheme(): Promise<string | undefined> {
    const stored = (await cookies()).get(THEME_COOKIE)?.value;
    return stored === "light" || stored === "dark" || stored === "system"
        ? stored
        : undefined;
}

export default async function RootLayout({ children }: RootLayoutProps) {
    const [
        { locale },
        sessionUser,
        preferredTheme,
        preferredTimeZone,
        consent,
    ] = await Promise.all([
        getDictionary(),
        getAppSessionUser(),
        resolvePreferredTheme(),
        resolvePreferredTimeZone(),
        resolveConsentBootstrap(),
    ]);

    return (
        <html
            className={cn(
                fonts,
                // Focus only scrolls when the field leaves the viewport, which still counts the
                // area under the sticky bars; 80 px reserves the 56–57 px bars plus the focus ring.
                "scroll-smooth has-[[data-panel-navbar]]:scroll-pt-20 has-[[data-sticky-action-bar]]:scroll-pb-20",
                preferredTheme && themeClassNames.includes(preferredTheme)
                    ? preferredTheme
                    : undefined
            )}
            lang={locale || "pt-br"}
            suppressHydrationWarning
        >
            <body>
                <DocumentLangSync />
                <LocaleProvider>
                    <QueryProvider>
                        <AnalyticsProvider consent={consent} locale={locale}>
                            <AppDesignProvider defaultTheme={preferredTheme}>
                                <DisplayTimeZoneProvider
                                    initialTimeZone={preferredTimeZone}
                                >
                                    <ClientLayout
                                        actorUid={sessionUser?.uid ?? null}
                                    >
                                        {children}
                                    </ClientLayout>
                                </DisplayTimeZoneProvider>
                            </AppDesignProvider>
                        </AnalyticsProvider>
                    </QueryProvider>
                </LocaleProvider>
            </body>
        </html>
    );
}
