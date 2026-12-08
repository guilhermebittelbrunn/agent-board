import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BacklogAuditNotice } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BacklogAuditNotice";

const { auditState, createMock } = vi.hoisted(() => ({
    auditState: {
        data: null as unknown,
        isLoading: false,
    },
    createMock: vi.fn(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardBacklogAudit",
    () => ({ useFindBoardBacklogAudit: () => auditState })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardBacklogAuditCrud",
    () => ({
        useBoardBacklogAuditCrud: () => ({
            createAuditMutation: { isPending: false, mutate: createMock },
        }),
    })
);
vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (instant: string) => `em ${instant}`,
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecMarkdown",
    () => ({
        SpecMarkdown: ({ content }: { content: string }) => <p>{content}</p>,
    })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const suspect = (overrides: Record<string, unknown> = {}) => ({
    slug: "slack-alerts",
    title: "Slack",
    status: "in-progress",
    pullRequestNumber: 7,
    blocking: [{ slug: "cycle-alerts", title: "Cycle" }],
    blockingTotal: 1,
    ...overrides,
});

const boardOf = (
    overrides: {
        suspects?: unknown[];
        suspectTotal?: number;
        executor?: string | null;
    } = {}
) =>
    ({
        id: "b1",
        executor:
            overrides.executor === undefined ? "local" : overrides.executor,
        repository: { owner: "o", name: "n" },
        config: {
            baseBranch: "main",
            specAuthoring: { command: "/spec" },
        },
        backlogSync: {
            suspects: overrides.suspects ?? [suspect()],
            suspectTotal:
                overrides.suspectTotal ?? (overrides.suspects ?? [1]).length,
        },
    }) as never;

const audit = (overrides: Record<string, unknown> = {}) => ({
    id: "a1",
    status: "finished",
    endReason: "agent",
    branch: "specs/backlog-audit-2026-12-07-a1",
    requestedByLogin: "octo",
    summary: null,
    pullRequest: null,
    pullRequestError: null,
    createdAt: "2026-12-07T12:00:00.000Z",
    startedAt: null,
    finishedAt: null,
    ...overrides,
});

const renderNotice = (board = boardOf(), canTrigger = true) =>
    render(
        <BacklogAuditNotice
            board={board}
            boardsDictionary={boardsDictionary}
            canTrigger={canTrigger}
            cardHref={(slug) => `/cards/${slug}`}
            credentialsHref="/credentials"
        />
    );

beforeEach(() => {
    auditState.data = null;
    auditState.isLoading = false;
    createMock.mockReset();
});
afterEach(cleanup);

describe("BacklogAuditNotice", () => {
    it("renders nothing without suspects and without a live audit", () => {
        const { container } = renderNotice(boardOf({ suspects: [] }));

        expect(container.textContent).toBe("");
    });

    it("lists the suspect with the cards it blocks, as links", () => {
        renderNotice();

        expect(
            screen.getByText("1 spec parece entregue e não foi arquivada")
        ).toBeTruthy();
        expect(screen.getByText("slack-alerts")).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "cycle-alerts" })
                .getAttribute("href")
        ).toBe("/cards/cycle-alerts");
    });

    it("says how many suspects and blocked cards were left out of the list", () => {
        renderNotice(
            boardOf({
                suspects: [suspect({ blockingTotal: 4 })],
                suspectTotal: 3,
            })
        );

        expect(
            screen.getByText("3 specs parecem entregues e não foram arquivadas")
        ).toBeTruthy();
        expect(screen.getByText("e mais 3")).toBeTruthy();
        expect(screen.getByText("E mais 2 specs.")).toBeTruthy();
    });

    it("asks for confirmation before starting the audit", () => {
        renderNotice();

        fireEvent.click(
            screen.getByRole("button", { name: "Auditar backlog" })
        );
        expect(createMock).not.toHaveBeenCalled();
        expect(screen.getByText("Auditar o backlog?")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Auditar" }));
        expect(createMock).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["no runner", null],
        ["a cloud executor", "cloud"],
    ])(
        "disables the action with the reason and a link on %s",
        (_label, executor) => {
            renderNotice(boardOf({ executor }));

            expect(
                (
                    screen.getByRole("button", {
                        name: "Auditar backlog",
                    }) as HTMLButtonElement
                ).disabled
            ).toBe(true);
            expect(
                screen.getByText(
                    "Nenhum runner seu está online. A auditoria roda só no runner local."
                )
            ).toBeTruthy();
            expect(
                screen
                    .getByRole("link", { name: "Registre ou inicie um runner" })
                    .getAttribute("href")
            ).toBe("/credentials");
        }
    );

    it("enables the action with the test executor", () => {
        renderNotice(boardOf({ executor: "fake" }));

        expect(
            (
                screen.getByRole("button", {
                    name: "Auditar backlog",
                }) as HTMLButtonElement
            ).disabled
        ).toBe(false);
        expect(
            screen.queryByText(
                "Nenhum runner seu está online. A auditoria roda só no runner local."
            )
        ).toBeNull();
    });

    it("hides the action and says why without the permission to trigger", () => {
        renderNotice(boardOf(), false);

        expect(
            screen.queryByRole("button", { name: "Auditar backlog" })
        ).toBeNull();
        expect(
            screen.getByText("Só quem dispara etapas pode auditar o backlog.")
        ).toBeTruthy();
    });

    it.each([
        ["queued", "Auditoria na fila, esperando um runner."],
        ["running", "Auditoria rodando no seu runner."],
    ])("shows the %s audit and no action", (status, text) => {
        auditState.data = audit({ status });
        renderNotice();

        expect(screen.getByText(text, { exact: false })).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: "Auditar backlog" })
        ).toBeNull();
    });

    it("keeps the notice for a live audit even after the suspects are gone", () => {
        auditState.data = audit({ status: "running" });
        renderNotice(boardOf({ suspects: [], suspectTotal: 0 }));

        expect(
            screen.getByText("Auditoria rodando no seu runner.", {
                exact: false,
            })
        ).toBeTruthy();
    });

    it("links the open pull request and the report, with no action", () => {
        auditState.data = audit({
            status: "pr_open",
            summary: "## Relatório da auditoria",
            pullRequest: {
                number: 57,
                url: "https://github.com/o/n/pull/57",
                state: "open",
                openedByBoard: true,
            },
        });
        renderNotice();

        expect(
            screen
                .getByRole("link", { name: "Abrir PR #57" })
                .getAttribute("href")
        ).toBe("https://github.com/o/n/pull/57");
        expect(
            screen.queryByRole("button", { name: "Auditar backlog" })
        ).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Ver relatório" }));
        expect(screen.getByText("## Relatório da auditoria")).toBeTruthy();
    });

    it.each([
        [
            "merged pull request",
            {
                status: "finished",
                pullRequest: {
                    number: 57,
                    url: "u",
                    state: "merged",
                    openedByBoard: true,
                },
            },
            "A PR #57 foi mergeada. Sincronize o backlog para liberar os cards.",
        ],
        [
            "nothing to archive",
            { status: "finished", pullRequest: null },
            "A última auditoria não encontrou nada para arquivar.",
        ],
        [
            "outdated runner",
            { status: "failed", endReason: "runner_outdated" },
            "A última auditoria falhou: seu runner é anterior à auditoria. Atualize o runner e tente de novo.",
        ],
        [
            "pull request that could not be opened",
            { status: "failed", pullRequestError: "GITHUB_UNAVAILABLE" },
            "A auditoria terminou, mas o board não conseguiu abrir a PR da branch specs/backlog-audit-2026-12-07-a1.",
        ],
        ["plain failure", { status: "failed" }, "A última auditoria falhou."],
    ])("says how the audit ended: %s", (_label, overrides, text) => {
        auditState.data = audit(overrides);
        renderNotice();

        expect(screen.getByText(text, { exact: false })).toBeTruthy();
        expect(
            screen.getByRole("button", { name: "Auditar backlog" })
        ).toBeTruthy();
    });
});
