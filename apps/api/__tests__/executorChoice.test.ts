import { parseBoardConfig } from "@repo/kanban-contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const { listByUserMock, listOwnedMock, envStub } = vi.hoisted(() => ({
    listByUserMock: vi.fn(),
    listOwnedMock: vi.fn(),
    envStub: {} as {
        CREDENTIALS_ENCRYPTION_KEY?: string;
        API_PUBLIC_URL?: string;
    },
}));

vi.mock("@/env", () => ({ env: envStub }));

vi.mock("@/(shared)/repositories/credential.repository", () => ({
    credentialRepository: {
        listOwned: (...args: unknown[]) => listOwnedMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        listByUser: (...args: unknown[]) => listByUserMock(...args),
    },
}));

const {
    chooseExecutorFor,
    executorOptionsFor,
    executorsForRuns,
    ownersWaitingForSlot,
    resolveExecutorFor,
} = await import("@/(shared)/lib/orchestrator/executor-choice");

const NOW = new Date("2026-11-27T05:00:00.000Z");
const onlineRunner = {
    id: "runnerA",
    lastSeenAt: NOW.toISOString(),
    deletedAt: null,
    kinds: ["card", "discovery"],
    health: null,
};
const olderRunner = { ...onlineRunner, kinds: ["card"] };

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (parsed === undefined) {
    throw new Error("sample board.yml must parse");
}
const config = {
    ...parsed,
    stages: parsed.stages.map((stage) =>
        stage.key === "review"
            ? { ...stage, runners: ["cloud" as const] }
            : stage
    ),
};

const run = (
    id: string,
    stageKey: string,
    userId = "u1",
    kind: "card" | "discovery" = "card"
) => ({
    id,
    kind,
    stageKey,
    triggeredBy: { userId, login: userId },
    requestedExecutor: "auto" as "auto" | "local" | "cloud",
});

const asking = (
    base: ReturnType<typeof run>,
    requestedExecutor: "local" | "cloud"
) => ({ ...base, requestedExecutor });

const KEY_BYTES = 32;
const KEY_FILL = 7;
const CLOUD_KEY = Buffer.alloc(KEY_BYTES, KEY_FILL).toString("base64");

const cloudTask = (stageKey: string) => ({
    kind: "scheduled_task",
    stageKey,
});

beforeEach(() => {
    listByUserMock.mockReset();
    listOwnedMock.mockReset();
    listOwnedMock.mockResolvedValue([]);
    envStub.CREDENTIALS_ENCRYPTION_KEY = CLOUD_KEY;
    envStub.API_PUBLIC_URL = "https://api.example.dev";
    for (const variable of [
        "FIRESTORE_EMULATOR_HOST",
        "FIREBASE_AUTH_EMULATOR_HOST",
        "NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST",
    ]) {
        vi.stubEnv(variable, "");
    }
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("executorsForRuns", () => {
    it("decides per run with its stage and reads each person's runners once", async () => {
        listByUserMock.mockImplementation((userId: string) =>
            Promise.resolve(userId === "u1" ? [onlineRunner] : [])
        );

        const choices = await executorsForRuns(
            [
                run("a", "analyze"),
                run("r", "review"),
                run("s", "spec"),
                run("o", "analyze", "u2"),
            ],
            config,
            NOW,
            "b1"
        );

        expect(Object.fromEntries(choices)).toEqual({
            a: { ok: true, executor: "local" },
            r: { ok: false, refusal: "stage_not_served" },
            s: { ok: true, executor: "local" },
            o: { ok: false, refusal: "no_executor" },
        });
        expect(listByUserMock).toHaveBeenCalledTimes(2);
    });

    it("counts only a runner that knows the kind of run, and calls the others outdated", async () => {
        listByUserMock.mockImplementation((userId: string) =>
            Promise.resolve(userId === "u1" ? [olderRunner] : [onlineRunner])
        );

        const choices = await executorsForRuns(
            [
                run("card", "analyze"),
                run("old", "spec", "u1", "discovery"),
                run("new", "spec", "u2", "discovery"),
            ],
            config,
            NOW,
            "b1"
        );

        expect(Object.fromEntries(choices)).toEqual({
            card: { ok: true, executor: "local" },
            old: { ok: false, refusal: "runner_outdated" },
            new: { ok: true, executor: "local" },
        });
    });
});

const signedOutRunner = {
    ...onlineRunner,
    health: {
        claude: { installed: true, version: "2.1.321" },
        login: { status: "invalid", kind: "none", expiresAt: null },
        git: { installed: true, version: "git" },
        gh: { installed: true, authenticated: true },
        node: { version: "v22" },
    },
};

describe("a runner without a Claude login", () => {
    it("does not count, and is not called outdated", async () => {
        listByUserMock.mockResolvedValue([signedOutRunner]);

        const choices = await executorsForRuns(
            [run("card", "analyze"), run("disc", "spec", "u1", "discovery")],
            config,
            NOW,
            "b1"
        );

        expect(Object.fromEntries(choices)).toEqual({
            card: { ok: false, refusal: "no_executor" },
            disc: { ok: false, refusal: "no_executor" },
        });
        expect(await chooseExecutorFor("u1", NOW)).toEqual({
            ok: false,
            refusal: "no_executor",
        });
    });

    it("leaves the run to the runner that is ready", async () => {
        listByUserMock.mockResolvedValue([signedOutRunner, onlineRunner]);

        expect(await chooseExecutorFor("u1", NOW)).toEqual({
            ok: true,
            executor: "local",
        });
    });
});

describe("chooseExecutorFor", () => {
    it("uses the stage it is given", async () => {
        listByUserMock.mockResolvedValue([onlineRunner]);

        expect(
            await chooseExecutorFor("u1", NOW, { runners: ["cloud"] })
        ).toEqual({ ok: false, refusal: "stage_not_served" });
        expect(await chooseExecutorFor("u1", NOW)).toEqual({
            ok: true,
            executor: "local",
        });
    });
});

describe("the cloud executor choice", () => {
    it("reads a person's scheduled tasks once, only when no runner takes their card run", async () => {
        listByUserMock.mockImplementation((userId: string) =>
            Promise.resolve(userId === "u1" ? [onlineRunner] : [])
        );
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);

        const choices = await executorsForRuns(
            [
                run("a", "analyze", "u1"),
                run("b", "analyze", "u2"),
                run("c", "review", "u2"),
                run("d", "spec", "u2"),
            ],
            config,
            NOW,
            "b1"
        );

        expect(Object.fromEntries(choices)).toEqual({
            a: { ok: true, executor: "local" },
            b: { ok: true, executor: "cloud" },
            c: { ok: false, refusal: "stage_not_served" },
            d: { ok: false, refusal: "no_executor" },
        });
        expect(listOwnedMock).toHaveBeenCalledTimes(1);
        expect(listOwnedMock).toHaveBeenCalledWith("b1", "u2");
    });

    it("gives a discovery run the cloud of the spec stage when no runner serves it", async () => {
        listByUserMock.mockResolvedValue([]);
        listOwnedMock.mockResolvedValue([cloudTask("spec")]);

        const choices = await executorsForRuns(
            [run("d", "spec", "u1", "discovery")],
            config,
            NOW,
            "b1"
        );

        expect(choices.get("d")).toEqual({ ok: true, executor: "cloud" });
    });

    it("reads the tasks of a person who asked for the cloud even with a runner online", async () => {
        listByUserMock.mockResolvedValue([onlineRunner]);
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);

        const choices = await executorsForRuns(
            [
                asking(run("cloud", "analyze"), "cloud"),
                run("auto", "analyze", "u1"),
            ],
            config,
            NOW,
            "b1"
        );

        expect(choices.get("cloud")).toEqual({ ok: true, executor: "cloud" });
        expect(choices.get("auto")).toEqual({ ok: true, executor: "local" });
        expect(listOwnedMock).toHaveBeenCalledTimes(1);
    });

    it("never moves a run that asked for the runner to the cloud", async () => {
        listByUserMock.mockResolvedValue([]);
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);

        const choices = await executorsForRuns(
            [asking(run("local", "analyze"), "local")],
            config,
            NOW,
            "b1"
        );

        expect(choices.get("local")).toEqual({
            ok: false,
            refusal: "choice_unavailable",
        });
    });

    it("stays off, with no read, without the key or the public URL", async () => {
        listByUserMock.mockResolvedValue([]);
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);
        envStub.API_PUBLIC_URL = undefined;

        const choice = await chooseExecutorFor("u1", NOW, undefined, {
            boardId: "b1",
            stageKey: "analyze",
        });

        expect(choice).toEqual({ ok: false, refusal: "no_executor" });
        expect(listOwnedMock).not.toHaveBeenCalled();
    });

    it("chooses the cloud for a scoped stage with a task and skips the read when a runner is online", async () => {
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);
        const scope = { boardId: "b1", stageKey: "analyze" };

        listByUserMock.mockResolvedValue([]);
        expect(await chooseExecutorFor("u1", NOW, undefined, scope)).toEqual({
            ok: true,
            executor: "cloud",
        });

        listOwnedMock.mockClear();
        listByUserMock.mockResolvedValue([onlineRunner]);
        expect(await chooseExecutorFor("u1", NOW, undefined, scope)).toEqual({
            ok: true,
            executor: "local",
        });
        expect(listOwnedMock).not.toHaveBeenCalled();
    });

    it("counts any task on the board for the views that only show the run buttons", async () => {
        listByUserMock.mockResolvedValue([]);
        listOwnedMock.mockResolvedValue([cloudTask("develop")]);

        expect(await resolveExecutorFor("u1", NOW, "b1")).toBe("cloud");
        expect(await resolveExecutorFor("u1", NOW)).toBeNull();
    });
});

describe("chooseExecutorFor with a requested executor", () => {
    const scope = { boardId: "b1", stageKey: "analyze" };

    it("reads the tasks for the cloud even when a runner serves the stage", async () => {
        listByUserMock.mockResolvedValue([onlineRunner]);
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);

        expect(
            await chooseExecutorFor(
                "u1",
                NOW,
                { runners: ["local", "cloud"] },
                { ...scope, requested: "cloud" }
            )
        ).toEqual({ ok: true, executor: "cloud" });
    });

    it("refuses a local request with no runner, without reading the tasks", async () => {
        listByUserMock.mockResolvedValue([]);

        expect(
            await chooseExecutorFor(
                "u1",
                NOW,
                { runners: ["local", "cloud"] },
                { ...scope, requested: "local" }
            )
        ).toEqual({ ok: false, refusal: "choice_unavailable" });
        expect(listOwnedMock).not.toHaveBeenCalled();
    });
});

describe("ownersWaitingForSlot", () => {
    const full = { ...onlineRunner, currentRunIds: ["x"], slots: 1 };
    const late = (userId: string) => ({
        kind: "card" as const,
        triggeredBy: { userId, login: userId },
    });

    it("marks the owners whose online runners are all full, one read per owner", async () => {
        listByUserMock.mockImplementation((userId: string) =>
            Promise.resolve(userId === "u1" ? [full] : [])
        );

        const busy = await ownersWaitingForSlot(
            [late("u1"), late("u1"), late("u2")],
            NOW
        );

        expect([...busy].sort()).toEqual(
            [`runner:${full.id}`, "u1:card"].sort()
        );
        expect(listByUserMock).toHaveBeenCalledTimes(2);
    });

    it("keeps the owner waiting right after a runner frees its slot", async () => {
        listByUserMock.mockResolvedValue([
            {
                ...onlineRunner,
                currentRunIds: [],
                slots: 1,
                slotFreedAt: NOW.toISOString(),
            },
        ]);

        const busy = await ownersWaitingForSlot([late("u1")], NOW);

        expect(busy.has("u1:card")).toBe(true);
    });

    it("reads nothing when no run is late", async () => {
        expect((await ownersWaitingForSlot([], NOW)).size).toBe(0);
        expect(listByUserMock).not.toHaveBeenCalled();
    });
});

describe("executorOptionsFor", () => {
    it("builds the stages, the spec stage and the discovery from one read of each", async () => {
        listByUserMock.mockResolvedValue([
            { ...onlineRunner, currentRunIds: ["x"], slots: 1 },
        ]);
        listOwnedMock.mockResolvedValue([cloudTask("analyze")]);

        const options = await executorOptionsFor(
            "u1",
            { id: "b1", config },
            NOW
        );

        expect(options.stages.analyze).toEqual({ local: "busy", cloud: true });
        expect(options.stages.review).toEqual({ local: null, cloud: false });
        expect(options.stages.spec).toBeDefined();
        expect(options.discovery.local).toBe("busy");
        expect(listByUserMock).toHaveBeenCalledTimes(1);
        expect(listOwnedMock).toHaveBeenCalledTimes(1);
    });
});
