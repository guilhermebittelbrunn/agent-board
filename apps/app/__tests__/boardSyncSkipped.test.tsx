import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardSyncSkipped } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSyncSkipped";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const NOT_FOUND_COPY = /arquivo não encontrado/;
const MORE_COPY = /e mais/;
const SHOWN = 2;
const TOTAL = 5;
const HIDDEN_COPY = "e mais 3";

const backlogSync = (skipped: number, skippedTotal: number) => ({
    syncedAt: "2026-11-26T10:00:00.000Z",
    created: 0,
    updated: 0,
    orphaned: 0,
    skipped: Array.from({ length: skipped }, (_, index) => ({
        path: `specs/features/file-${index}.md`,
        reason: "not_found" as const,
    })),
    skippedTotal,
});

afterEach(cleanup);

describe("BoardSyncSkipped", () => {
    it("lists each skipped file with its reason", () => {
        render(
            <BoardSyncSkipped
                backlogSync={backlogSync(SHOWN, SHOWN) as never}
                boardsDictionary={boardsDictionary}
            />
        );

        expect(screen.getByText("specs/features/file-0.md")).toBeTruthy();
        expect(screen.getByText("specs/features/file-1.md")).toBeTruthy();
        expect(screen.getAllByText(NOT_FOUND_COPY)).toHaveLength(SHOWN);
        expect(screen.queryByText(MORE_COPY)).toBeNull();
    });

    it("shows how many files were left out of the stored list", () => {
        render(
            <BoardSyncSkipped
                backlogSync={backlogSync(SHOWN, TOTAL) as never}
                boardsDictionary={boardsDictionary}
            />
        );

        expect(screen.getByText(HIDDEN_COPY)).toBeTruthy();
    });
});
