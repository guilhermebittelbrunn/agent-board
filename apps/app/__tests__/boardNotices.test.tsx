import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardNotices } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardNotices";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardBacklogAudit",
    () => ({ useFindBoardBacklogAudit: () => ({ data: null }) })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const { noExecutor, noExecutorLink, notices, dispatchPause } =
    boardsDictionary.board;

const paused = {
    pausedAt: "2026-12-20T10:00:00.000Z",
    pausedBy: { login: "octo" },
};

const draw = (
    board: Record<string, unknown>,
    { compact = true }: { compact?: boolean } = {}
) =>
    render(
        <BoardNotices
            board={{ id: "b1", ...board } as unknown as BoardViewDTO}
            boardsDictionary={boardsDictionary}
            canPause
            canPrioritize={false}
            canTrigger
            cardHref={(slug) => slug}
            compact={compact}
            credentialsHref="/credentials"
            isResuming={false}
            onResume={vi.fn()}
        />
    );

const line = () => document.querySelector("output > button.h-10");

afterEach(cleanup);

describe("BoardNotices", () => {
    it("draws nothing without a notice", () => {
        const { container } = draw({ executor: "local" });

        expect(container.innerHTML).toBe("");
    });

    it("sums a single notice in one line", () => {
        draw({ executor: null });

        expect(line()?.textContent).toBe(`${noExecutor}${notices.open}`);
    });

    it("counts the other notices and opens all of them in a sheet", () => {
        draw({ executor: null, dispatchPause: paused });

        expect(line()?.textContent).toBe(
            `${dispatchPause.paused}+1${notices.openMany.replace("{count}", "2")}`
        );
        fireEvent.click(line() as Element);

        const sheet = screen.getByRole("dialog", { name: notices.title });
        expect(sheet.textContent).toContain(noExecutorLink);
        expect(sheet.textContent).toContain(dispatchPause.resume);
    });

    it("keeps the full notices and no summary line outside the kanban", () => {
        draw({ executor: null }, { compact: false });

        expect(line()).toBeNull();
        expect(screen.getByRole("link", { name: noExecutorLink })).toBeTruthy();
    });
});
