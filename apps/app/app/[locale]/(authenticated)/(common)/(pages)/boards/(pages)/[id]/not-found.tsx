import { getDictionary } from "@repo/internationalization/server";
import { NotFoundAction } from "@/shared/components/ui/NotFoundAction";
import { NotFoundPage } from "@/shared/components/ui/NotFoundPage";
import { COMMON_ROUTES } from "../../../../paths";

export default async function BoardNotFound() {
    const { dictionary, locale } = await getDictionary();
    const notFoundCopy = dictionary.apps.app.pages.common.boards.notFound.board;

    return (
        <NotFoundPage
            action={
                <NotFoundAction
                    href={COMMON_ROUTES(dictionary, locale).boards.list.url}
                    label={notFoundCopy.action}
                />
            }
            description={notFoundCopy.description}
            embedded
            title={notFoundCopy.title}
        />
    );
}
