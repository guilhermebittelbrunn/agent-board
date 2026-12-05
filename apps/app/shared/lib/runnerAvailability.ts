import type { RunnerDTO } from "@repo/sdk/src/types";

/** `free`: a runner has a free slot. `busy`: every online runner has all its slots on runs. */
export type RunnerAvailabilityTone = "free" | "busy" | "offline";

export type RunnerAvailability = {
    online: number;
    busy: number;
    tone: RunnerAvailabilityTone;
};

const hasFreeSlot = (runner: RunnerDTO) =>
    runner.currentRuns.length < runner.slots;

export function runnerAvailability(runners: RunnerDTO[]): RunnerAvailability {
    const online = runners.filter((runner) => runner.online);
    const busy = online.filter(
        (runner) => runner.currentRuns.length > 0
    ).length;
    let tone: RunnerAvailabilityTone = "free";
    if (online.length === 0) {
        tone = "offline";
    } else if (!online.some(hasFreeSlot)) {
        tone = "busy";
    }
    return { online: online.length, busy, tone };
}

/** How many stages the person's online runners can run at once. */
export function onlineSlots(runners: RunnerDTO[]): number {
    return runners
        .filter((runner) => runner.online)
        .reduce((total, runner) => total + runner.slots, 0);
}

/** A runner from before discoveries reports no `discovery` kind and is never given one. */
export function takesDiscoveries(runner: RunnerDTO): boolean {
    return runner.kinds.includes("discovery");
}
