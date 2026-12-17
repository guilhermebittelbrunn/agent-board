import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardTurnBadge } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTurnBadge";
import { runCard } from "./runCardFixtures";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({
        useBoardDispatchPause: () => null,
    })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const ONE_HOUR_MS = 3_600_000;
const USAGE_LIMIT_TEXT = /Limite do Claude/;

const activeRun = (overrides: Record<string, unknown> = {}) => ({
    id: "r1",
    phase: "running" as const,
    runnerName: "mac-mini",
    claimedAt: null,
    startedAt: null,
    notBefore: null,
    ...overrides,
});

const draw = (overrides: Parameters<typeof runCard>[1] = {}) => {
    const { container } = render(
        <CardTurnBadge
            boardsDictionary={boardsDictionary}
            card={runCard("search", overrides)}
            requireChecks
        />
    );
    return container;
};

const actorOf = (container: HTMLElement) =>
    container.querySelector("[data-turn-actor]");

afterEach(cleanup);

describe("CardTurnBadge actor icon", () => {
    it("draws the robot while a runner runs the card", () => {
        const container = draw({
            state: "running",
            activeRunId: "r1",
            activeRun: activeRun(),
        });

        expect(screen.getByText("Rodando em mac-mini")).toBeTruthy();
        expect(actorOf(container)?.getAttribute("data-turn-actor")).toBe(
            "agent"
        );
        expect(actorOf(container)?.getAttribute("aria-hidden")).toBe("true");
    });

    it("draws the robot, not a clock, while the card waits on a runner", () => {
        const container = draw({
            state: "queued",
            activeRunId: "r1",
            activeRun: activeRun({ phase: "queued" }),
        });

        expect(screen.getByText("Na fila")).toBeTruthy();
        expect(actorOf(container)?.getAttribute("data-turn-actor")).toBe(
            "agent"
        );
        expect(container.querySelectorAll("svg")).toHaveLength(1);
    });

    it("draws the robot when no runner took the run yet", () => {
        const container = draw({
            state: "running",
            activeRunId: "r1",
            activeRun: activeRun({ phase: "claimed" }),
        });

        expect(screen.getByText("Esperando runner")).toBeTruthy();
        expect(actorOf(container)?.getAttribute("data-turn-actor")).toBe(
            "agent"
        );
    });

    it("draws the robot, not a clock, while the card waits on the usage limit", () => {
        const container = draw({
            state: "running",
            activeRunId: "r1",
            activeRun: activeRun({
                phase: "queued",
                waitsForUsageLimit: true,
                notBefore: new Date(Date.now() + ONE_HOUR_MS).toISOString(),
            }),
        });

        expect(screen.getByText(USAGE_LIMIT_TEXT)).toBeTruthy();
        expect(actorOf(container)?.getAttribute("data-turn-actor")).toBe(
            "agent"
        );
        expect(container.querySelectorAll("svg")).toHaveLength(1);
    });

    it("draws the person when the turn is yours", () => {
        const container = draw({
            state: "waiting_input",
            pendingAsk: { eventId: "e1", stageKey: "analyze", count: 1 },
        });

        expect(screen.getByText("Sua vez")).toBeTruthy();
        expect(actorOf(container)?.getAttribute("data-turn-actor")).toBe(
            "person"
        );
    });

    it("draws the person on a failure", () => {
        const container = draw({ state: "failed" });

        expect(screen.getByText("Falhou")).toBeTruthy();
        expect(actorOf(container)?.getAttribute("data-turn-actor")).toBe(
            "person"
        );
    });

    it("draws no icon on an idle card", () => {
        const container = draw();

        expect(screen.getByText("Parado")).toBeTruthy();
        expect(container.querySelector("svg")).toBeNull();
    });
});
