import { describe, expect, it } from "vitest";
import {
    cardStateActor,
    cardTurnActor,
    draftTurnActor,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/turnActor";

describe("turnActor", () => {
    it("gives the agent the turns that wait on a runner", () => {
        for (const kind of [
            "running",
            "usage_limit",
            "retry",
            "queued",
            "waiting_runner",
        ] as const) {
            expect(cardTurnActor(kind)).toBe("agent");
        }
    });

    it("gives the person the turns that wait on them", () => {
        expect(cardTurnActor("your_turn")).toBe("person");
        expect(cardTurnActor("failed")).toBe("person");
    });

    it("leaves a card nobody holds without an actor", () => {
        expect(cardTurnActor("none")).toBeNull();
        expect(cardStateActor("idle")).toBeNull();
        expect(draftTurnActor("idle")).toBeNull();
    });

    it("maps every card state", () => {
        expect(cardStateActor("queued")).toBe("agent");
        expect(cardStateActor("running")).toBe("agent");
        expect(cardStateActor("waiting_input")).toBe("person");
        expect(cardStateActor("failed")).toBe("person");
    });

    it("maps every draft status", () => {
        expect(draftTurnActor("writing")).toBe("agent");
        expect(draftTurnActor("waiting")).toBe("person");
        expect(draftTurnActor("ready")).toBe("person");
        expect(draftTurnActor("failed")).toBe("person");
    });
});
