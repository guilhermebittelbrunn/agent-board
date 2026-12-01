import { getTranslations } from "@repo/internationalization/server";
import { resolveLocale } from "@repo/internationalization/utils";
import { nextFirestoreQuotaReset } from "@repo/kanban-contract";
import type { Metadata } from "next";
import { ServiceUnavailableClient } from "./ServiceUnavailableClient";

type ServiceUnavailablePageProps = {
    readonly params: Promise<{ locale: string }>;
    readonly searchParams: Promise<{ from?: string | string[] }>;
};

export const generateMetadata = async ({
    params,
}: Pick<ServiceUnavailablePageProps, "params">): Promise<Metadata> => {
    const { locale } = await params;
    const dictionary = await getTranslations(resolveLocale(locale));

    return {
        title: dictionary.apps.app.pages.common.routes.serviceUnavailable,
    };
};

export default async function ServiceUnavailablePage({
    searchParams,
}: Pick<ServiceUnavailablePageProps, "searchParams">) {
    const { from } = await searchParams;
    return (
        <ServiceUnavailableClient
            from={typeof from === "string" ? from : null}
            resetAt={nextFirestoreQuotaReset(new Date()).toISOString()}
        />
    );
}
