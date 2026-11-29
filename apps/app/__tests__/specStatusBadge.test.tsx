import { globalTranslations } from "@repo/internationalization/translations/global";
import { SPEC_STATUSES } from "@repo/kanban-contract";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
    SpecStatusBadge,
    specStatusLabel,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecStatusBadge";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

afterEach(cleanup);

describe("SpecStatusBadge", () => {
    it("shows the translated label of every known status with a dot", () => {
        for (const status of SPEC_STATUSES) {
            const { container, unmount } = render(
                <SpecStatusBadge
                    boardsDictionary={boardsDictionary}
                    status={status}
                />
            );
            expect(
                screen.getByText(boardsDictionary.board.specStatus[status])
            ).toBeTruthy();
            expect(container.querySelector("[aria-hidden]")).not.toBeNull();
            unmount();
        }
    });

    it("shows an unknown status as the file wrote it, neutral and without a dot", () => {
        const { container } = render(
            <SpecStatusBadge boardsDictionary={boardsDictionary} status="wip" />
        );

        const badge = screen.getByText("wip");
        expect(badge.className).not.toContain("font-mono");
        expect(container.querySelector("[aria-hidden]")).toBeNull();
        expect(container.querySelector("[data-spec-status]")).toBeNull();
    });

    it("labels a status for use in a sentence", () => {
        expect(specStatusLabel("approved", boardsDictionary)).toBe("Aprovada");
        expect(specStatusLabel("wip", boardsDictionary)).toBe("wip");
    });
});
