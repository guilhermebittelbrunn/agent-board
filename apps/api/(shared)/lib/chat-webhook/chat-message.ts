import { globalTranslations } from "@repo/internationalization/translations/global";
import { resolveLocale } from "@repo/internationalization/utils";
import {
    describeNotification,
    type NotificationParamValue,
    type NotificationType,
    notificationPath,
} from "@repo/sdk/src/types";

export type ChatNotice = {
    type: NotificationType;
    dedupeKey: string;
    params: Record<string, NotificationParamValue>;
};

const MAX_VALUE_LENGTH = 150;
/** The values a person typed; the others are ids and keys the copy and the link compare. */
const FREE_TEXT_PARAMS = [
    "cardTitle",
    "boardName",
    "stageTitle",
    "toStageTitle",
    "checkName",
    "ownerLogin",
    "reviewerLogin",
] as const;
const WHITESPACE_RUN = /\s+/g;
const MARKDOWN_CHARACTERS = /[\\*_~`|<>#[\]]/g;
const MASS_MENTION = /@(everyone|here)/gi;
const TRAILING_SLASHES = /\/+$/;

function plainText(value: string): string {
    const oneLine = value.replace(WHITESPACE_RUN, " ").trim();
    const characters = Array.from(oneLine);
    const short =
        characters.length > MAX_VALUE_LENGTH
            ? `${characters.slice(0, MAX_VALUE_LENGTH - 1).join("")}…`
            : oneLine;
    return short.replace(MARKDOWN_CHARACTERS, "\\$&");
}

function escapedParams(params: ChatNotice["params"]): ChatNotice["params"] {
    const escaped = { ...params };
    for (const key of FREE_TEXT_PARAMS) {
        const value = escaped[key];
        if (typeof value === "string") {
            escaped[key] = plainText(value);
        }
    }
    return escaped;
}

// `allowed_mentions` already silences the mention; the zero width space keeps the text
// from matching one at all. It runs on the filled copy, which writes `@{ownerLogin}`.
const withoutMassMention = (text: string): string =>
    text.replace(MASS_MENTION, "@\u200b$1");

function message(
    title: string,
    body: string,
    path: string | null,
    appUrl: string | undefined
): string {
    const lines = [`**${title}**`, body].map(withoutMassMention);
    if (appUrl && path) {
        const base = appUrl.replace(TRAILING_SLASHES, "");
        lines.push(`${base}/${resolveLocale(null)}${path}`);
    }
    return lines.join("\n");
}

const notificationsCopy = () =>
    globalTranslations[resolveLocale(null)].apps.app.shared.notifications;

export function chatMessage(
    notice: Pick<ChatNotice, "type" | "params">,
    appUrl: string | undefined
): string {
    const { title, body } = describeNotification(notificationsCopy(), {
        type: notice.type,
        params: escapedParams(notice.params),
    });
    return message(title, body, notificationPath(notice), appUrl);
}

export function chatTestMessage(
    board: { id: string; name: string },
    appUrl: string | undefined
): string {
    const { title, body } = notificationsCopy().chatTest;
    const name = plainText(board.name);
    return message(
        title,
        body.replace("{boardName}", () => name),
        `/boards/${encodeURIComponent(board.id)}`,
        appUrl
    );
}
