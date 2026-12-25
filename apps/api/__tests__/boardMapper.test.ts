import { parseBoardConfig } from "@repo/kanban-contract";
import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    boardMapper,
    isReleaseDue,
    toBoardSyncState,
    toColumnColors,
    toCycleSchedule,
    toDiscoverySettings,
    toFlowOverrides,
} from "@/(shared)/mappers/board.mapper";

const CREATED = "2026-11-25T14:02:00.000Z";
const REPOSITORY = {
    installationId: 1,
    owner: "agent-board-demo",
    name: "sample-app",
    fullName: "agent-board-demo/sample-app",
    defaultBranch: "main",
    private: false,
};
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;

describe("boardMapper.toDTO", () => {
    it("turns Firestore instants into ISO, the read instant included", () => {
        const at = Timestamp.fromDate(new Date(CREATED));
        const dto = boardMapper.toDTO({
            id: "agent-board-demo--sample-app",
            ownerUserId: "p1",
            ownerGithubId: "42",
            name: "sample-app",
            repository: REPOSITORY,
            config,
            configSource: {
                path: ".kanban/board.yml",
                ref: "main",
                sha: "abc",
                readAt: at,
            },
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        });

        expect(dto).toEqual({
            id: "agent-board-demo--sample-app",
            ownerUserId: "p1",
            ownerGithubId: "42",
            name: "sample-app",
            repository: REPOSITORY,
            config,
            configSource: {
                path: ".kanban/board.yml",
                ref: "main",
                sha: "abc",
                readAt: CREATED,
            },
            kitVersion: null,
            backlogSync: null,
            stageSettings: {},
            columnColors: {},
            discoverySettings: { webSearch: true },
            flowSettings: {
                maxStageRetries: { value: 2, source: "yml", yml: 2 },
                autoResolveConflicts: {
                    value: true,
                    source: "yml",
                    yml: true,
                },
            },
            dispatchPause: null,
            cycleSchedule: null,
            createdAt: CREATED,
            updatedAt: CREATED,
            deletedAt: null,
        });
    });
});

describe("boardMapper.toDTO dispatchPause", () => {
    const pausedBy = { userId: "u1", login: "octo" };

    it.each([
        ["missing", undefined],
        ["null", null],
        ["not an object", "paused"],
        ["without pausedAt", { pausedBy }],
        ["without pausedBy", { pausedAt: new Date(CREATED) }],
        [
            "with a non string login",
            {
                pausedAt: new Date(CREATED),
                pausedBy: { userId: "u1", login: 3 },
            },
        ],
    ])("reads %s as not paused", (_label, dispatchPause) => {
        expect(
            boardMapper.toDTO({ id: "b", dispatchPause }).dispatchPause
        ).toBe(null);
    });

    it("reads a stored pause with its instant as ISO and who paused", () => {
        const dto = boardMapper.toDTO({
            id: "b",
            dispatchPause: {
                pausedAt: Timestamp.fromDate(new Date(CREATED)),
                pausedBy: { ...pausedBy, extra: "dropped" },
            },
        });

        expect(dto.dispatchPause).toEqual({ pausedAt: CREATED, pausedBy });
    });
});

describe("boardMapper.toDTO config", () => {
    it("fills the fields a board imported before them does not store", () => {
        const { specAuthoring: _specAuthoring, ...stored } = config ?? {};
        const legacy = {
            ...stored,
            stages: config?.stages.map(
                ({ runners: _runners, ...stage }) => stage
            ),
            limits: { maxReworkLoops: 2, maxTurnsPerStage: 200 },
        };

        const dto = boardMapper.toDTO({ id: "b", config: legacy });

        expect(dto.config.specAuthoring).toEqual({
            command: "/spec",
            agent: "estrategista-produto",
            model: "opus",
            effort: "high",
            runners: ["local", "cloud"],
            path: "specs/features/{slug}.md",
        });
        expect(dto.config.stages.every((stage) => stage.runners)).toBe(true);
        expect(dto.config.limits).toEqual(config?.limits);
    });

    it("keeps a stored config the current rules refuse as it is", () => {
        const refused = {
            ...config,
            stages: [{ key: "spec", column: "Spec", command: "/spec" }],
        };

        const dto = boardMapper.toDTO({ id: "b", config: refused });

        expect(dto.config).toBe(refused);
    });
});

describe("boardMapper.toDTO backlogSync", () => {
    it("turns the last sync instant into ISO", () => {
        const dto = boardMapper.toDTO({
            id: "b",
            backlogSync: {
                indexPath: "specs/BACKLOG.md",
                indexSha: "abc",
                ref: "main",
                syncedAt: Timestamp.fromDate(new Date(CREATED)),
                specCount: 5,
            },
        });

        expect(dto.backlogSync).toEqual({
            indexPath: "specs/BACKLOG.md",
            indexSha: "abc",
            ref: "main",
            syncedAt: CREATED,
            specCount: 5,
            skipped: [],
            skippedTotal: 0,
            suspects: [],
            suspectTotal: 0,
        });
    });

    it("reads the suspect specs and drops what has no slug", () => {
        const dto = boardMapper.toDTO({
            id: "b",
            backlogSync: {
                syncedAt: Timestamp.fromDate(new Date(CREATED)),
                suspects: [
                    {
                        slug: "a",
                        title: "A",
                        status: "in-progress",
                        pullRequestNumber: 7,
                        blocking: [{ slug: "b", title: "B" }, { title: "x" }],
                        blockingTotal: 3,
                    },
                    { title: "no slug" },
                ],
                suspectTotal: 2,
            },
        });

        expect(dto.backlogSync?.suspects).toEqual([
            {
                slug: "a",
                title: "A",
                status: "in-progress",
                pullRequestNumber: 7,
                blocking: [{ slug: "b", title: "B" }],
                blockingTotal: 3,
            },
        ]);
        expect(dto.backlogSync?.suspectTotal).toBe(2);
    });

    it("reads the files left out of the sync and drops an unknown reason", () => {
        const dto = boardMapper.toDTO({
            id: "b",
            backlogSync: {
                syncedAt: Timestamp.fromDate(new Date(CREATED)),
                skipped: [
                    { path: "specs/features/a.md", reason: "not_found" },
                    {
                        path: "specs/features/b.md",
                        reason: "frontmatter_invalid",
                    },
                    { reason: "limit" },
                ],
                skippedTotal: 250,
            },
        });

        expect(dto.backlogSync).toMatchObject({
            skipped: [{ path: "specs/features/a.md", reason: "not_found" }],
            skippedTotal: 250,
        });
    });

    it("never writes backlogSync through toPersistence", () => {
        expect(
            boardMapper.toPersistence({
                name: "x",
                backlogSync: { specCount: 1 },
            } as never)
        ).toEqual({ name: "x" });
    });
});

describe("boardMapper.toPersistence", () => {
    it("keeps only the persisted keys", () => {
        const out = boardMapper.toPersistence({
            name: "x",
            id: "forged",
            createdAt: "2020-01-01T00:00:00.000Z",
        } as never);

        expect(out).toEqual({ name: "x" });
    });

    it("drops undefined keys at any depth, since Firestore refuses them", () => {
        const withHoles = {
            ...config,
            stages: config?.stages.map((stage) => ({
                onRework: undefined,
                ...stage,
            })),
            environment: { install: undefined },
        };

        const out = boardMapper.toPersistence({
            config: withHoles,
        } as never) as {
            config: { stages: Record<string, unknown>[] };
        };

        const hasUndefined = (value: unknown): boolean =>
            value === undefined ||
            (value !== null &&
                typeof value === "object" &&
                Object.values(value).some(hasUndefined));
        expect(hasUndefined(out)).toBe(false);
        expect(Object.hasOwn(out.config.stages[0] ?? {}, "onRework")).toBe(
            false
        );
        expect(out.config.stages[2]?.onRework).toBe("develop");
    });

    it("keeps a Date as a Date so Firestore stores a timestamp", () => {
        const readAt = new Date(CREATED);
        const out = boardMapper.toPersistence({
            configSource: { path: "p", ref: "main", sha: "s", readAt },
        }) as { configSource: { readAt: unknown } };

        expect(out.configSource.readAt).toBe(readAt);
    });
});

const FRACTIONAL_VERSION = 1.5;
const STORED_VERSION = 3;

describe("boardMapper kit version", () => {
    const row = (kitVersion: unknown) => ({
        id: "b",
        config,
        ...(kitVersion === undefined ? {} : { kitVersion }),
    });

    it.each([
        [undefined, null],
        [0, null],
        [FRACTIONAL_VERSION, null],
        ["2", null],
        [STORED_VERSION, STORED_VERSION],
    ])("reads %j as %j", (stored, expected) => {
        expect(boardMapper.toDTO(row(stored)).kitVersion).toBe(expected);
    });

    it("persists the version", () => {
        expect(
            boardMapper.toPersistence({ kitVersion: STORED_VERSION })
        ).toEqual({
            kitVersion: STORED_VERSION,
        });
    });
});

describe("boardMapper discovery settings", () => {
    it("turns web search on for a board written before the setting", () => {
        expect(toDiscoverySettings(undefined)).toEqual({ webSearch: true });
        expect(toDiscoverySettings({})).toEqual({ webSearch: true });
    });

    it("keeps web search off once the owner turned it off", () => {
        expect(toDiscoverySettings({ webSearch: false })).toEqual({
            webSearch: false,
        });
    });
});

describe("toBoardSyncState clockMovedAt", () => {
    it("is null on a board whose clock never moved", () => {
        expect(toBoardSyncState({}).clockMovedAt).toBeNull();
    });

    it("turns the stored Timestamp into a Date", () => {
        const at = new Date(CREATED);

        expect(
            toBoardSyncState({ clockMovedAt: Timestamp.fromDate(at) })
                .clockMovedAt
        ).toEqual(at);
    });
});

describe("boardMapper flow settings", () => {
    it("applies the board's overrides over board.yml and says where each value comes from", () => {
        const dto = boardMapper.toDTO({
            id: "b",
            config,
            flowSettings: { maxStageRetries: 0, autoResolveConflicts: null },
        });

        expect(dto.flowSettings).toEqual({
            maxStageRetries: { value: 0, source: "board", yml: 2 },
            autoResolveConflicts: { value: true, source: "yml", yml: true },
        });
    });

    it("reads a value outside the schema as no override", () => {
        expect(
            toFlowOverrides({ maxStageRetries: 9, autoResolveConflicts: "yes" })
        ).toEqual({ maxStageRetries: null, autoResolveConflicts: null });
        expect(toFlowOverrides(undefined)).toEqual({
            maxStageRetries: null,
            autoResolveConflicts: null,
        });
    });

    it("falls back to the defaults when the stored config has no limits", () => {
        expect(boardMapper.toDTO({ id: "b" }).flowSettings).toEqual({
            maxStageRetries: { value: 2, source: "yml", yml: 2 },
            autoResolveConflicts: {
                value: false,
                source: "yml",
                yml: false,
            },
        });
    });
});

describe("toColumnColors", () => {
    it("keeps columns board.yml declares and drops stale ids and unknown colors", () => {
        expect(
            toColumnColors(
                {
                    drafts: "amber",
                    done: "red",
                    "stage:removed": "blue",
                },
                config
            )
        ).toEqual({ drafts: "amber" });
    });

    it("reads an absent value as no colors", () => {
        expect(toColumnColors(undefined, config)).toEqual({});
    });
});

describe("toCycleSchedule", () => {
    const now = new Date("2026-12-08T22:40:00.000Z");
    const stored = {
        enabled: true,
        time: "22:00",
        // biome-ignore lint/style/noMagicNumbers: weekdays are the fixture of these cases
        days: [1, 2, 3, 4, 5],
        specCount: 3,
        timeZone: "America/Sao_Paulo",
        options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
        owner: { userId: "u1", login: "octocat", githubId: "7" },
        armedAt: Timestamp.fromDate(now),
        disabledReason: null,
        lastRun: null,
        updatedAt: Timestamp.fromDate(now),
    };

    it.each([
        ["missing", undefined],
        ["not an object", "on"],
        ["with a bad time", { ...stored, time: "25:00" }],
        ["without armedAt", { ...stored, armedAt: undefined }],
    ])("reads %s as no schedule", (_label, value) => {
        expect(toCycleSchedule(value, now)).toBeNull();
    });

    it("reads a stored schedule with the next run and the owner without the GitHub id", () => {
        expect(toCycleSchedule(stored, now)).toMatchObject({
            enabled: true,
            ownerUserId: "u1",
            ownerLogin: "octocat",
            armedAt: now.toISOString(),
            lastRun: null,
            nextRunAt: "2026-12-09T01:00:00.000Z",
        });
    });

    it("has no next run while off and normalizes the last run", () => {
        const schedule = toCycleSchedule(
            {
                ...stored,
                enabled: false,
                lastRun: {
                    slot: Timestamp.fromDate(now),
                    outcome: "refused",
                    code: "RUN_EXECUTOR_UNAVAILABLE",
                    at: Timestamp.fromDate(now),
                },
            },
            now
        );
        expect(schedule?.nextRunAt).toBeNull();
        expect(schedule?.lastRun).toEqual({
            slot: now.toISOString(),
            outcome: "refused",
            code: "RUN_EXECUTOR_UNAVAILABLE",
            cycleId: null,
            at: now.toISOString(),
        });
    });
});

describe("toBoardSyncState releaseQueue", () => {
    it.each([
        ["missing", undefined],
        ["not an object", "x"],
        ["with no slug", { slugs: [] }],
        ["with slugs of another type", { slugs: [1, ""] }],
    ])("reads %s as no queue", (_label, releaseQueue) => {
        expect(toBoardSyncState({ releaseQueue }).releaseQueue).toBeNull();
    });

    it("reads the queue and tells when it is due", () => {
        const queue = toBoardSyncState({
            releaseQueue: {
                slugs: ["a"],
                attempts: 1,
                leaseUntil: null,
                nextAttemptAt: Timestamp.fromDate(new Date(CREATED)),
            },
        }).releaseQueue;

        expect(queue).toEqual({
            slugs: ["a"],
            attempts: 1,
            leaseUntil: null,
            nextAttemptAt: new Date(CREATED),
        });
        expect(isReleaseDue(queue, new Date(CREATED))).toBe(true);
        expect(isReleaseDue(queue, new Date(Date.parse(CREATED) - 1))).toBe(
            false
        );
    });
});
