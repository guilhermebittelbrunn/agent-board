import { FieldValue } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewDiscovery } from "@/(shared)/mappers/discovery.mapper";
import type { NewRun } from "@/(shared)/mappers/run.mapper";
import type { FakeWrite } from "./fakeFirestore";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { newRunDocument } = await import("@/(shared)/mappers/run.mapper");

const ONE_MINUTE_MS = 60_000;
const BOARD_ID = "b1";
const BOARD_PATH = `board/${BOARD_ID}`;
const AT = new Date("2026-11-30T12:00:00.000Z");
const PERSON = { userId: "u1", login: "octo" };

const DISCOVERY: NewDiscovery = {
    boardId: BOARD_ID,
    sources: ["code", "web"],
    focus: "product",
    context: "",
    count: 5,
    requestedExecutor: "auto",
    requestedBy: PERSON,
};

const RUN: Omit<NewRun, "discoveryId" | "auditId" | "kind" | "branch"> = {
    boardId: BOARD_ID,
    cardId: "",
    slug: "",
    stageKey: "spec",
    command: "/spec",
    agent: null,
    model: "opus",
    effort: "high",
    maxTurns: 80,
    trigger: "discovery",
    triggeredBy: PERSON,
    cycleId: null,
    requestedExecutor: "auto",
    modelOverride: null,
    verify: null,
};

const increment = (write: FakeWrite | undefined, field: string): number => {
    const value = write?.data[field];
    for (const delta of [-1, 1]) {
        if (
            value instanceof FieldValue &&
            value.isEqual(FieldValue.increment(delta))
        ) {
            return delta;
        }
    }
    return 0;
};

const boardWrites = () =>
    fake.writes.filter((write) => write.path === BOARD_PATH);

beforeEach(() => {
    fake.reset();
    fake.seed(BOARD_PATH, { name: "board" });
});

describe("enqueueDiscovery", () => {
    it("creates the discovery and its run together and opens one live run without revising the board", async () => {
        const result = await runRepository.enqueueDiscovery({
            discovery: DISCOVERY,
            run: RUN,
            now: AT,
        });

        expect(result.ok).toBe(true);
        if (!result.ok) {
            return;
        }
        const discoveryDoc = fake.documents.get(
            `discovery/${result.discovery.id}`
        );
        const runDoc = fake.documents.get(`run/${result.runId}`);
        expect(discoveryDoc).toMatchObject({
            status: "queued",
            runId: result.runId,
            activeRunId: result.runId,
            proposals: [],
        });
        expect(runDoc).toMatchObject({
            kind: "discovery",
            discoveryId: result.discovery.id,
            auditId: null,
            cardId: "",
            branch: `discovery/${result.discovery.id}`,
            trigger: "discovery",
            active: true,
        });
        const [bump] = boardWrites();
        expect(increment(bump, "activeRunCount")).toBe(1);
        expect(bump?.data.revision).toBeUndefined();
    });

    it("refuses a second discovery while one is queued or running, writing nothing", async () => {
        fake.seed("discovery/d0", {
            boardId: BOARD_ID,
            status: "running",
            deletedAt: null,
        });

        const result = await runRepository.enqueueDiscovery({
            discovery: DISCOVERY,
            run: RUN,
            now: AT,
        });

        expect(result).toEqual({
            ok: false,
            code: "DISCOVERY_ALREADY_RUNNING",
            status: 409,
        });
        expect(fake.writes).toEqual([]);
    });

    it("lets a new discovery start once the others ended", async () => {
        fake.seed("discovery/d0", {
            boardId: BOARD_ID,
            status: "done",
            deletedAt: null,
        });
        fake.seed("discovery/other", {
            boardId: "b2",
            status: "running",
            deletedAt: null,
        });

        const result = await runRepository.enqueueDiscovery({
            discovery: DISCOVERY,
            run: RUN,
            now: AT,
        });

        expect(result.ok).toBe(true);
    });
});

describe("promote with a card run and a discovery run on the same board", () => {
    const seedRuns = () => {
        fake.seed("run/card-run", {
            ...newRunDocument(
                {
                    ...RUN,
                    kind: "card",
                    discoveryId: null,
                    auditId: null,
                    cardId: "b1__a",
                    slug: "a",
                    branch: "feat/a",
                    trigger: "drag",
                },
                AT
            ),
        });
        fake.seed("run/discovery-run", {
            ...newRunDocument(
                {
                    ...RUN,
                    kind: "discovery",
                    discoveryId: "d1",
                    auditId: null,
                    branch: "discovery/d1",
                },
                AT
            ),
        });
        fake.seed("card/b1__a", { boardId: BOARD_ID, state: "queued" });
        fake.seed("discovery/d1", {
            boardId: BOARD_ID,
            status: "queued",
            deletedAt: null,
        });
    };

    it('starts the discovery on its own document and never touches card/""', async () => {
        seedRuns();

        const started = await runRepository.promote({
            boardId: BOARD_ID,
            pick: (runs) => runs,
            executorFor: () => "local",
            deadlineFor: (startedAt) =>
                new Date(startedAt.getTime() + ONE_MINUTE_MS),
            now: AT,
        });

        expect(started.map((run) => run.id).sort()).toEqual([
            "card-run",
            "discovery-run",
        ]);
        expect(fake.documents.get("discovery/d1")).toMatchObject({
            status: "running",
        });
        expect(fake.documents.get("card/b1__a")).toMatchObject({
            state: "running",
        });
        expect(fake.documents.has("card/")).toBe(false);
        expect(
            fake.writes.filter((write) => write.path.startsWith("card/"))
        ).toHaveLength(1);
    });
});

describe("finishDiscovery", () => {
    const seedLive = () => {
        fake.seed("run/r1", {
            ...newRunDocument(
                {
                    ...RUN,
                    kind: "discovery",
                    discoveryId: "d1",
                    auditId: null,
                    branch: "discovery/d1",
                },
                AT
            ),
            status: "running",
        });
        fake.seed("discovery/d1", {
            boardId: BOARD_ID,
            status: "running",
            activeRunId: "r1",
            deletedAt: null,
        });
    };
    const close = (outcome: "success" | "failed" | "needs_input") => ({
        status: "finished" as const,
        outcome,
        endReason: "agent" as const,
        stoppedBy: null,
    });

    it("marks the discovery done on success and frees the board's run slot", async () => {
        seedLive();

        const result = await runRepository.finishDiscovery({
            runId: "r1",
            close: close("success"),
            summary: "5 propostas enviadas.",
            now: AT,
        });

        expect(result).toEqual({ ignored: false, discoveryId: "d1" });
        expect(fake.documents.get("discovery/d1")).toMatchObject({
            status: "done",
            endReason: "agent",
            summary: "5 propostas enviadas.",
            activeRunId: null,
        });
        expect(fake.documents.get("run/r1")).toMatchObject({ active: false });
        const [bump] = boardWrites();
        expect(increment(bump, "activeRunCount")).toBe(-1);
        expect(bump?.data.revision).toBeUndefined();
    });

    it.each(["failed", "needs_input"] as const)(
        "marks the discovery failed on %s",
        async (outcome) => {
            seedLive();

            await runRepository.finishDiscovery({
                runId: "r1",
                close: close(outcome),
                summary: null,
                now: AT,
            });

            expect(fake.documents.get("discovery/d1")).toMatchObject({
                status: "failed",
            });
        }
    );

    it("ignores a run that already ended", async () => {
        seedLive();
        await runRepository.finishDiscovery({
            runId: "r1",
            close: close("success"),
            summary: null,
            now: AT,
        });
        fake.writes.length = 0;

        const again = await runRepository.finishDiscovery({
            runId: "r1",
            close: close("failed"),
            summary: null,
            now: AT,
        });

        expect(again).toEqual({ ignored: true });
        expect(fake.writes).toEqual([]);
    });
});
