import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecMarkdown",
    () => ({
        SpecMarkdown: ({ markdown }: { markdown: string }) => <p>{markdown}</p>,
    })
);

import type { SuggestionActions } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SuggestionList";

const { expiredImageAt } = await import("./cardEventFixtures");
const { CardEventItem } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const AT = "2026-11-26T10:00:00.000Z";
const EDIT_MENU = /ações do comentário/i;
const DONE_BY = /Feita por octo em/;
const DRAFTED_BY = /Rascunho criado por octo em/;
const DISMISSED_BY = /Dispensada por maria em/;
const DECIDE_BUTTON = /Criar rascunho|Dispensar/;

const commentEvent = (
    runId: string | null,
    isOwn: boolean
): CardEventViewDTO => ({
    id: "e1",
    boardId: "b",
    cardId: "c",
    stageKey: "analyze",
    lane: "stage",
    author: { kind: "person", userId: "u1", login: "octo" },
    runId,
    isOwn,
    createdAt: AT,
    updatedAt: AT,
    type: "comment",
    markdown: "dividir em duas fatias",
    editedAt: null,
    attachments: [],
    delivery: null,
});

const draw = (
    event: CardEventViewDTO,
    suggestions: Partial<SuggestionActions> = {}
) =>
    render(
        <ul>
            <CardEventItem
                actions={{
                    onEditComment: vi.fn(),
                    onDeleteComment: vi.fn(),
                    canEditComments: true,
                    suggestions: {
                        canDecide: false,
                        pendingKey: null,
                        onDraft: vi.fn(),
                        onDismiss: vi.fn(),
                        ...suggestions,
                    },
                }}
                boardsDictionary={boardsDictionary}
                event={event}
                links={{ owner: "o", name: "n", ref: "main" } as never}
                pendingEventId={null}
            />
        </ul>
    );

const reportEvent = (
    infraPending: string[],
    infraPendingDone: Record<number, { byLogin: string; at: string }> = {}
): CardEventViewDTO => ({
    id: "r1",
    boardId: "b",
    cardId: "c",
    stageKey: "analyze",
    lane: "stage",
    author: { kind: "agent", name: "planejador-tarefa" },
    runId: "run-1",
    isOwn: false,
    createdAt: AT,
    updatedAt: AT,
    type: "report",
    verification: null,
    markdown: "### Analyze",
    outcome: "success",
    unpushedWork: null,
    decisions: [],
    infraPending,
    infraPendingDone,
    decisionReviews: {},
    suggestions: [],
    suggestionStates: {},
});

afterEach(cleanup);

describe("CardEventItem infrastructure pending", () => {
    it("lists the items of a report as plain text with who marked them", () => {
        draw(
            reportEvent(["Criar a **variável**.", "Publicar a regra."], {
                1: { byLogin: "octo", at: AT },
            })
        );

        expect(screen.getByText("Pendências de infraestrutura")).toBeTruthy();
        expect(screen.getByText("Criar a **variável**.")).toBeTruthy();
        expect(screen.getByText(DONE_BY)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: "Marcar como feita" })
        ).toBeNull();
    });

    it("shows no section for a report without items", () => {
        draw(reportEvent([]));

        expect(screen.queryByText("Pendências de infraestrutura")).toBeNull();
    });
});

const withSuggestions = (
    suggestionStates: Record<
        number,
        {
            status: "drafted" | "dismissed";
            byLogin: string;
            at: string;
            draftSlug: string | null;
        }
    > = {}
): CardEventViewDTO =>
    ({
        ...reportEvent([]),
        suggestions: [
            { title: "Corrigir o *toast*", body: "Chamado duas vezes." },
            { title: "Cobrir o guard", body: "Sem teste." },
        ],
        suggestionStates,
    }) as CardEventViewDTO;

describe("CardEventItem suggestions", () => {
    it("shows no section for a report without suggestions", () => {
        draw(reportEvent([]));

        expect(screen.queryByText("Tarefas sugeridas")).toBeNull();
    });

    it("lists title and body as plain text and offers both buttons to who can decide", () => {
        const onDraft = vi.fn();
        const onDismiss = vi.fn();
        draw(withSuggestions(), { canDecide: true, onDraft, onDismiss });

        expect(screen.getByText("Tarefas sugeridas")).toBeTruthy();
        expect(screen.getByText("Corrigir o *toast*")).toBeTruthy();
        expect(screen.getByText("Chamado duas vezes.")).toBeTruthy();
        fireEvent.click(
            screen.getAllByRole("button", {
                name: "Criar rascunho",
            })[1] as HTMLElement
        );
        fireEvent.click(
            screen.getAllByRole("button", {
                name: "Dispensar",
            })[0] as HTMLElement
        );

        expect(onDraft).toHaveBeenCalledWith("r1", 1);
        expect(onDismiss).toHaveBeenCalledWith("r1", 0);
    });

    it("shows no button to who cannot decide", () => {
        draw(withSuggestions());

        expect(screen.getByText("Cobrir o guard")).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: "Criar rascunho" })
        ).toBeNull();
        expect(screen.queryByRole("button", { name: "Dispensar" })).toBeNull();
    });

    it("shows who decided, links the draft and drops the buttons of a decided one", () => {
        draw(
            withSuggestions({
                0: {
                    status: "drafted",
                    byLogin: "octo",
                    at: AT,
                    draftSlug: "corrigir-o-toast",
                },
                1: {
                    status: "dismissed",
                    byLogin: "maria",
                    at: AT,
                    draftSlug: null,
                },
            }),
            { canDecide: true }
        );

        expect(screen.getByText(DRAFTED_BY)).toBeTruthy();
        expect(screen.getByText(DISMISSED_BY)).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "Abrir rascunho" })
                .getAttribute("href")
        ).toContain("/boards/b/cards/corrigir-o-toast");
        expect(
            screen.queryByRole("button", { name: "Criar rascunho" })
        ).toBeNull();
    });

    it("disables the buttons while one suggestion is being sent", () => {
        draw(withSuggestions(), { canDecide: true, pendingKey: "r1-0" });

        for (const button of screen.getAllByRole("button", {
            name: DECIDE_BUTTON,
        })) {
            expect((button as HTMLButtonElement).disabled).toBe(true);
        }
    });
});

describe("CardEventItem", () => {
    it("titles a comment tied to a run as a request of that run", () => {
        draw(commentEvent("run-1", false));

        expect(screen.getByText("octo pediu nesta execução")).toBeTruthy();
        expect(screen.queryByText("octo comentou")).toBeNull();
    });

    it("keeps the plain comment title when no run is tied to it", () => {
        draw(commentEvent(null, true));

        expect(screen.getByText("octo comentou")).toBeTruthy();
        expect(screen.queryByLabelText(EDIT_MENU)).not.toBeNull();
    });

    it("shows no edit menu on a request even for its author", () => {
        draw(commentEvent("run-1", false));

        expect(screen.queryByLabelText(EDIT_MENU)).toBeNull();
    });
});

describe("CardEventItem with a picture", () => {
    it("shows an expired picture as a chip with no link", () => {
        const { container } = draw(expiredImageAt("i1", 0, "Lista"));

        expect(container.querySelector("a")).toBeNull();
        expect(
            screen.getByText(
                boardsDictionary.cardDetail.artifacts.images.expired
            )
        ).toBeTruthy();
    });
});

describe("CardEventItem with the runner's verification", () => {
    const copy = boardsDictionary.cardDetail.verification;
    const report = (verification: unknown) =>
        ({ ...reportEvent([]), verification }) as CardEventViewDTO;
    const measured = {
        measured: true,
        command: "pnpm test",
        status: "passed",
        exitCode: 0,
        durationMs: 65_000,
        failures: 0,
        output: "",
    };

    it("shows no block for a stage without one", () => {
        draw(report(null));

        expect(screen.queryByText(copy.title)).toBeNull();
    });

    it("shows a pass with the command, and that it failed once before", () => {
        draw(report({ ...measured, failures: 1 }));

        expect(screen.getByText(copy.passed)).toBeTruthy();
        expect(screen.getByText("pnpm test")).toBeTruthy();
        expect(screen.getByText(copy.passedAfterFailure)).toBeTruthy();
        expect(screen.queryByRole("button", { name: copy.output })).toBeNull();
    });

    it.each(["failed", "timed_out"] as const)(
        "keeps the output of %s closed, then shows it as plain text",
        (status) => {
            const { container } = draw(
                report({
                    ...measured,
                    status,
                    exitCode: status === "failed" ? 1 : null,
                    failures: 2,
                    output: "<script>x</script> **bold**",
                })
            );

            expect(screen.getByText(copy[status])).toBeTruthy();
            expect(screen.getByText("Falha 2 de 2")).toBeTruthy();
            fireEvent.click(screen.getByRole("button", { name: copy.output }));
            expect(container.querySelector("pre")?.textContent).toBe(
                "<script>x</script> **bold**"
            );
            expect(container.querySelector("script")).toBeNull();
        }
    );

    it("says why nothing was measured", () => {
        draw(
            report({
                measured: false,
                command: "pnpm test",
                reason: "runner_outdated",
            })
        );

        expect(screen.getByText(copy.notMeasured)).toBeTruthy();
        expect(screen.getByText(copy.reasons.runner_outdated)).toBeTruthy();
    });
});

describe("CardEventItem unpushed work", () => {
    const TITLE = "Parte do trabalho não subiu para a branch";
    const withWork = (unpushedWork: unknown) =>
        ({ ...reportEvent([]), unpushedWork }) as CardEventViewDTO;

    it("shows the commit count, the names as literal text and how many were left out", () => {
        draw(
            withWork({
                state: "pending",
                commits: 2,
                fileCount: 3,
                files: ["a/**b**.ts", "<img src=x>.ts"],
            })
        );

        expect(screen.getByText(TITLE)).toBeTruthy();
        expect(
            screen.getByText(
                "2 commits não estavam no remoto quando a etapa fechou."
            )
        ).toBeTruthy();
        expect(screen.getByText("a/**b**.ts")).toBeTruthy();
        expect(screen.getByText("<img src=x>.ts")).toBeTruthy();
        expect(screen.getByText("e mais 1 arquivo")).toBeTruthy();
    });

    it("says the check could not answer, with no list", () => {
        draw(withWork({ state: "unchecked" }));

        expect(
            screen.getByText("Envio do trabalho não conferido")
        ).toBeTruthy();
        expect(screen.queryByText(TITLE)).toBeNull();
        expect(screen.queryByText("Arquivos sem commit:")).toBeNull();
    });

    it("shows nothing on a report without unpushed work", () => {
        draw(withWork(null));

        expect(screen.queryByText(TITLE)).toBeNull();
    });
});

describe("CardEventItem comment pictures", () => {
    const withPictures = (expiredAt: string | null): CardEventViewDTO => ({
        ...commentEvent(null, true),
        type: "comment",
        markdown: "",
        editedAt: null,
        delivery: null,
        attachments: [
            {
                id: "f1",
                name: "tela.png",
                contentType: "image/png",
                size: 10,
                previewUrl: expiredAt ? null : "https://signed/tela.png",
                expiredAt,
            },
        ],
    });

    it("opens the thumbnail in the preview", () => {
        draw(withPictures(null));

        fireEvent.click(
            screen.getByRole("button", { name: "Ampliar tela.png" })
        );

        expect(screen.getByRole("dialog").textContent).toContain(
            "Anexada por octo"
        );
    });

    it("says an expired picture is gone and keeps its button off", () => {
        draw(withPictures(AT));

        expect(
            screen.getByText(boardsDictionary.imageAttachments.expired)
        ).toBeDefined();
        expect(
            screen
                .getByRole("button", { name: "Ampliar tela.png" })
                .hasAttribute("disabled")
        ).toBe(true);
    });
});
