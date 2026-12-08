import { describe, expect, it } from "vitest";
import { parseBoardConfig } from "../src/boardConfig";
import { chooseStageExecutor } from "../src/credential";
import {
    cycleStageKeys,
    inheritedExecutor,
    planCycleExecutors,
    plannedExecutor,
    showsExecutorPicker,
    stageExecutorOptions,
} from "../src/executorChoice";
import { RUN_TRIGGERS } from "../src/run";

const base = {
    stageRunners: ["local", "cloud"] as const,
    hasOnlineRunner: true,
    hasCloudTask: true,
    emulated: false,
};

describe("chooseStageExecutor with a requested executor", () => {
    it("gives the runner when local is asked and one is online", () => {
        expect(chooseStageExecutor({ ...base, requested: "local" })).toEqual({
            ok: true,
            executor: "local",
        });
    });

    it("never falls to the cloud when local is asked without a runner", () => {
        expect(
            chooseStageExecutor({
                ...base,
                hasOnlineRunner: false,
                requested: "local",
            })
        ).toEqual({ ok: false, refusal: "choice_unavailable" });
    });

    it("gives the cloud even with a runner online, when it was asked", () => {
        expect(chooseStageExecutor({ ...base, requested: "cloud" })).toEqual({
            ok: true,
            executor: "cloud",
        });
    });

    it("refuses cloud without a task and a stage that does not accept the executor", () => {
        expect(
            chooseStageExecutor({
                ...base,
                hasCloudTask: false,
                requested: "cloud",
            })
        ).toEqual({ ok: false, refusal: "choice_unavailable" });
        expect(
            chooseStageExecutor({
                ...base,
                stageRunners: ["local"],
                requested: "cloud",
            })
        ).toEqual({ ok: false, refusal: "choice_unavailable" });
    });

    it("serves any accepted request with the fake executor against the emulator", () => {
        expect(
            chooseStageExecutor({
                ...base,
                hasOnlineRunner: false,
                hasCloudTask: false,
                emulated: true,
                requested: "cloud",
            })
        ).toEqual({ ok: true, executor: "fake" });
        expect(
            chooseStageExecutor({
                ...base,
                stageRunners: ["local"],
                emulated: true,
                requested: "cloud",
            })
        ).toEqual({ ok: false, refusal: "choice_unavailable" });
    });

    it("keeps the automatic rule as it was", () => {
        expect(chooseStageExecutor({ ...base, requested: "auto" })).toEqual(
            chooseStageExecutor(base)
        );
        expect(chooseStageExecutor(base)).toEqual({
            ok: true,
            executor: "local",
        });
    });
});

describe("stageExecutorOptions", () => {
    const input = { ...base, runnersBusy: false };

    it("offers both executors, local ready", () => {
        expect(stageExecutorOptions(input)).toEqual({
            local: "ready",
            cloud: true,
        });
    });

    it("flags local as busy when every runner is full", () => {
        expect(
            stageExecutorOptions({ ...input, runnersBusy: true }).local
        ).toBe("busy");
    });

    it("hides what the stage or the person cannot use", () => {
        expect(
            stageExecutorOptions({ ...input, stageRunners: ["local"] })
        ).toEqual({ local: "ready", cloud: false });
        expect(
            stageExecutorOptions({
                ...input,
                hasOnlineRunner: false,
                hasCloudTask: true,
            })
        ).toEqual({ local: null, cloud: true });
    });

    it("lets the emulator offer both for a stage that accepts both", () => {
        expect(
            stageExecutorOptions({
                ...input,
                hasOnlineRunner: false,
                hasCloudTask: false,
                emulated: true,
            })
        ).toEqual({ local: "ready", cloud: true });
    });
});

describe("showsExecutorPicker", () => {
    it("needs both executors", () => {
        expect(showsExecutorPicker({ local: "ready", cloud: true })).toBe(true);
        expect(showsExecutorPicker({ local: "busy", cloud: true })).toBe(true);
        expect(showsExecutorPicker({ local: "ready", cloud: false })).toBe(
            false
        );
        expect(showsExecutorPicker({ local: null, cloud: true })).toBe(false);
    });
});

describe("inheritedExecutor", () => {
    it.each(RUN_TRIGGERS)("for the %s trigger", (trigger) => {
        const inherits = trigger === "retry" || trigger === "usage_limit";
        expect(inheritedExecutor(trigger, "cloud")).toBe(
            inherits ? "cloud" : "auto"
        );
    });
});

function config(stages: unknown[]) {
    const result = parseBoardConfig({ version: 1, name: "board", stages });
    if (!result.success) {
        throw new Error("fixture must be valid");
    }
    return result.data;
}

const board = config([
    { key: "analyze", column: "Análise", command: "/analyze" },
    {
        key: "test",
        column: "Testando",
        command: "/test",
        runners: ["local"],
    },
    {
        key: "pr",
        column: "Aguardando PR",
        command: "/observe",
        pullRequest: {},
    },
]);

describe("cycleStageKeys", () => {
    it("stops before the pull request stage for testing", () => {
        expect(cycleStageKeys(board, "testing")).toEqual(["analyze", "test"]);
    });

    it("runs up to the pull request stage otherwise", () => {
        expect(cycleStageKeys(board, "pull_request")).toEqual([
            "analyze",
            "test",
            "pr",
        ]);
    });
});

describe("planCycleExecutors", () => {
    const stages = [
        { key: "analyze", runners: ["local", "cloud"] as const },
        { key: "test", runners: ["local"] as const },
    ];
    const hasCloudTask = (key: string) => key === "analyze";

    it("keeps everything automatic", () => {
        expect(
            planCycleExecutors({ stages, requested: "auto", hasCloudTask })
        ).toEqual([
            { stageKey: "analyze", executor: "auto", fallback: null },
            { stageKey: "test", executor: "auto", fallback: null },
        ]);
    });

    it("sends a stage that does not accept the cloud back to automatic", () => {
        expect(
            planCycleExecutors({ stages, requested: "cloud", hasCloudTask })
        ).toEqual([
            { stageKey: "analyze", executor: "cloud", fallback: null },
            {
                stageKey: "test",
                executor: "auto",
                fallback: "stage_not_accepted",
            },
        ]);
    });

    it("says why a cloud stage without a task is automatic", () => {
        expect(
            planCycleExecutors({
                stages,
                requested: "cloud",
                hasCloudTask: () => false,
            })[0]
        ).toEqual({
            stageKey: "analyze",
            executor: "auto",
            fallback: "no_cloud_task",
        });
    });

    it("sends a cloud-only stage back to automatic when local is asked", () => {
        expect(
            planCycleExecutors({
                stages: [{ key: "x", runners: ["cloud"] }],
                requested: "local",
                hasCloudTask,
            })[0]?.fallback
        ).toBe("stage_not_accepted");
    });
});

describe("plannedExecutor", () => {
    it("reads the plan and defaults to automatic for a stage outside it", () => {
        const plan = [
            { stageKey: "a", executor: "cloud" as const, fallback: null },
        ];
        expect(plannedExecutor(plan, "a")).toBe("cloud");
        expect(plannedExecutor(plan, "b")).toBe("auto");
        expect(plannedExecutor([], "a")).toBe("auto");
    });
});
