import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DraftCardControls } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DraftCardControls";
import { runCard } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const SUCCESSFUL_ROUND = {
    id: "run-1",
    stageKey: "spec",
    status: "finished" as const,
    outcome: "success" as const,
    endReason: null,
    stoppedByLogin: null,
    finishedAt: "2026-11-27T09:00:00.000Z",
};

const REQUEST: NonNullable<CardDTO["request"]> = {
    text: "Quero aviso no Slack",
    attachments: [],
    requestedBy: { userId: "u1", login: "octo" },
    requestedAt: "2026-11-27T08:00:00.000Z",
    proposal: null,
    followup: null,
};

const draft = (overrides: Partial<CardDTO> = {}): CardDTO =>
    runCard("slack-alerts", {
        lane: "drafts",
        stageKey: "spec",
        origin: "board",
        ready: false,
        request: REQUEST,
        ...overrides,
    });

const attachment = (id: string) => ({
    id,
    name: `${id}.png`,
    contentType: "image/png" as const,
    size: 1024,
});

const draw = (card: CardDTO, canApprove = true) => {
    const onApprove = vi.fn();
    render(
        <DraftCardControls
            boardsDictionary={boardsDictionary}
            canApprove={canApprove}
            card={card}
            href="/pt-br/boards/b/cards/slack-alerts"
            isApproving={false}
            onApprove={onApprove}
        />
    );
    return { onApprove };
};

afterEach(cleanup);

const actorOf = () =>
    document
        .querySelector("[data-turn-actor]")
        ?.getAttribute("data-turn-actor");

describe("DraftCardControls", () => {
    it("tells who has the turn by icon", () => {
        draw(draft({ state: "running", activeRunId: "run-2" }));
        expect(actorOf()).toBe("agent");

        cleanup();
        draw(
            draft({
                state: "waiting_input",
                pendingAsk: { eventId: "e1", stageKey: "spec", count: 1 },
            })
        );
        expect(actorOf()).toBe("person");

        cleanup();
        draw(draft({ lastRun: SUCCESSFUL_ROUND }));
        expect(actorOf()).toBe("person");

        cleanup();
        draw(
            draft({
                state: "failed",
                lastRun: { ...SUCCESSFUL_ROUND, outcome: "failed" },
            })
        );
        expect(actorOf()).toBe("person");

        cleanup();
        draw(draft());
        expect(actorOf()).toBeUndefined();
    });

    it("shows Escrevendo while the round runs, with no action", () => {
        draw(draft({ state: "running", activeRunId: "run-2" }));

        expect(screen.getByText("Escrevendo")).toBeTruthy();
        expect(screen.getByText("Escrita a partir de texto")).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("links to the card to answer when a question is open", () => {
        draw(
            draft({
                state: "waiting_input",
                pendingAsk: { eventId: "e1", stageKey: "spec", count: 2 },
            })
        );

        expect(screen.getByText("Aguardando você")).toBeTruthy();
        const answer = screen.getByRole("link", { name: "Responder" });
        expect(answer.getAttribute("href")).toBe(
            "/pt-br/boards/b/cards/slack-alerts"
        );
        expect(
            screen.queryByRole("button", { name: "Aprovar tarefa" })
        ).toBeNull();
    });

    it("offers approve and read once the spec is ready", () => {
        const card = draft({ lastRun: SUCCESSFUL_ROUND });
        const { onApprove } = draw(card);

        expect(screen.getByText("Tarefa pronta")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Aprovar tarefa" }));
        expect(onApprove).toHaveBeenCalledWith(card);
        expect(screen.getByRole("link", { name: "Ler tarefa" })).toBeTruthy();
    });

    it("hides approve from someone who cannot prioritize, keeping read", () => {
        draw(draft({ lastRun: SUCCESSFUL_ROUND }), false);

        expect(
            screen.queryByRole("button", { name: "Aprovar tarefa" })
        ).toBeNull();
        expect(screen.getByRole("link", { name: "Ler tarefa" })).toBeTruthy();
    });

    it("marks a failed round and offers nothing to approve", () => {
        draw(
            draft({
                state: "failed",
                lastRun: { ...SUCCESSFUL_ROUND, outcome: "failed" },
            })
        );

        expect(screen.getByText("Falhou")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("counts the attachments in the origin line", () => {
        draw(
            draft({
                request: {
                    ...REQUEST,
                    attachments: [attachment("a")],
                },
            })
        );
        expect(
            screen.getByText("Escrita a partir de texto e 1 anexo")
        ).toBeTruthy();

        cleanup();
        draw(
            draft({
                request: {
                    ...REQUEST,
                    attachments: [attachment("a"), attachment("b")],
                },
            })
        );
        expect(
            screen.getByText("Escrita a partir de texto e 2 anexos")
        ).toBeTruthy();
    });
});

describe("DraftCardControls with a split", () => {
    afterEach(cleanup);

    it("offers to see the parts instead of approving", () => {
        draw(
            draft({
                lastRun: SUCCESSFUL_ROUND,
                split: {
                    runId: "run-1",
                    parts: [],
                    decidedAt: null,
                    decidedBy: null,
                },
            })
        );

        expect(screen.getByRole("link", { name: "Ver partes" })).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: "Aprovar tarefa" })
        ).toBeNull();
    });

    it("says where a part comes in the order", () => {
        draw(
            draft({
                request: {
                    ...REQUEST,
                    split: {
                        cardSlug: "big",
                        cardTitle: "Big",
                        part: 2,
                        total: 2,
                        dependsOn: [{ slug: "a", title: "Convite" }],
                        missing: [],
                    },
                },
            })
        );

        expect(
            screen.getByText("Parte 2 de 2 · depende de Convite")
        ).toBeTruthy();
    });
});
