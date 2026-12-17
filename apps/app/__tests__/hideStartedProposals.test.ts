import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    hideStartedProposals,
    startedSlugsOf,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/hideStartedProposals";

const proposal = (
    id: string,
    status: DiscoveryProposalDTO["status"],
    cardSlug: string | null
) => ({ id, status, cardSlug }) as DiscoveryProposalDTO;

describe("hideStartedProposals", () => {
    const started = startedSlugsOf([
        { slug: "in-tasks", lane: "tasks" },
        { slug: "still-draft", lane: "drafts" },
    ]);

    it("collects only cards that left Drafts", () => {
        expect([...started]).toEqual(["in-tasks"]);
    });

    it("hides only accepted proposals whose card already started", () => {
        const proposals = [
            proposal("a", "accepted", "in-tasks"),
            proposal("b", "accepted", "still-draft"),
            proposal("c", "accepted", "gone"),
            proposal("d", "discarded", null),
        ];
        expect(
            hideStartedProposals(proposals, started).map((item) => item.id)
        ).toEqual(["b", "c", "d"]);
    });
});
