import { getDictionary } from "@repo/internationalization/server";
import { Header } from "@/shared/components/ui/Header";
import { NotFoundAction } from "@/shared/components/ui/NotFoundAction";
import { NotFoundPage } from "@/shared/components/ui/NotFoundPage";
import { COMMON_ROUTES } from "../../../../paths";

export default async function BoardNotFound() {
    const { dictionary, locale } = await getDictionary();
    const notFoundCopy = dictionary.apps.app.pages.common.boards.notFound.board;

    const { list } = COMMON_ROUTES(dictionary, locale).boards;

    return (
        <>
            <Header
                breadcrumbs={[{ label: list.label, href: list.url }]}
                page={notFoundCopy.title}
            />
            <NotFoundPage
                action={
                    <NotFoundAction
                        href={list.url}
                        label={notFoundCopy.action}
                    />
                }
                description={notFoundCopy.description}
                embedded
                title={notFoundCopy.title}
            />
        </>
    );
}
