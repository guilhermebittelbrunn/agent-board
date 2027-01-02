import { describe, expect, it } from "vitest";
import {
    type CardCycleWork,
    canRunWork,
    cycleBranchName,
    cycleGateOf,
    usesCycleBranch,
    workBaseOf,
} from "../src";

type Config = Parameters<typeof cycleGateOf>[0];

const verify = { command: "pnpm test", timeoutMinutes: 10 };
const config = (
    stages: { key: string; verify?: typeof verify; pr?: boolean }[],
    sandbox = false
) =>
    ({
        stages: stages.map(({ pr, ...stage }) => ({
            ...stage,
            ...(pr ? { pullRequest: {} } : {}),
        })),
        sandbox: { enabled: sandbox, allowedDomains: [] },
    }) as unknown as Config;

describe("cycleBranchName", () => {
    it("uses the day and a short id", () => {
        expect(cycleBranchName("abcdefghij", "2027-01-02T04:00:00.000Z")).toBe(
            "cycle/2027-01-02-abcdef"
        );
    });
});

describe("usesCycleBranch", () => {
    it("needs two tasks and a pull request stage", () => {
        const withPr = config([{ key: "pr", pr: true }]);
        expect(usesCycleBranch(withPr, 2)).toBe(true);
        expect(usesCycleBranch(withPr, 1)).toBe(false);
        expect(usesCycleBranch(config([{ key: "develop" }]), 2)).toBe(false);
    });
});

describe("cycleGateOf", () => {
    it("takes the last stage with a verify", () => {
        const gate = cycleGateOf(
            config([
                { key: "develop", verify },
                { key: "test", verify },
                { key: "pr" },
            ])
        );
        expect(gate).toMatchObject({ kind: "on", stageKey: "test" });
    });

    it("is off without a verify or with the sandbox", () => {
        expect(cycleGateOf(config([{ key: "test" }]))).toEqual({
            kind: "off",
            reason: "no_verify",
        });
        expect(cycleGateOf(config([{ key: "test", verify }], true))).toEqual({
            kind: "off",
            reason: "sandbox",
        });
    });
});

describe("canRunWork", () => {
    it("keeps a run with its own work base away from a runner without cycle runs", () => {
        const old = { kinds: ["card"] as const };
        const current = { kinds: ["card", "cycle"] as const };
        const run = { kind: "card", workBase: "cycle/x" } as const;
        expect(canRunWork(old, run)).toBe(false);
        expect(canRunWork(current, run)).toBe(true);
        expect(canRunWork(old, { kind: "card", workBase: null })).toBe(true);
        expect(canRunWork(old, { kind: "cycle" })).toBe(false);
    });
});

describe("workBaseOf", () => {
    const onCycle = (state: CardCycleWork["state"]) =>
        workBaseOf({ cycleWork: { branch: "cycle/x", state } });

    it("follows the cycle branch until the work reaches the base branch", () => {
        expect(onCycle("working")).toBe("cycle/x");
        expect(onCycle("left")).toBe("cycle/x");
        expect(onCycle("delivered")).toBeNull();
        expect(onCycle("reverted")).toBeNull();
        expect(workBaseOf({})).toBeNull();
    });
});
