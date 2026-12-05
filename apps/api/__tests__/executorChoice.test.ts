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

const { chooseExecutorFor, executorsForRuns, resolveExecutorFor } =
    await import("@/(shared)/lib/orchestrator/executor-choice");

const NOW = new Date("2026-11-27T05:00:00.000Z");
const onlineRunner = {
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
});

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

    it("never gives a discovery run the cloud", async () => {
        listByUserMock.mockResolvedValue([]);
        listOwnedMock.mockResolvedValue([cloudTask("spec")]);

        const choices = await executorsForRuns(
            [run("d", "spec", "u1", "discovery")],
            config,
            NOW,
            "b1"
        );

        expect(choices.get("d")).toEqual({
            ok: false,
            refusal: "no_executor",
        });
        expect(listOwnedMock).not.toHaveBeenCalled();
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
