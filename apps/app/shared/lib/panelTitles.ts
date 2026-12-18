import type { globalTranslations } from "@repo/internationalization/translations/global";
import { getBrand } from "@repo/next-config/brand";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type PanelTitleTemplate = {
    default: string;
    template: string;
};

export function panelTitleTemplate(
    areaName: string,
    brandName = getBrand().name
): PanelTitleTemplate {
    return {
        default: `${areaName} | ${brandName}`,
        template: `%s | ${brandName}`,
    };
}

export const PANEL_PAGE_TITLES = {
    "/boards": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.list,
    "/boards/new": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.create,
    "/boards/[id]": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.board,
    "/boards/[id]/cards/[slug]": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.card,
    "/boards/[id]/settings": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.settings,
    "/boards/[id]/members": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.members,
    "/boards/[id]/activity": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.activity,
    "/boards/[id]/credentials": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.credentials,
    "/boards/[id]/cycles": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.cycles,
    "/boards/[id]/cycles/new": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.newCycle,
    "/boards/[id]/cycles/[cycleId]": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.cycle,
    "/boards/[id]/metrics": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.metrics,
    "/boards/[id]/discoveries": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.discoveries,
    "/boards/[id]/discoveries/[discoveryId]": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.boards.discovery,
    "/runners/queue": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.routes.platform.runners.queue,
    "/help": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.help.title,
    "/account": (dictionary: Dictionary) =>
        dictionary.apps.app.pages.common.account.title,
} as const;

export type PanelPageRoute = keyof typeof PANEL_PAGE_TITLES;
