import type { RunnerDTO } from "@repo/sdk/src/types";

/** `free`: a runner can take work now. `busy`: every online runner is on a run. */
export type RunnerAvailabilityTone = "free" | "busy" | "offline";

export type RunnerAvailability = {
    online: number;
    busy: number;
    tone: RunnerAvailabilityTone;
};

export function runnerAvailability(runners: RunnerDTO[]): RunnerAvailability {
    const online = runners.filter((runner) => runner.online);
    const busy = online.filter((runner) => runner.currentRun !== null).length;
    let tone: RunnerAvailabilityTone = "free";
    if (online.length === 0) {
        tone = "offline";
    } else if (busy >= online.length) {
        tone = "busy";
    }
    return { online: online.length, busy, tone };
}

/** A runner from before discoveries reports no `discovery` kind and is never given one. */
export function takesDiscoveries(runner: RunnerDTO): boolean {
    return runner.kinds.includes("discovery");
}
