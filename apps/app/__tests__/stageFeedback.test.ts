import { describe, expect, it } from "vitest";
import { acceptsStageFeedback } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/stageFeedback";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const ask = (
    kind: "drag" | "rerun" | "approve" | "revise",
    from: Parameters<typeof runCard>[1],
    stageKey: string
) =>
    acceptsStageFeedback(
        { card: runCard("c", from), stageKey, kind },
        RUN_CONFIG
    );

describe("acceptsStageFeedback", () => {
    it("accepts a rerun", () => {
        expect(ask("rerun", { stageKey: "analyze" }, "analyze")).toBe(true);
    });

    it("accepts a change asked on a draft", () => {
        expect(
            ask("revise", { lane: "drafts", stageKey: "spec" }, "spec")
        ).toBe(true);
    });

    it("accepts a drag to an earlier stage only", () => {
        expect(ask("drag", { stageKey: "review" }, "develop")).toBe(true);
        expect(ask("drag", { stageKey: "develop" }, "review")).toBe(false);
        expect(ask("drag", { stageKey: "develop" }, "develop")).toBe(false);
    });

    it("refuses a drag out of Tasks and an approval", () => {
        expect(ask("drag", { lane: "tasks", stageKey: null }, "analyze")).toBe(
            false
        );
        expect(ask("approve", { stageKey: "analyze" }, "develop")).toBe(false);
    });
});
