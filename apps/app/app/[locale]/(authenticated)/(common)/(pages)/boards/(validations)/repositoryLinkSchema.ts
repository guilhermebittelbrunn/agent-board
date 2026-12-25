import type { globalTranslations } from "@repo/internationalization/translations/global";
import { z } from "zod";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

const GITHUB_URL =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:[/?#].*)?$/i;
const SHORT_NAME = /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?$/;

export type RepositoryLinkFormValues = { link: string };

/** `owner/name` from a GitHub URL (with or without `.git` and trailing path) or from `owner/name` itself. */
export function parseRepositoryLink(value: string): string | null {
    const text = value.trim();
    const match = GITHUB_URL.exec(text) ?? SHORT_NAME.exec(text);
    if (!match || match[2] === "." || match[2] === "..") {
        return null;
    }
    return `${match[1]}/${match[2]}`;
}

export function buildRepositoryLinkSchema(dictionary: Dictionary) {
    const linkCopy = dictionary.apps.app.pages.common.boards.wizard.link;

    return z.object({
        link: z
            .string()
            .refine((value) => parseRepositoryLink(value) !== null, {
                message: linkCopy.invalid,
            }),
    });
}
