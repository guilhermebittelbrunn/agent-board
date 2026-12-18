import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

const { BoardSettingsLink } = await import(
    "@/shared/components/ui/BoardSettingsLink"
);

const label = globalTranslations["pt-br"].apps.app.pages.navbar.settingsLink;

afterEach(cleanup);

describe("BoardSettingsLink", () => {
    it("links the settings of the given board with the translated name", () => {
        render(<BoardSettingsLink boardId="board-1" />);

        const link = screen.getByRole("link", { name: label });
        expect(link.getAttribute("href")).toBe(
            "/pt-br/boards/board-1/settings"
        );
    });
});
