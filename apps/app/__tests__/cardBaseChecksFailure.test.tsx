import { globalTranslations } from "@repo/internationalization/translations/global";
import type {
    BoardViewDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardBaseChecksFailure } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardBaseChecksFailure";

const { pushMock, dialogProps } = vi.hoisted(() => ({
    pushMock: vi.fn(),
    dialogProps: { current: null as Record<string, unknown> | null },
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: pushMock }),
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog",
    () => ({
        NewSpecDialog: (props: Record<string, unknown>) => {
            dialogProps.current = props;
            return props.open ? <div data-testid="new-spec-dialog" /> : null;
        },
    })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.cardDetail.pullRequest.baseChecks;

const FAILURE_URL =
    "https://github.com/acme/app/commit/m1/checks?check_suite_id=9";

const board = (role: "operator" | "viewer", executor: object | null) =>
    ({
        id: "b",
        access: { effectiveRole: role },
        executor,
    }) as unknown as BoardViewDTO;

const card = {
    slug: "login",
    title: "Login pelo GitHub",
} as unknown as CardDTO;

const pullRequest = {
    number: 12,
    baseRef: "main",
    baseCheckFailure: {
        app: "github-actions",
        name: "GitHub Actions",
        conclusion: "failure",
        url: FAILURE_URL,
        at: "2026-12-16T10:04:12.000Z",
    },
} as unknown as CardPullRequestDTO;

const draw = (viewBoard: BoardViewDTO) =>
    render(
        <CardBaseChecksFailure
            board={viewBoard}
            boardsDictionary={boardsDictionary}
            card={card}
            pullRequest={pullRequest}
        />
    );

afterEach(() => {
    cleanup();
    pushMock.mockReset();
});

describe("CardBaseChecksFailure", () => {
    it("shows the badge, the text and the check as an external link", () => {
        draw(board("operator", {}));

        expect(
            screen.getByText(boardsDictionary.board.card.baseChecksFailed)
        ).toBeTruthy();
        expect(
            screen.getByText("O CI de main falhou depois do merge.")
        ).toBeTruthy();
        const link = screen.getByRole("link", {
            name: "Ver GitHub Actions no GitHub",
        });
        expect(link.getAttribute("href")).toBe(FAILURE_URL);
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toBe("noreferrer");
    });

    it("opens the draft dialog prefilled with the card and the failed check", () => {
        draw(board("operator", {}));

        fireEvent.click(screen.getByRole("button", { name: copy.openFix }));

        expect(screen.getByTestId("new-spec-dialog")).toBeTruthy();
        expect(dialogProps.current?.originSlug).toBe("login");
        const text = dialogProps.current?.initialText as string;
        expect(text.startsWith("Corrigir o CI de main")).toBe(true);
        expect(text).toContain("Login pelo GitHub (login, PR #12)");
        expect(text).toContain(`GitHub Actions\n${FAILURE_URL}`);
    });

    it("sends the person to the new card once the draft is created", () => {
        draw(board("operator", {}));
        fireEvent.click(screen.getByRole("button", { name: copy.openFix }));

        (dialogProps.current?.onCreated as (slug: string) => void)(
            "fix-base-ci"
        );

        expect(pushMock).toHaveBeenCalledWith(
            expect.stringContaining("fix-base-ci")
        );
    });

    it("hides the button without the trigger role or without an executor", () => {
        draw(board("viewer", {}));
        expect(screen.queryByRole("button", { name: copy.openFix })).toBeNull();
        cleanup();

        draw(board("operator", null));
        expect(screen.queryByRole("button", { name: copy.openFix })).toBeNull();
        expect(screen.getByRole("link")).toBeTruthy();
    });
});
