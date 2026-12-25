import { getDictionary } from "@repo/internationalization/server";
import { NotFoundPage } from "@/shared/components/ui/NotFoundPage";
import { CardNotFoundAction } from "./CardNotFoundAction";
import { CardNotFoundHeader } from "./CardNotFoundHeader";

export default async function CardNotFound() {
    const { dictionary } = await getDictionary();
    const notFoundCopy = dictionary.apps.app.pages.common.boards.notFound.card;

    return (
        <>
            <CardNotFoundHeader page={notFoundCopy.title} />
            <NotFoundPage
                action={<CardNotFoundAction label={notFoundCopy.action} />}
                description={notFoundCopy.description}
                embedded
                title={notFoundCopy.title}
            />
        </>
    );
}
