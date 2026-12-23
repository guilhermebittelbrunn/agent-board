/** biome-ignore-all lint/style/noMagicNumbers: ages, limits and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { SPEC_STAGE_KEY } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { groupStalledCards } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/stalledCardGroups";
import {
    activeRun,
    lastRun,
    NOW,
    OPEN_PULL_REQUEST,
    stalledCard,
} from "./stalledCardFixtures";

const PENDING_ASK = {
    eventId: "e1",
    stageKey: "develop",
    count: 1,
    questions: [],
    createdAt: "2026-12-01T00:00:00.000Z",
};

const draft = {
    lane: "drafts" as const,
    stageKey: SPEC_STAGE_KEY,
};

const grouped = (...cards: ReturnType<typeof stalledCard>[]) =>
    groupStalledCards(cards, new Date(NOW), 3).map((group) => [
        group.key,
        group.items.map((item) => item.card.slug),
    ]);

describe("groupStalledCards", () => {
    it("puts each card in one group, the ones that need a person first", () => {
        expect(
            grouped(
                stalledCard("idle"),
                stalledCard("running", {
                    state: "running",
                    activeRunId: "r1",
                    activeRun: activeRun("running"),
                }),
                stalledCard("queued", {
                    state: "queued",
                    activeRunId: "r1",
                    activeRun: activeRun("queued"),
                }),
                stalledCard("open", { pullRequest: OPEN_PULL_REQUEST }),
                stalledCard("approval", { lastRun: lastRun("analyze") }),
                stalledCard("asking", { state: "waiting_input" }),
                stalledCard("failed", { state: "failed" })
            )
        ).toEqual([
            ["failed", ["failed"]],
            ["waiting_input", ["asking"]],
            ["approval", ["approval"]],
            ["pull_request", ["open"]],
            ["queued", ["queued"]],
            ["running", ["running"]],
            ["idle", ["idle"]],
        ]);
    });

    it("keeps a failed card with an open pull request under failed", () => {
        expect(
            grouped(
                stalledCard("broken", {
                    state: "failed",
                    pullRequest: OPEN_PULL_REQUEST,
                })
            )
        ).toEqual([["failed", ["broken"]]]);
    });

    it("waits for the person while a question is unanswered", () => {
        expect(
            grouped(stalledCard("asked", { pendingAsk: PENDING_ASK }))
        ).toEqual([["waiting_input", ["asked"]]]);
    });

    it("prefers the open pull request over a pending approval", () => {
        expect(
            grouped(
                stalledCard("both", {
                    lastRun: lastRun("analyze"),
                    pullRequest: OPEN_PULL_REQUEST,
                })
            )
        ).toEqual([["pull_request", ["both"]]]);
    });

    it("asks for approval of a written draft and counts a silent request for input as failed", () => {
        expect(
            grouped(
                stalledCard("ready", {
                    ...draft,
                    lastRun: lastRun(SPEC_STAGE_KEY),
                }),
                stalledCard("stuck", { ...draft, state: "waiting_input" })
            )
        ).toEqual([
            ["failed", ["stuck"]],
            ["approval", ["ready"]],
        ]);
    });

    it("counts a promoted run that no runner has claimed as queued", () => {
        expect(
            grouped(
                stalledCard("unclaimed", {
                    state: "running",
                    activeRunId: "r1",
                    activeRun: activeRun("waiting_runner"),
                })
            )
        ).toEqual([["queued", ["unclaimed"]]]);
    });

    it("answers no group when nothing is stalled", () => {
        expect(grouped()).toEqual([]);
    });
});
