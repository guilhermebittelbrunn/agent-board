import { getDictionary } from "@repo/internationalization/server";
import { NotFoundPage } from "@/shared/components/ui/NotFoundPage";
import { CardNotFoundAction } from "./CardNotFoundAction";

export default async function CardNotFound() {
    const { dictionary } = await getDictionary();
    const notFoundCopy = dictionary.apps.app.pages.common.boards.notFound.card;

    return (
        <NotFoundPage
            action={<CardNotFoundAction label={notFoundCopy.action} />}
            description={notFoundCopy.description}
            embedded
            title={notFoundCopy.title}
        />
    );
}
