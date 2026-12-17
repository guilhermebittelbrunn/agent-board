import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const CURRENT_KIT = 3;

vi.mock("@repo/kanban-contract", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@repo/kanban-contract")>()),
    KIT_VERSION: CURRENT_KIT,
    isKitOutdated: (found: number | null) =>
        found === null || found < CURRENT_KIT,
}));

const { BoardKitVersionNotice } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardKitVersionNotice"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const kitCopy = boardsDictionary.settings.kit;

const renderNotice = (kitVersion: number | null) =>
    render(
        <BoardKitVersionNotice
            board={
                {
                    kitVersion,
                    repository: { name: "sample-app", defaultBranch: "main" },
                } as unknown as BoardViewDTO
            }
            boardsDictionary={boardsDictionary}
        />
    );

describe("BoardKitVersionNotice", () => {
    afterEach(cleanup);

    it("mostra a versão encontrada e a atual quando o kit está atrás", () => {
        renderNotice(2);
        expect(
            screen.getByText(
                kitCopy.outdated
                    .replace("{found}", "2")
                    .replace("{current}", String(CURRENT_KIT))
            )
        ).toBeTruthy();
    });

    it("não mostra nada quando o kit está na versão atual", () => {
        renderNotice(CURRENT_KIT);
        expect(screen.queryByText(kitCopy.title)).toBeNull();
    });

    it("avisa a ausência do arquivo de versão quando é null", () => {
        renderNotice(null);
        expect(screen.getByText(kitCopy.title)).toBeTruthy();
    });
});
