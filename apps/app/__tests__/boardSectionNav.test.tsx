import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSearchTrigger",
    () => ({ BoardSearchTrigger: () => null })
);

const { BoardSectionNav } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const links = {
    board: "/b",
    cycles: "/b/cycles",
    discoveries: "/b/discoveries",
    settings: "/b/settings",
    members: "/b/members",
    credentials: "/b/credentials",
};

afterEach(cleanup);

describe("BoardSectionNav", () => {
    it("hides the Activity tab when no link is given", () => {
        render(
            <BoardSectionNav
                active="board"
                boardsDictionary={boardsDictionary}
                links={links}
            />
        );

        expect(screen.queryByText("Atividade")).toBeNull();
        expect(screen.getByText("Membros")).toBeTruthy();
    });

    it("shows the Activity tab with its link when one is given", () => {
        render(
            <BoardSectionNav
                active="activity"
                boardsDictionary={boardsDictionary}
                links={{ ...links, activity: "/b/activity" }}
            />
        );

        const tab = screen.getByText("Atividade").closest("a");
        expect(tab?.getAttribute("href")).toBe("/b/activity");
        expect(tab?.getAttribute("aria-current")).toBe("page");
    });
});
