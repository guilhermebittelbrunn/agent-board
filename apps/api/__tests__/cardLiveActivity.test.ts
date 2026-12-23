import { describe, expect, it } from "vitest";
import { cardLiveActivityOf } from "@/(shared)/lib/card-live-activity";
import { runFixture } from "./runnerFixtures";

const action = {
    name: "Bash",
    detail: "pnpm test",
    subagent: false,
    at: "2026-12-19T14:01:52.000Z",
};

describe("cardLiveActivityOf", () => {
    it("answers null when the runs were not read", () => {
        expect(cardLiveActivityOf(null)).toBeNull();
    });

    it("keeps a running card run with an action", () => {
        const run = runFixture({ id: "r9", lastAction: action });

        expect(cardLiveActivityOf([run])).toEqual([
            { ...action, cardId: run.cardId, runId: "r9" },
        ]);
    });

    it("drops queued runs, other kinds, runs without action and without card", () => {
        const runs = [
            runFixture({ id: "queued", status: "queued", lastAction: action }),
            runFixture({
                id: "discovery",
                kind: "discovery",
                lastAction: action,
            }),
            runFixture({ id: "audit", kind: "audit", lastAction: action }),
            runFixture({ id: "none", lastAction: null }),
            runFixture({ id: "nocard", cardId: "", lastAction: action }),
        ];

        expect(cardLiveActivityOf(runs)).toEqual([]);
    });
});
