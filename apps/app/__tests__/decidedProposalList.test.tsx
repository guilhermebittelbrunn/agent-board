import { globalTranslations } from "@repo/internationalization/translations/global";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DecidedProposalList } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DecidedProposalList";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.discoveries.detail;

const proposal = (
    overrides: Partial<DiscoveryProposalDTO>
): DiscoveryProposalDTO => ({
    id: "p",
    slug: "p",
    title: "Proposta",
    summary: "",
    value: "high",
    effort: "small",
    dependsOn: [],
    evidence: [],
    status: "accepted",
    discardReason: null,
    decidedByLogin: null,
    decidedAt: null,
    cardSlug: null,
    proposedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
});

const accepted = proposal({
    id: "a",
    title: "Busca",
    cardSlug: "search",
});
const started = proposal({ id: "s", title: "Atalhos", cardSlug: "shortcuts" });
const discarded = proposal({
    id: "d",
    title: "Tema",
    status: "discarded",
    discardReason: "fora de escopo",
});

const draw = (proposals: DiscoveryProposalDTO[], startedSlugs?: Set<string>) =>
    render(
        <DecidedProposalList
            boardsDictionary={boardsDictionary}
            cardUrl={(slug) => `/cards/${slug}`}
            proposals={proposals}
            startedSlugs={startedSlugs}
        />
    );

describe("DecidedProposalList", () => {
    afterEach(cleanup);

    it("links the title of an accepted proposal to its card", () => {
        draw([accepted]);
        const link = screen.getAllByRole("link", { name: "Busca" })[0];
        expect(link.getAttribute("href")).toBe("/cards/search");
    });

    it("keeps a discarded proposal as plain text with its reason", () => {
        draw([discarded]);
        expect(screen.queryByRole("link", { name: "Tema" })).toBeNull();
        expect(screen.getByText("fora de escopo")).not.toBeNull();
    });

    it("hides accepted proposals whose card already left drafts when the switch is on", () => {
        draw([accepted, started, discarded], new Set(["shortcuts"]));
        expect(screen.getByText("Atalhos")).not.toBeNull();

        fireEvent.click(screen.getByRole("switch", { name: copy.hideStarted }));

        expect(screen.queryByText("Atalhos")).toBeNull();
        expect(screen.getByText("Busca")).not.toBeNull();
        expect(screen.getByText("Tema")).not.toBeNull();
    });

    it("shows only the empty message, with no list, when everything is hidden", () => {
        draw([started], new Set(["shortcuts"]));
        fireEvent.click(screen.getByRole("switch", { name: copy.hideStarted }));

        expect(screen.getByText(copy.hideStartedEmpty)).not.toBeNull();
        expect(screen.queryByRole("list")).toBeNull();
    });

    it("offers no switch when the started cards are unknown", () => {
        draw([accepted]);
        expect(screen.queryByRole("switch")).toBeNull();
    });
});
