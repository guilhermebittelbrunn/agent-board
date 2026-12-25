import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardBranchChanges } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardBranchChanges";

const { hookMock, refetchMock } = vi.hoisted(() => ({
    hookMock: vi.fn(),
    refetchMock: vi.fn(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardBranchChanges",
    () => ({
        useFindCardBranchChanges: (...args: unknown[]) => hookMock(...args),
    })
);

const LOADING_ROWS = 3;
const PARTIAL_TOTALS = /contam só os 2 primeiros/;

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.cardDetail.changes;

const rateLimitedError = () => {
    const config = { headers: new AxiosHeaders() };
    return new AxiosError("Request failed", "ERR_BAD_RESPONSE", config, {}, {
        status: 503,
        statusText: "Service Unavailable",
        headers: new AxiosHeaders(),
        config,
        data: { error: { code: "GITHUB_RATE_LIMITED" } },
    } as never);
};

const board = { id: "b1" } as BoardViewDTO;
const card = (extra: Partial<CardDTO> = {}) =>
    ({ slug: "x", branch: "feat/x", lane: "stage", ...extra }) as CardDTO;

const ready = (extra: Record<string, unknown> = {}) => ({
    status: "ready",
    base: "main",
    headSha: "abcdef1234567",
    additions: 40,
    deletions: 7,
    changedFiles: 2,
    totalsExact: true,
    truncated: false,
    url: "https://github.com/o/r/compare/main...feat/x",
    files: [
        {
            path: "<b>bold</b>.md",
            previousPath: null,
            status: "added",
            additions: 30,
            deletions: 0,
            url: "https://github.com/o/r/compare/main...feat/x#diff-1",
        },
        {
            path: "new.md",
            previousPath: "old.md",
            status: "renamed",
            additions: 10,
            deletions: 7,
            url: "https://github.com/o/r/compare/main...feat/x#diff-2",
        },
    ],
    ...extra,
});

const state = (extra: Record<string, unknown> = {}) => ({
    data: undefined,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: refetchMock,
    ...extra,
});

const renderSection = (extra: Partial<CardDTO> = {}) =>
    render(
        <CardBranchChanges
            board={board}
            boardsDictionary={boardsDictionary}
            card={card(extra)}
        />
    );

const open = () =>
    fireEvent.click(screen.getByRole("button", { name: copy.title }));

beforeEach(() => {
    hookMock.mockReset();
    refetchMock.mockReset();
    hookMock.mockReturnValue(state({ data: ready() }));
});

afterEach(cleanup);

describe("CardBranchChanges", () => {
    it("stays closed and reads nothing until opened", () => {
        renderSection();

        expect(screen.getByText(copy.title)).toBeTruthy();
        expect(hookMock).not.toHaveBeenCalled();

        open();

        expect(hookMock).toHaveBeenCalledWith(
            "b1",
            expect.objectContaining({ slug: "x" })
        );
    });

    it("does not render for a card in tasks or without a branch", () => {
        const tasks = renderSection({ lane: "tasks" });
        expect(tasks.container.textContent).toBe("");
        cleanup();
        const noBranch = renderSection({ branch: null });
        expect(noBranch.container.textContent).toBe("");
    });

    it("shows loading rows while reading", () => {
        hookMock.mockReturnValue(state({ isLoading: true }));
        renderSection();
        open();

        expect(
            document.querySelectorAll('[data-slot="skeleton"]')
        ).toHaveLength(LOADING_ROWS);
    });

    it("shows totals, short sha, rename and file names as text", () => {
        renderSection();
        open();

        expect(screen.getByText("2 arquivos · em abcdef1")).toBeTruthy();
        expect(screen.getByText("<b>bold</b>.md")).toBeTruthy();
        expect(document.querySelector("b")).toBeNull();
        expect(screen.getByText("old.md → new.md")).toBeTruthy();
        expect(
            screen.getByText("<b>bold</b>.md").closest("a")?.getAttribute("rel")
        ).toBe("noreferrer noopener");
        expect(
            screen
                .getByRole("link", { name: copy.openOnGithub })
                .getAttribute("href")
        ).toBe("https://github.com/o/r/compare/main...feat/x");
    });

    it("says the branch has no changes against the base", () => {
        hookMock.mockReturnValue(
            state({ data: ready({ files: [], changedFiles: 0 }) })
        );
        renderSection();
        open();

        expect(
            screen.getByText("Nenhuma mudança em relação a main.")
        ).toBeTruthy();
    });

    it("says the branch is not on GitHub", () => {
        hookMock.mockReturnValue(
            state({
                data: { status: "missing", base: "main", branch: "feat/x" },
            })
        );
        renderSection();
        open();

        expect(screen.getByText(copy.missing)).toBeTruthy();
    });

    it("warns with the exact total when a pull request cut the list", () => {
        hookMock.mockReturnValue(
            state({ data: ready({ truncated: true, changedFiles: 412 }) })
        );
        renderSection();
        open();

        expect(
            screen.getByText(
                "Mostrando 2 de 412 arquivos. Veja a lista completa no GitHub."
            )
        ).toBeTruthy();
    });

    it("warns that the totals are partial without a pull request", () => {
        hookMock.mockReturnValue(
            state({ data: ready({ truncated: true, totalsExact: false }) })
        );
        renderSection();
        open();

        expect(screen.getByText(PARTIAL_TOTALS)).toBeTruthy();
    });

    it("shows the translated error and retries on demand", () => {
        hookMock.mockReturnValue(
            state({
                error: rateLimitedError(),
            })
        );
        renderSection();
        open();

        fireEvent.click(screen.getByRole("button", { name: copy.retry }));

        expect(refetchMock).toHaveBeenCalledTimes(1);
        expect(
            screen.getByText(
                globalTranslations["pt-br"].packages.utils.apiErrors
                    .GITHUB_RATE_LIMITED
            )
        ).toBeTruthy();
    });
});
