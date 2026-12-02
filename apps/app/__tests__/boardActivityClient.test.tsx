import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardActivityDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard } from "./runCardFixtures";

const BOARD_ID = "agent-board-demo--sample-app";

const { activityState, fetchNextPageMock } = vi.hoisted(() => ({
    activityState: {
        current: {} as Record<string, unknown>,
    },
    fetchNextPageMock: vi.fn(),
}));

const activityCopy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.activity;

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br", id: BOARD_ID }),
}));
vi.mock("@/shared/components/ui/Header", () => ({ Header: () => null }));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav",
    () => ({ BoardSectionNav: () => null })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({
            data: {
                ...runBoard(),
                id: BOARD_ID,
                name: "sample-app",
                access: {
                    role: "owner",
                    githubRole: "admin",
                    effectiveRole: "owner",
                    checkedAt: null,
                },
            },
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardActivity",
    () => ({ useListBoardActivity: () => activityState.current })
);

const { BoardActivityClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/activity/BoardActivityClient"
);

const entry = (id: string, login: string): BoardActivityDTO => ({
    id,
    boardId: BOARD_ID,
    actor: { userId: `u-${login}`, login },
    detail: { kind: "credential_remove", stageKey: "develop" },
    createdAt: "2026-12-02T15:40:00.000Z",
});

const state = (overrides: Record<string, unknown>) => ({
    data: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    fetchNextPage: fetchNextPageMock,
    hasNextPage: false,
    isFetchingNextPage: false,
    ...overrides,
});

beforeEach(() => {
    fetchNextPageMock.mockReset();
    activityState.current = state({});
});

afterEach(cleanup);

describe("BoardActivityClient", () => {
    it("shows the empty state when the board has no activity yet", () => {
        render(<BoardActivityClient />);

        expect(screen.getByText(activityCopy.empty.title)).toBeTruthy();
        expect(screen.queryByRole("list")).toBeNull();
    });

    it("lists the rows and hides the load more button on the last page", () => {
        activityState.current = state({
            data: [entry("a1", "joao-pm"), entry("a2", "maria-dev")],
        });

        render(<BoardActivityClient />);

        const rows = screen
            .getByRole("list", { name: activityCopy.listLabel })
            .querySelectorAll("li");
        expect(rows.length).toBe(2);
        expect(screen.queryByText(activityCopy.loadMore)).toBeNull();
    });

    it("asks for the next page when load more is clicked", () => {
        activityState.current = state({
            data: [entry("a1", "joao-pm")],
            hasNextPage: true,
        });

        render(<BoardActivityClient />);
        fireEvent.click(screen.getByText(activityCopy.loadMore));

        expect(fetchNextPageMock).toHaveBeenCalledTimes(1);
    });

    it("disables load more while the next page is being fetched", () => {
        activityState.current = state({
            data: [entry("a1", "joao-pm")],
            hasNextPage: true,
            isFetchingNextPage: true,
        });

        render(<BoardActivityClient />);
        const button = screen
            .getByText(activityCopy.loadMore)
            .closest("button");

        expect((button as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows the translated message of the API error instead of the list", () => {
        activityState.current = state({
            error: new AxiosError(
                "forbidden",
                "ERR_BAD_REQUEST",
                undefined,
                undefined,
                {
                    status: 403,
                    data: { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                } as AxiosResponse
            ),
        });

        render(<BoardActivityClient />);

        expect(
            screen.getByText("Seu papel neste board não permite esta ação.")
        ).toBeTruthy();
        expect(screen.queryByText(activityCopy.empty.title)).toBeNull();
        expect(screen.queryByRole("list")).toBeNull();
    });
});
