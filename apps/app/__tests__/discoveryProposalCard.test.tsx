import { globalTranslations } from "@repo/internationalization/translations/global";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProposalCard } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ProposalCard";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const PROPOSAL: DiscoveryProposalDTO = {
    id: "p1",
    slug: "runner-resume",
    title: "Retomar a etapa quando o runner cai",
    summary: "<b>Resumo</b> com marcação",
    value: "high",
    effort: "medium",
    dependsOn: ["local-runner"],
    evidence: [
        {
            kind: "code",
            text: "Trecho do código.",
            ref: "apps/runner/src/run-job.ts:212",
            sources: [],
        },
        {
            kind: "web",
            text: "Outras ferramentas fazem isso.",
            ref: null,
            sources: ["https://example.com/a", "https://example.com/b"],
        },
    ],
    status: "pending",
    discardReason: null,
    decidedByLogin: null,
    decidedAt: null,
    cardSlug: null,
    proposedAt: "2026-11-30T12:00:00.000Z",
};

function renderCard(
    overrides: Partial<Parameters<typeof ProposalCard>[0]> = {}
) {
    const onAccept = vi.fn();
    const onDiscard = vi.fn();
    render(
        <ProposalCard
            acceptingId={null}
            boardsDictionary={boardsDictionary}
            canAccept
            canDiscard
            onAccept={onAccept}
            onDiscard={onDiscard}
            proposal={PROPOSAL}
            {...overrides}
        />
    );
    return { onAccept, onDiscard };
}

afterEach(cleanup);

describe("ProposalCard", () => {
    it("shows value, effort and dependencies", () => {
        renderCard();

        expect(screen.getByText("Valor alto · esforço médio")).toBeTruthy();
        expect(screen.getByText("Depende de: local-runner")).toBeTruthy();
    });

    it("renders the agent's text as plain text, never as markup", () => {
        const { container } = render(
            <ProposalCard
                acceptingId={null}
                boardsDictionary={boardsDictionary}
                canAccept
                canDiscard
                onAccept={vi.fn()}
                onDiscard={vi.fn()}
                proposal={PROPOSAL}
            />
        );

        expect(
            screen.getAllByText("<b>Resumo</b> com marcação").length
        ).toBeGreaterThan(0);
        expect(container.querySelector("b")).toBeNull();
    });

    it("opens web sources in a new tab without the opener", () => {
        renderCard();

        const links = screen.getAllByRole("link", { hidden: true });
        expect(links).toHaveLength(2);
        for (const link of links) {
            expect(link.getAttribute("target")).toBe("_blank");
            expect(link.getAttribute("rel")).toBe(
                "noopener noreferrer nofollow"
            );
        }
    });

    it("calls accept with and without refinement, and discard", () => {
        const { onAccept, onDiscard } = renderCard();

        fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
        fireEvent.click(
            screen.getByRole("button", {
                name: "Aceitar e refinar com perguntas",
            })
        );
        fireEvent.click(screen.getByRole("button", { name: "Descartar" }));

        expect(onAccept).toHaveBeenNthCalledWith(1, PROPOSAL, false);
        expect(onAccept).toHaveBeenNthCalledWith(2, PROPOSAL, true);
        expect(onDiscard).toHaveBeenCalledWith(PROPOSAL);
    });

    it("hides the decisions from someone who may not decide", () => {
        renderCard({ canAccept: false, canDiscard: false });

        expect(screen.queryByRole("button")).toBeNull();
    });

    it("offers only the discard to someone who may prioritize but not trigger", () => {
        renderCard({ canAccept: false });

        expect(screen.getByRole("button", { name: "Descartar" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Aceitar" })).toBeNull();
    });

    it("disables the decisions while a proposal is being accepted", () => {
        renderCard({ acceptingId: "p-other" });

        for (const button of screen.getAllByRole("button")) {
            expect((button as HTMLButtonElement).disabled).toBe(true);
        }
    });
});
