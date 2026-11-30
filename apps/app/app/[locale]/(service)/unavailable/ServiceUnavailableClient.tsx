"use client";

import { postAuthRedirectTarget } from "@repo/auth/redirect";
import { Button } from "@repo/design-system/components/ui/button";
import {
    Card,
    CardContent,
    CardFooter,
    CardHeader,
} from "@repo/design-system/components/ui/card";
import { useDictionary } from "@repo/internationalization/client";
import {
    formatDisplayDateTime,
    useFormatDisplayDateTime,
} from "@/shared/lib/formatDisplayDateTime";

type ServiceUnavailableClientProps = {
    /** When the free Firestore quota resets, computed on the server. */
    readonly resetAt: string;
    /** The page the person was on; only a same-origin, locale-prefixed path is followed. */
    readonly from: string | null;
};

export function ServiceUnavailableClient({
    resetAt,
    from,
}: ServiceUnavailableClientProps) {
    const { dictionary, locale } = useDictionary();
    const unavailableCopy = dictionary.apps.app.pages.common.serviceUnavailable;
    const formatLocal = useFormatDisplayDateTime();
    const retryTarget = postAuthRedirectTarget(from, `/${locale}/boards`);
    const resetText = unavailableCopy.resetAt
        .replace("{local}", formatLocal(resetAt))
        .replace("{utc}", formatDisplayDateTime(resetAt, "UTC"));

    const sections = [
        { label: unavailableCopy.resetLabel, text: resetText },
        { label: unavailableCopy.effectLabel, text: unavailableCopy.effect },
        { label: unavailableCopy.actionLabel, text: unavailableCopy.action },
    ];

    return (
        <main className="flex min-h-dvh w-full items-center justify-center bg-muted/30 p-4 sm:p-6 md:p-10">
            <Card className="w-full max-w-lg border-border/80 shadow-sm">
                <CardHeader className="gap-2">
                    <h1 className="font-semibold text-xl tracking-tight">
                        {unavailableCopy.title}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {unavailableCopy.cause}
                    </p>
                </CardHeader>
                <CardContent>
                    <dl className="flex flex-col gap-4">
                        {sections.map((section) => (
                            <div
                                className="flex flex-col gap-1"
                                key={section.label}
                            >
                                <dt className="font-medium text-sm">
                                    {section.label}
                                </dt>
                                <dd className="text-muted-foreground text-sm">
                                    {section.text}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </CardContent>
                <CardFooter>
                    <Button
                        className="w-full sm:w-auto"
                        onClick={() => window.location.assign(retryTarget)}
                        size="lg"
                    >
                        {unavailableCopy.retry}
                    </Button>
                </CardFooter>
            </Card>
        </main>
    );
}
