import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardCardItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem";
import { CardPullRequest } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest";
import { cardRunReason } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardRunReason";
import { runCard } from "./runCardFixtures";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({ useBoardDispatchPause: () => null })
);

const { mutateMock, pending, actions, cardEvents } = vi.hoisted(() => {
    const action = () => ({ mutate: vi.fn(), isPending: false });
    return {
        mutateMock: vi.fn(),
        pending: { value: false },
        cardEvents: { value: [] as unknown[] },
        actions: {
            markInfraPendingMutation: action(),
            syncPullRequestMutation: action(),
            markPullRequestReadyMutation: action(),
            updatePullRequestBranchMutation: action(),
            mergePullRequestMutation: action(),
            resolvePullRequestConflictsMutation: action(),
        },
    };
});

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            openPullRequestMutation: {
                mutate: mutateMock,
                isPending: pending.value,
            },
            ...actions,
        }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListCardEvents",
    () => ({
        useListCardEvents: () => ({
            data: cardEvents.value,
            isLoading: false,
            error: null,
        }),
    })
);

const { changes } = vi.hoisted(() => ({
    changes: { value: {} as { data?: unknown; error?: unknown } },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardBranchChanges",
    () => ({ useFindCardBranchChanges: () => changes.value })
);

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => `em-${value}`,
    useFormatDisplayTime: () => (value: string) => `as-${value}`,
}));

const PULL_REQUEST_LINE = /PR #12/;
const OPEN_CHECK_LINK = /Abrir o check/;

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const apiErrors = globalTranslations["pt-br"].packages.utils.apiErrors;

const parsed = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [
        { key: "test", column: "Testando", command: "/test" },
        {
            key: "pr",
            column: "Aguardando PR",
            command: "/observe",
            onPrComment: "/mediate",
            onConflict: "/resolve-conflicts",
            pullRequest: { mergeMethod: "squash" },
        },
    ],
});
if (!parsed.success) {
    throw new Error("invalid config");
}
const PR_CONFIG = parsed.data;
const CONFIG_WITHOUT_CONFLICT_COMMAND = {
    ...PR_CONFIG,
    stages: PR_CONFIG.stages.map((stage) => ({
        ...stage,
        onConflict: undefined,
    })),
};

const CONFIG_WITHOUT_REQUIRED_CHECKS = {
    ...PR_CONFIG,
    stages: PR_CONFIG.stages.map((stage) =>
        stage.pullRequest
            ? {
                  ...stage,
                  pullRequest: { ...stage.pullRequest, requireChecks: false },
              }
            : stage
    ),
};

const board = (
    role: "operator" | "viewer" = "operator",
    config: BoardViewDTO["config"] = PR_CONFIG
) =>
    ({
        id: "b",
        config,
        access: { effectiveRole: role },
    }) as unknown as BoardViewDTO;

const pullRequest = (
    extra: Partial<CardPullRequestDTO> = {}
): CardPullRequestDTO => ({
    number: 12,
    url: "https://github.com/acme/app/pull/12",
    title: "Login",
    draft: true,
    state: "open",
    headRef: "feat/login",
    baseRef: "main",
    headSha: "sha",
    commits: 3,
    openedAt: "2026-11-27T10:00:00.000Z",
    openedByBoard: true,
    closedAt: null,
    closedByLogin: null,
    mergeability: "clean",
    behindBy: 0,
    checks: [],
    reviews: [],
    checksSummary: "pending",
    reviewsSummary: null,
    pendingComment: false,
    previews: [],
    ...extra,
});

const preview = (
    extra: Partial<CardPullRequestDTO["previews"][number]> = {}
): CardPullRequestDTO["previews"][number] => ({
    environment: "Preview – app",
    state: "success",
    url: "https://app-preview.example.com/",
    deploymentId: 42,
    statusId: 9001,
    headSha: "sha",
    at: "2026-11-27T10:00:00.000Z",
    ...extra,
});

const PREVIEW_LINK = /Preview/;

const MERGE_NOTE =
    "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Concluído.";

const discarding = (isPending = true) => ({
    reason: "Ideia fora do foco",
    stageKey: "test",
    by: { kind: "person" as const, userId: "u1", login: "qa-discard" },
    at: "2026-12-08T10:00:00.000Z",
    pending: isPending,
    recorded: isPending ? null : true,
});

const prCard = (overrides: Partial<CardDTO> = {}) =>
    runCard("login", { stageKey: "pr", ...overrides });

const draw = (
    card: CardDTO,
    role: "operator" | "viewer" = "operator",
    config: BoardViewDTO["config"] = PR_CONFIG
) =>
    render(
        <CardPullRequest
            board={board(role, config)}
            boardsDictionary={boardsDictionary}
            card={card}
        />
    );

beforeEach(() => {
    mutateMock.mockReset();
    pending.value = false;
    cardEvents.value = [];
    changes.value = {};
    for (const mutation of Object.values(actions)) {
        mutation.mutate.mockReset();
        mutation.isPending = false;
    }
});
afterEach(cleanup);

const DIALOG_CAP = /max-h-\[calc\(100dvh-2rem\)\].*overflow-y-auto/;

describe("CardPullRequest", () => {
    it("renders nothing without a pull request nor an error", () => {
        const { container } = draw(prCard());

        expect(container.innerHTML).toBe("");
    });

    it("shows an open draft with its branches, commits and empty lists", () => {
        draw(prCard({ pullRequest: pullRequest() }));

        const link = screen.getByRole("link", { name: "#12 Login" });
        expect(link.getAttribute("href")).toBe(
            "https://github.com/acme/app/pull/12"
        );
        expect(link.getAttribute("rel")).toBe("noreferrer noopener");
        expect(screen.getByText("Rascunho")).toBeTruthy();
        expect(screen.getByText("Aberta")).toBeTruthy();
        expect(
            screen.getByText(
                "feat/login → main · 3 commits · aberta pelo board em em-2026-11-27T10:00:00.000Z"
            )
        ).toBeTruthy();
        expect(screen.getByText("Nenhum check concluído ainda")).toBeTruthy();
        expect(screen.getByText("Nenhuma review ainda")).toBeTruthy();
        expect(screen.getByText(MERGE_NOTE)).toBeTruthy();
    });

    it("tells the card goes to Descartados in the note of a discarding card", () => {
        draw(prCard({ pullRequest: pullRequest(), discard: discarding() }));

        expect(
            screen.getByText(
                "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Descartados."
            )
        ).toBeTruthy();
        expect(screen.queryByText(MERGE_NOTE)).toBeNull();
    });

    it("keeps the usual note when the discard is no longer pending", () => {
        draw(
            prCard({
                pullRequest: pullRequest(),
                discard: discarding(false),
            })
        );

        expect(screen.getByText(MERGE_NOTE)).toBeTruthy();
    });

    it("lists checks with the summary and reviews by person", () => {
        draw(
            prCard({
                pullRequest: pullRequest({
                    checks: [
                        {
                            app: "github-actions",
                            name: "CI",
                            conclusion: "failure",
                            headSha: "sha",
                            at: "2026-11-27T10:00:00.000Z",
                        },
                    ],
                    checksSummary: "failure",
                    reviews: [
                        {
                            login: "qa-pr-flow",
                            state: "changes_requested",
                            at: "2026-11-27T10:00:00.000Z",
                        },
                    ],
                    pendingComment: true,
                }),
            })
        );

        expect(screen.getByText("Checks falhando")).toBeTruthy();
        expect(screen.getByText("Falhou")).toBeTruthy();
        expect(screen.getByText("@qa-pr-flow")).toBeTruthy();
        expect(screen.getByText("Pediu mudanças")).toBeTruthy();
        expect(
            screen.getByText("Comentário novo esperando o /mediate")
        ).toBeTruthy();
    });

    describe("check links", () => {
        const withCheck = (extra: object) =>
            draw(
                prCard({
                    pullRequest: pullRequest({
                        checks: [
                            {
                                app: "vercel",
                                name: "Vercel",
                                conclusion: "success",
                                headSha: "sha",
                                at: "2026-11-27T10:00:00.000Z",
                                ...extra,
                            },
                        ],
                        checksSummary: "success",
                    }),
                })
            );

        it("opens an https check in a new tab, naming the domain", () => {
            withCheck({ url: "https://vercel.com/acme/app/9xYz" });

            const link = screen.getByRole("link", {
                name: "Abrir o check Vercel em vercel.com",
            });
            expect(link.getAttribute("href")).toBe(
                "https://vercel.com/acme/app/9xYz"
            );
            expect(link.getAttribute("target")).toBe("_blank");
            expect(link.getAttribute("rel")).toContain("noopener");
            expect(link.getAttribute("title")).toBe("vercel.com");
        });

        it("links a commit status the same way", () => {
            withCheck({
                source: "status",
                description: null,
                url: "https://vercel.com/acme/app/9xYz",
            });

            expect(
                screen.getByRole("link", {
                    name: "Abrir o check Vercel em vercel.com",
                })
            ).toBeTruthy();
        });

        it.each([
            ["null", { url: null }],
            ["missing", {}],
            ["http", { url: "http://vercel.com/a" }],
            ["javascript", { url: "javascript:alert(1)" }],
        ])(
            "shows the name without a link when the link is %s",
            (_name, extra) => {
                withCheck(extra);

                expect(screen.getByText("Vercel")).toBeTruthy();
                expect(
                    screen.queryByRole("link", { name: OPEN_CHECK_LINK })
                ).toBeNull();
            }
        );
    });

    it("lists a status and a suite of the same name apart, with the unfinished status in progress", () => {
        const error = vi.spyOn(console, "error");
        const check = (extra: object) => ({
            app: "vercel",
            name: "Vercel",
            conclusion: "success",
            headSha: "sha",
            at: "2026-11-27T10:00:00.000Z",
            ...extra,
        });
        draw(
            prCard({
                pullRequest: pullRequest({
                    checks: [
                        check({}),
                        check({
                            conclusion: "in_progress",
                            source: "status",
                            description: null,
                        }),
                    ],
                }),
            })
        );

        expect(screen.getAllByText("Vercel")).toHaveLength(2);
        expect(screen.getByText("Em andamento")).toBeTruthy();
        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    it("shows who merged and who closed without merge", () => {
        draw(
            prCard({
                lane: "done",
                stageKey: null,
                pullRequest: pullRequest({
                    state: "merged",
                    closedByLogin: "merger",
                }),
            })
        );
        expect(screen.getByText("Mergeada")).toBeTruthy();
        expect(screen.getByText("Mergeada por @merger")).toBeTruthy();
        expect(screen.queryByText("Rascunho")).toBeNull();
        expect(screen.queryByText(MERGE_NOTE)).toBeNull();

        cleanup();
        draw(
            prCard({
                lane: "tasks",
                stageKey: null,
                pullRequest: pullRequest({
                    state: "closed",
                    closedByLogin: "closer",
                }),
            })
        );
        expect(screen.getByText("Fechada sem merge por @closer")).toBeTruthy();
    });

    it("translates the failure and lets an operator try again", () => {
        const card = prCard({
            pullRequestError: {
                code: "GITHUB_APP_PERMISSION_MISSING",
                at: "2026-11-27T10:00:00.000Z",
            },
        });
        draw(card);

        expect(screen.getByText("Não foi possível abrir a PR")).toBeTruthy();
        expect(
            screen.getByText(apiErrors.GITHUB_APP_PERMISSION_MISSING)
        ).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
        expect(mutateMock).toHaveBeenCalledWith(card);
    });

    it("blocks a second click while opening", () => {
        pending.value = true;
        draw(
            prCard({
                pullRequestError: {
                    code: "GITHUB_PULL_REQUEST_REJECTED",
                    at: "2026-11-27T10:00:00.000Z",
                },
            })
        );

        const button = screen.getByRole("button", { name: "Abrindo…" });
        expect(button.hasAttribute("disabled")).toBe(true);
    });

    it("drops the opening failure once the card leaves the pull request stage", () => {
        const pullRequestError = {
            code: "GITHUB_APP_PERMISSION_MISSING",
            at: "2026-11-27T10:00:00.000Z",
        };

        const inTasks = draw(
            prCard({ lane: "tasks", stageKey: null, pullRequestError })
        );
        expect(inTasks.container.innerHTML).toBe("");
        inTasks.unmount();

        const inDone = draw(
            prCard({ lane: "done", stageKey: null, pullRequestError })
        );
        expect(inDone.container.innerHTML).toBe("");
    });

    it("drops the failure once the card left the pull request stage", () => {
        const { container } = draw(
            prCard({
                lane: "tasks",
                stageKey: null,
                pullRequestError: {
                    code: "GITHUB_APP_PERMISSION_MISSING",
                    at: "2026-11-27T10:00:00.000Z",
                },
            })
        );

        expect(container.innerHTML).toBe("");
    });

    it("hides the retry from a viewer", () => {
        draw(
            prCard({
                pullRequestError: {
                    code: "GITHUB_APP_PERMISSION_MISSING",
                    at: "2026-11-27T10:00:00.000Z",
                },
            }),
            "viewer"
        );

        expect(
            screen.queryByRole("button", { name: "Tentar de novo" })
        ).toBeNull();
        expect(
            screen.getByRole("button", { name: "Sincronizar agora" })
        ).toBeTruthy();
    });
});

describe("CardPullRequest state, sync and actions", () => {
    const SHA_LENGTH = 40;
    const SHA = "a".repeat(SHA_LENGTH);
    const open = (extra: Partial<CardPullRequestDTO> = {}) =>
        pullRequest({
            headSha: SHA,
            draft: false,
            checksSummary: "success",
            checks: [
                {
                    app: "ci",
                    name: "CI",
                    conclusion: "success",
                    headSha: SHA,
                    at: "2026-11-27T10:00:00.000Z",
                },
            ],
            ...extra,
        });
    const button = (name: string) => screen.queryByRole("button", { name });

    it.each([
        [{ mergeability: "clean" as const }, "Em dia com main"],
        [
            { mergeability: "behind" as const, behindBy: 2 },
            "Atrás de main por 2 commits",
        ],
        [
            { mergeability: "behind" as const, behindBy: 1 },
            "Atrás de main por 1 commit",
        ],
        [{ mergeability: "conflict" as const }, "Em conflito com main"],
        [
            { mergeability: "unknown" as const },
            "Calculando se dá para mergear…",
        ],
        [
            { mergeability: "blocked" as const },
            "Bloqueada pelas regras do repositório",
        ],
    ])("shows the update state %o as %s", (extra, text) => {
        draw(prCard({ pullRequest: open(extra) }));

        expect(screen.getByText(text)).toBeTruthy();
    });

    it("shows when the pull request was checked, and that it never was", () => {
        draw(
            prCard({
                pullRequest: open(),
                pullRequestSyncedAt: "2026-11-27T10:05:00.000Z",
            })
        );
        expect(
            screen.getByText("Conferido às em-2026-11-27T10:05:00.000Z")
        ).toBeTruthy();

        cleanup();
        draw(prCard({ pullRequest: open() }));
        expect(screen.getByText("Ainda não conferido no GitHub")).toBeTruthy();
    });

    it("lets a viewer sync but shows no action", () => {
        const card = prCard({ pullRequest: open({ draft: true }) });
        draw(card, "viewer");

        fireEvent.click(button("Sincronizar agora") as HTMLElement);

        expect(actions.syncPullRequestMutation.mutate).toHaveBeenCalledWith(
            card
        );
        expect(button("Fazer merge")).toBeNull();
        expect(button("Marcar como pronta para review")).toBeNull();
    });

    it("shows the sync label while syncing and blocks the button", () => {
        actions.syncPullRequestMutation.isPending = true;
        draw(prCard({ pullRequest: open() }));

        expect(button("Sincronizando…")?.hasAttribute("disabled")).toBe(true);
    });

    it("says there are no checks and lets the merge go when the stage does not require them", () => {
        draw(
            prCard({ pullRequest: open({ draft: false, checks: [] }) }),
            "operator",
            CONFIG_WITHOUT_REQUIRED_CHECKS
        );

        expect(screen.getByText("Sem checks")).toBeTruthy();
        expect(screen.queryByText("Nenhum check concluído ainda")).toBeNull();
        expect((button("Fazer merge") as HTMLButtonElement).disabled).toBe(
            false
        );
    });

    it("shows the no-checks text to a viewer without any merge action", () => {
        draw(
            prCard({ pullRequest: open({ draft: false, checks: [] }) }),
            "viewer",
            CONFIG_WITHOUT_REQUIRED_CHECKS
        );

        expect(screen.getByText("Sem checks")).toBeTruthy();
        expect(button("Fazer merge")).toBeNull();
        expect(button("Marcar como pronta para review")).toBeNull();
    });

    it("keeps the empty text and the merge disabled by default", () => {
        draw(prCard({ pullRequest: open({ draft: false, checks: [] }) }));

        expect(screen.getByText("Nenhum check concluído ainda")).toBeTruthy();
        expect((button("Fazer merge") as HTMLButtonElement).disabled).toBe(
            true
        );
    });

    it("marks a draft ready and disables the merge with the reason", () => {
        const card = prCard({ pullRequest: open({ draft: true }) });
        draw(card);

        expect((button("Fazer merge") as HTMLButtonElement).disabled).toBe(
            true
        );
        expect(
            screen.getByText(apiErrors.PULL_REQUEST_NOT_MERGEABLE)
        ).toBeTruthy();
        fireEvent.click(
            button("Marcar como pronta para review") as HTMLElement
        );
        expect(
            actions.markPullRequestReadyMutation.mutate
        ).toHaveBeenCalledWith(card);
    });

    it("offers the update only when behind and calls it", () => {
        const card = prCard({
            pullRequest: open({ mergeability: "behind", behindBy: 2 }),
        });
        draw(card);

        fireEvent.click(button("Atualizar com main") as HTMLElement);

        expect(
            actions.updatePullRequestBranchMutation.mutate
        ).toHaveBeenCalledWith(card);
        cleanup();
        draw(prCard({ pullRequest: open() }));
        expect(button("Atualizar com main")).toBeNull();
    });

    it("disables the merge while the checks do not pass", () => {
        draw(
            prCard({
                pullRequest: open({
                    checks: [
                        {
                            app: "ci",
                            name: "CI",
                            conclusion: "failure",
                            headSha: SHA,
                            at: "2026-11-27T10:00:00.000Z",
                        },
                    ],
                    checksSummary: "failure",
                }),
            })
        );

        expect((button("Fazer merge") as HTMLButtonElement).disabled).toBe(
            true
        );
        expect(
            screen.getByText(apiErrors.PULL_REQUEST_CHECKS_NOT_PASSING)
        ).toBeTruthy();
    });

    it("asks for confirmation with the method before merging, and only then merges", () => {
        const card = prCard({ pullRequest: open() });
        draw(card);

        fireEvent.click(button("Fazer merge") as HTMLElement);

        expect(screen.getByText("Fazer merge da PR #12?")).toBeTruthy();
        expect(
            screen.getByText(
                "O GitHub faz o squash de feat/login em main. O card vai para Concluído."
            )
        ).toBeTruthy();
        expect(actions.mergePullRequestMutation.mutate).not.toHaveBeenCalled();

        const confirm = screen
            .getAllByRole("button", { name: "Fazer merge" })
            .at(-1) as HTMLElement;
        fireEvent.click(confirm);

        expect(actions.mergePullRequestMutation.mutate).toHaveBeenCalledWith(
            card
        );
    });

    it("confirms the merge of a discarding card with Descartados as the destination", () => {
        draw(prCard({ pullRequest: open(), discard: discarding() }));

        fireEvent.click(button("Fazer merge") as HTMLElement);

        expect(
            screen.getByText(
                "O GitHub faz o squash de feat/login em main. O card vai para Descartados."
            )
        ).toBeTruthy();
        expect(
            screen.queryByText(
                "O GitHub faz o squash de feat/login em main. O card vai para Concluído."
            )
        ).toBeNull();
    });

    it("confirms the merge with Concluído when the discard is no longer pending", () => {
        draw(prCard({ pullRequest: open(), discard: discarding(false) }));

        fireEvent.click(button("Fazer merge") as HTMLElement);

        expect(
            screen.getByText(
                "O GitHub faz o squash de feat/login em main. O card vai para Concluído."
            )
        ).toBeTruthy();
    });

    const reviewsOf = (...list: [string, "approved" | "changes_requested"][]) =>
        list.map(([login, state]) => ({
            login,
            state,
            at: "2026-11-27T10:00:00.000Z",
        }));

    it.each([
        [["ana"], "@ana pediu mudanças nesta PR."],
        [["ana", "bia"], "@ana e @bia pediram mudanças nesta PR."],
        [
            ["ana", "bia", "caio"],
            "@ana, @bia e @caio pediram mudanças nesta PR.",
        ],
    ])("names who asked for changes before merging: %s", (logins, sentence) => {
        const card = prCard({
            pullRequest: open({
                reviews: reviewsOf(
                    ...logins.map(
                        (login) =>
                            [login, "changes_requested"] as [
                                string,
                                "changes_requested",
                            ]
                    ),
                    ["dani", "approved"]
                ),
            }),
        });
        draw(card);

        fireEvent.click(button("Fazer merge") as HTMLElement);

        expect(screen.getByText(sentence)).toBeTruthy();
        fireEvent.click(
            screen
                .getAllByRole("button", { name: "Fazer merge" })
                .at(-1) as HTMLElement
        );
        expect(actions.mergePullRequestMutation.mutate).toHaveBeenCalledWith(
            card
        );
    });

    it("says nothing about changes when nobody asked for them", () => {
        draw(
            prCard({
                pullRequest: open({
                    reviews: reviewsOf(["dani", "approved"]),
                }),
            })
        );

        fireEvent.click(button("Fazer merge") as HTMLElement);

        expect(
            screen.queryByText(
                boardsDictionary.cardDetail.pullRequest.mergeConfirm
                    .changesRequestedNote
            )
        ).toBeNull();
    });

    it("cancelling the confirmation merges nothing", () => {
        draw(prCard({ pullRequest: open() }));

        fireEvent.click(button("Fazer merge") as HTMLElement);
        fireEvent.click(button("Cancelar") as HTMLElement);

        expect(actions.mergePullRequestMutation.mutate).not.toHaveBeenCalled();
    });

    it("offers the conflict resolution only with a conflict and a declared command", () => {
        const card = prCard({
            pullRequest: open({ mergeability: "conflict" }),
        });
        draw(card);

        fireEvent.click(button("Resolver conflitos") as HTMLElement);
        expect(
            actions.resolvePullRequestConflictsMutation.mutate
        ).toHaveBeenCalledWith(card);

        cleanup();
        draw(card, "operator", CONFIG_WITHOUT_CONFLICT_COMMAND);
        expect(screen.getByText("Em conflito com main")).toBeTruthy();
        expect(button("Resolver conflitos")).toBeNull();
    });

    it("disables every action with a live run, keeping the sync available", () => {
        draw(
            prCard({
                activeRunId: "run-1",
                pullRequest: open({ draft: true }),
            })
        );

        expect((button("Fazer merge") as HTMLButtonElement).disabled).toBe(
            true
        );
        expect(
            (button("Marcar como pronta para review") as HTMLButtonElement)
                .disabled
        ).toBe(true);
        expect(screen.getAllByText(apiErrors.CARD_RUN_ACTIVE).length).toBe(2);
        expect(
            (button("Sincronizar agora") as HTMLButtonElement).disabled
        ).toBe(false);
    });

    it("offers only the revert on a merged delivery", () => {
        draw(
            prCard({
                lane: "done",
                stageKey: null,
                pullRequest: pullRequest({ state: "merged" }),
            })
        );

        expect(
            screen.getAllByRole("button").map((action) => action.textContent)
        ).toEqual([boardsDictionary.cardDetail.pullRequest.revert.action]);
    });
});

const reportWithInfra = (
    infraPendingDone: Record<number, { byLogin: string; at: string }> = {}
) => ({
    id: "report-1",
    type: "report",
    stageKey: "test",
    infraPending: ["Criar a variável.", "Publicar a regra."],
    infraPendingDone,
});

describe("CardPullRequest infrastructure pending", () => {
    const open = () =>
        pullRequest({
            draft: false,
            checksSummary: "success",
            checks: [
                {
                    app: "ci",
                    name: "CI",
                    conclusion: "success",
                    headSha: "sha",
                    at: "2026-11-27T10:00:00.000Z",
                },
            ],
        });
    const button = (name: string) => screen.queryByRole("button", { name });

    it("lists the pending items with a mark button for an operator", () => {
        cardEvents.value = [
            reportWithInfra({
                0: { byLogin: "octo", at: "2026-12-10T16:00:00.000Z" },
            }),
        ];
        draw(prCard({ pullRequest: open() }));

        expect(screen.getByText("Pendências de infraestrutura")).toBeTruthy();
        const texts = screen
            .getAllByRole("listitem")
            .map((item) => item.textContent ?? "");
        const openAt = texts.findIndex((text) =>
            text.includes("Publicar a regra.")
        );
        const doneAt = texts.findIndex((text) =>
            text.includes("Criar a variável.")
        );
        expect(openAt).toBeLessThan(doneAt);
        expect(
            screen.getByText("Feita por octo em em-2026-12-10T16:00:00.000Z")
        ).toBeTruthy();

        fireEvent.click(button("Marcar como feita") as HTMLElement);

        expect(actions.markInfraPendingMutation.mutate).toHaveBeenCalledWith({
            slug: "login",
            eventId: "report-1",
            index: 1,
            done: true,
        });
        fireEvent.click(button("Reabrir") as HTMLElement);
        expect(
            actions.markInfraPendingMutation.mutate
        ).toHaveBeenLastCalledWith({
            slug: "login",
            eventId: "report-1",
            index: 0,
            done: false,
        });
    });

    it("ties each mark button to the text of its own item", () => {
        cardEvents.value = [reportWithInfra()];
        draw(prCard({ pullRequest: open() }));

        const buttons = screen.getAllByRole("button", {
            name: "Marcar como feita",
        });
        const described = buttons.map((item) => {
            const id = item.getAttribute("aria-describedby") ?? "";
            return document.getElementById(id)?.textContent;
        });

        expect(described).toEqual(["Criar a variável.", "Publicar a regra."]);
    });

    it("shows the list without buttons to a viewer", () => {
        cardEvents.value = [reportWithInfra()];
        draw(prCard({ pullRequest: open() }), "viewer");

        expect(screen.getByText("Criar a variável.")).toBeTruthy();
        expect(button("Marcar como feita")).toBeNull();
    });

    it("lists only the open items in the merge confirmation and still merges", () => {
        cardEvents.value = [
            reportWithInfra({
                0: { byLogin: "octo", at: "2026-12-10T16:00:00.000Z" },
            }),
        ];
        const card = prCard({ pullRequest: open() });
        draw(card);

        fireEvent.click(button("Fazer merge") as HTMLElement);

        const dialog = screen.getByRole("alertdialog");
        expect(dialog.textContent).toContain("Pendências abertas (1)");
        expect(dialog.textContent).toContain("Publicar a regra.");
        expect(dialog.textContent).not.toContain("Criar a variável.");
        expect(dialog.textContent).toContain("O merge segue liberado.");

        fireEvent.click(
            screen
                .getAllByRole("button", { name: "Fazer merge" })
                .at(-1) as HTMLElement
        );
        expect(actions.mergePullRequestMutation.mutate).toHaveBeenCalledWith(
            card
        );
    });

    it("leaves the confirmation as it was when nothing is open", () => {
        cardEvents.value = [
            reportWithInfra({
                0: { byLogin: "octo", at: "2026-12-10T16:00:00.000Z" },
                1: { byLogin: "octo", at: "2026-12-10T16:00:00.000Z" },
            }),
        ];
        draw(prCard({ pullRequest: open() }));

        fireEvent.click(button("Fazer merge") as HTMLElement);

        expect(screen.getByRole("alertdialog").textContent).not.toContain(
            "Pendências abertas"
        );
    });
});

describe("CardPullRequest sensitive changes before the merge", () => {
    const copy = boardsDictionary.cardDetail.sensitiveChanges;
    const workflow = {
        path: ".github/workflows/ci.yml",
        previousPath: null,
        status: "modified",
        url: "https://github.com/o/r/pull/12/files#diff-1",
        sensitive: true,
    };
    const ready = (files: unknown[], truncated = false) => ({
        data: { status: "ready", base: "main", truncated, files },
    });

    it.each([
        ["with files", ready([workflow]), [workflow.path, copy.mergeNote]],
        ["with a cut list", ready([], true), [copy.incomplete]],
        ["while reading", {}, [copy.mergeLoading]],
        [
            "while reading again over the previous answer",
            { ...ready([workflow]), isPlaceholderData: true },
            [copy.mergeLoading],
        ],
        ["after an error", { error: new Error("x") }, [copy.mergeError]],
    ])("informs %s and still merges", (_name, state, texts) => {
        changes.value = state;
        const card = prCard({
            pullRequest: pullRequest({
                draft: false,
                checksSummary: "success",
                checks: [
                    {
                        app: "ci",
                        name: "CI",
                        conclusion: "success",
                        headSha: "sha",
                        at: "2026-11-27T10:00:00.000Z",
                    },
                ],
            }),
        });
        draw(card);

        fireEvent.click(screen.getByRole("button", { name: "Fazer merge" }));

        const dialog = screen.getByRole("alertdialog");
        expect(dialog.className).toMatch(DIALOG_CAP);
        for (const text of texts) {
            expect(dialog.textContent).toContain(text);
        }
        fireEvent.click(
            screen
                .getAllByRole("button", { name: "Fazer merge" })
                .at(-1) as HTMLElement
        );
        expect(actions.mergePullRequestMutation.mutate).toHaveBeenCalledWith(
            card
        );
    });
});

describe("BoardCardItem pull request line", () => {
    const drawItem = (card: CardDTO) =>
        render(
            <BoardCardItem
                boardsDictionary={boardsDictionary}
                card={card}
                config={PR_CONFIG}
                draggable={false}
                href="/boards/b/cards/login"
                isDragging={false}
                menu={null}
                onDragEnd={vi.fn()}
                onDragStart={vi.fn()}
                position={null}
                requireChecks
            />
        );

    it("shows the open pull request with the checks summary for screen readers", () => {
        const { container } = drawItem(
            prCard({
                lane: "stage",
                pullRequest: pullRequest({ checksSummary: "failure" }),
            })
        );

        expect(screen.getByText("PR #12")).toBeTruthy();
        expect(screen.getByText("checks falhando").className).toContain(
            "sr-only"
        );
        expect(container.querySelector(".bg-destructive")).not.toBeNull();
    });

    it("shows a pull request closed without merge on a card back in Tasks", () => {
        drawItem(
            prCard({
                lane: "tasks",
                stageKey: null,
                pullRequest: pullRequest({ state: "closed" }),
            })
        );

        expect(screen.getByText("PR #12 fechada sem merge")).toBeTruthy();
    });

    it("hides the line once the pull request is merged", () => {
        drawItem(
            prCard({
                lane: "done",
                stageKey: null,
                pullRequest: pullRequest({ state: "merged" }),
            })
        );

        expect(screen.queryByText(PULL_REQUEST_LINE)).toBeNull();
    });
});

describe("cardRunReason on the pull request stage", () => {
    it("leaves the open pull request to the turn badge, without a loose line", () => {
        const card = prCard({
            pullRequest: pullRequest(),
            lastRun: {
                id: "r1",
                stageKey: "pr",
                status: "finished",
                outcome: "success",
                endReason: "agent",
                stoppedByLogin: null,
                finishedAt: "2026-11-27T10:00:00.000Z",
            },
        });

        expect(cardRunReason(card, PR_CONFIG, boardsDictionary)).toBeNull();
    });
});

describe("deploy previews", () => {
    const drawDetail = (pr: CardPullRequestDTO) =>
        render(
            <CardPullRequest
                board={board()}
                boardsDictionary={boardsDictionary}
                card={prCard({ lane: "stage", pullRequest: pr })}
            />
        );
    const drawItem = (
        pr: CardPullRequestDTO,
        lane: CardDTO["lane"] = "stage"
    ) =>
        render(
            <BoardCardItem
                boardsDictionary={boardsDictionary}
                card={prCard({
                    lane,
                    stageKey: lane === "stage" ? "pr" : null,
                    pullRequest: pr,
                })}
                config={PR_CONFIG}
                draggable={false}
                href="/boards/b/cards/login"
                isDragging={false}
                menu={null}
                onDragEnd={vi.fn()}
                onDragStart={vi.fn()}
                position={null}
                requireChecks
            />
        );

    it("shows no preview section without previews or on a closed pull request", () => {
        drawDetail(pullRequest());
        expect(screen.queryByText("Preview")).toBeNull();
        cleanup();
        drawDetail(pullRequest({ state: "closed", previews: [preview()] }));
        expect(screen.queryByText("Preview")).toBeNull();
    });

    it("links a ready preview in a new tab and shows its state", () => {
        drawDetail(pullRequest({ previews: [preview()] }));

        const link = screen.getByRole("link", { name: "Preview – app" });
        expect(link.getAttribute("href")).toBe(
            "https://app-preview.example.com/"
        );
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toBe("noopener noreferrer");
        expect(screen.getByText("Pronto")).toBeTruthy();
    });

    it("shows the environment as text when there is no link", () => {
        drawDetail(
            pullRequest({
                previews: [preview({ url: null, state: "failure" })],
            })
        );

        expect(
            screen.queryByRole("link", { name: "Preview – app" })
        ).toBeNull();
        expect(screen.getByText("Preview – app")).toBeTruthy();
        expect(screen.getByText("Falhou")).toBeTruthy();
    });

    it("shows one preview on the card as Preview, with the state for screen readers", () => {
        drawItem(pullRequest({ previews: [preview()] }));

        const link = screen.getByRole("link", { name: PREVIEW_LINK });
        expect(link.getAttribute("draggable")).toBe("false");
        expect(screen.getByText("preview pronto").className).toContain(
            "sr-only"
        );
    });

    it("shows two names and a count for three previews", () => {
        drawItem(
            pullRequest({
                previews: [
                    preview({ environment: "web" }),
                    preview({ environment: "api" }),
                    preview({ environment: "docs" }),
                ],
            })
        );

        expect(screen.getByText("web")).toBeTruthy();
        expect(screen.getByText("api")).toBeTruthy();
        expect(screen.queryByText("docs")).toBeNull();
        expect(screen.getByText("+1")).toBeTruthy();
    });

    it("hides the preview on a card back in Tasks", () => {
        drawItem(
            pullRequest({ state: "closed", previews: [preview()] }),
            "tasks"
        );

        expect(screen.queryByRole("link", { name: PREVIEW_LINK })).toBeNull();
    });
});
