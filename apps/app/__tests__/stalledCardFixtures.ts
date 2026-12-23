/** biome-ignore-all lint/style/noMagicNumbers: ages, limits and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import type { CardDTO } from "@repo/sdk/src/types";
import { runCard } from "./runCardFixtures";

export const NOW = Date.parse("2026-12-20T12:00:00.000Z");
export const daysAgo = (days: number) =>
    new Date(NOW - days * 86_400_000).toISOString();

export const stalledCard = (
    slug: string,
    overrides: Partial<CardDTO> = {}
): CardDTO =>
    runCard(slug, {
        lane: "stage",
        stageKey: "develop",
        createdAt: daysAgo(10),
        movedAt: daysAgo(5),
        activeRun: null,
        ...overrides,
    });

export const activeRun = (
    phase: "queued" | "running" | "waiting_runner"
): NonNullable<CardDTO["activeRun"]> => ({
    id: "r1",
    phase,
    runnerName: null,
    claimedAt: null,
    startedAt: null,
    notBefore: null,
});

export const lastRun = (stageKey: string): NonNullable<CardDTO["lastRun"]> => ({
    id: "r0",
    stageKey,
    status: "finished",
    outcome: "success",
    endReason: null,
    stoppedByLogin: null,
    finishedAt: daysAgo(5),
});

export const OPEN_PULL_REQUEST = {
    state: "open",
    openedAt: daysAgo(5),
} as CardDTO["pullRequest"];
