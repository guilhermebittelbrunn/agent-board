import type { Locator, Page } from "@playwright/test";
import { LOCALE, ptBr } from "./dictionary";

const cardCopy = ptBr.apps.app.pages.common.boards.board.card;

export const BOARD_URL = new RegExp(`/${LOCALE}/boards/(?!new\\b)([^/?#]+)$`);

const PLACEHOLDER = /\{\w+\}/;
const PLACEHOLDERS = /\{(\w+)\}/g;
const REGEXP_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const escapeRegExp = (text: string) => text.replace(REGEXP_SPECIAL, "\\$&");

/** Fills `{name}` placeholders, like the app does with the dictionary. */
export const fill = (message: string, values: Record<string, string>) =>
    message.replace(PLACEHOLDERS, (match, key: string) => values[key] ?? match);

/** The whole text of a message whose placeholders vary (a countdown), as a pattern. */
export const messagePattern = (message: string) =>
    new RegExp(`^${message.split(PLACEHOLDER).map(escapeRegExp).join(".+")}$`);

export function boardIdFromUrl(url: string): string {
    const match = new URL(url).pathname.match(BOARD_URL);
    if (!match) {
        throw new Error(`${url} is not the page of a board.`);
    }
    return match[1];
}

export const boardPath = (boardId: string) => `/${LOCALE}/boards/${boardId}`;

export const cardPath = (boardId: string, slug: string) =>
    `${boardPath(boardId)}/cards/${slug}`;

/** The menu button of a card on the board: the keyboard path for every move. */
export const cardActions = (page: Page, title: string) =>
    page.getByRole("button", {
        name: fill(cardCopy.actions, { title }),
        exact: true,
    });

/** A column of the board, named by its title (the count that follows is ignored). */
export const columnRegion = (page: Page, name: string) =>
    page.getByRole("region", {
        name: new RegExp(`^${escapeRegExp(name)}\\b`),
    });

/** The item of a card inside a column or list, found by its title. */
export const cardItem = (scope: Page | Locator, title: string) => {
    const page = "page" in scope ? scope.page() : scope;
    // `has` is matched inside each item, so it must start from the page, not the scope.
    return scope
        .getByRole("listitem")
        .filter({ has: page.getByRole("link", { name: title }) });
};
