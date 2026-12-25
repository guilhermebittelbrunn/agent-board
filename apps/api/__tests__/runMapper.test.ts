/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { parseBoardConfig } from "@repo/kanban-contract";
import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { toStageSettings } from "@/(shared)/mappers/board.mapper";
import {
    newRunDocument,
    runMapper,
    toCardRunDTO,
    toRunDTO,
    toRunTokenState,
} from "@/(shared)/mappers/run.mapper";

const AT = "2026-11-26T10:00:00.000Z";
const at = () => Timestamp.fromDate(new Date(AT));
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;

const NEW_RUN = {
    kind: "card" as const,
    discoveryId: null,
    auditId: null,
    boardId: "b1",
    cardId: "b1__search-cards",
    slug: "search-cards",
    stageKey: "analyze",
    command: "/analyze",
    agent: null,
    model: "opus" as const,
    effort: "high" as const,
    maxTurns: 200,
    branch: "feat/search-cards",
    trigger: "drag" as const,
    triggeredBy: { userId: "p1", login: "octo" },
    cycleId: null,
    requestedExecutor: "auto" as const,
    modelOverride: null,
    verify: null,
};

describe("runMapper", () => {
    it("reads a new run as queued and live, with nothing finished", () => {
        const run = runMapper.toDTO({
            id: "r1",
            ...newRunDocument(NEW_RUN, new Date(AT)),
        });

        expect(run).toMatchObject({
            id: "r1",
            status: "queued",
            active: true,
            executor: null,
            outcome: null,
            endReason: null,
            stoppedBy: null,
            queuedAt: AT,
            startedAt: null,
            deadlineAt: null,
            finishedAt: null,
            sessionUrl: null,
            turns: null,
            lastHeartbeatAt: null,
            lastAction: null,
            runnerId: null,
            claimedAt: null,
            runnerFinishedAt: null,
        });
    });

    it("reads the last action, or null when it is missing or incomplete", () => {
        const base = { id: "r1", ...NEW_RUN, queuedAt: at(), createdAt: at() };
        const action = { name: "Bash", detail: "", subagent: true };

        expect(runMapper.toDTO({ ...base }).lastAction).toBeNull();
        expect(
            runMapper.toDTO({ ...base, lastAction: { name: "Bash" } })
                .lastAction
        ).toBeNull();
        expect(
            runMapper.toDTO({ ...base, lastAction: { ...action, at: at() } })
                .lastAction
        ).toEqual({ ...action, at: AT });
        expect(
            runMapper.toDTO({ ...base, lastAction: { ...action, at: AT } })
                .lastAction?.at
        ).toBe(AT);
    });

    it("reads a run stored before the runner name was kept as having no name", () => {
        const run = runMapper.toDTO({
            id: "r1",
            ...NEW_RUN,
            runnerId: "runnerA",
            queuedAt: at(),
            createdAt: at(),
            updatedAt: at(),
            deletedAt: null,
        });

        expect(run.runnerName).toBeNull();
        expect(
            runMapper.toDTO({
                id: "r1",
                ...NEW_RUN,
                runnerName: "macbook",
                queuedAt: at(),
                createdAt: at(),
                updatedAt: at(),
                deletedAt: null,
            }).runnerName
        ).toBe("macbook");
    });

    it("turns Firestore timestamps into ISO strings", () => {
        const run = runMapper.toDTO({
            id: "r1",
            ...NEW_RUN,
            executor: "fake",
            status: "finished",
            active: false,
            outcome: "needs_rework",
            endReason: "agent",
            queuedAt: at(),
            startedAt: at(),
            deadlineAt: at(),
            finishedAt: at(),
            lastHeartbeatAt: at(),
            createdAt: at(),
            updatedAt: at(),
            deletedAt: null,
        });

        expect(run).toMatchObject({
            executor: "fake",
            status: "finished",
            outcome: "needs_rework",
            startedAt: AT,
            deadlineAt: AT,
            finishedAt: AT,
            lastHeartbeatAt: AT,
        });
    });

    it("reads a run stored before the last heartbeat was recorded as never heard from", () => {
        const run = runMapper.toDTO({
            id: "r1",
            ...NEW_RUN,
            executor: "local",
            status: "running",
            active: true,
            runnerId: "runnerA",
            queuedAt: at(),
            claimedAt: at(),
            createdAt: at(),
            updatedAt: at(),
            deletedAt: null,
        });

        expect(run.lastHeartbeatAt).toBeNull();
    });

    it("reads a run dispatched to the cloud with its session link", () => {
        const run = runMapper.toDTO({
            id: "r1",
            ...NEW_RUN,
            executor: "cloud",
            status: "running",
            active: true,
            outcome: null,
            endReason: null,
            sessionUrl: "https://claude.ai/code/session_abc",
            queuedAt: at(),
            startedAt: at(),
            deadlineAt: at(),
            finishedAt: null,
            createdAt: at(),
            updatedAt: at(),
            deletedAt: null,
        });

        expect(run).toMatchObject({
            executor: "cloud",
            status: "running",
            sessionUrl: "https://claude.ai/code/session_abc",
        });
    });

    it.each(["cloud_unauthorized", "cloud_rate_limited"] as const)(
        "reads the %s end reason of a refused cloud dispatch",
        (endReason) => {
            const run = runMapper.toDTO({
                id: "r1",
                ...NEW_RUN,
                executor: "cloud",
                status: "finished",
                active: false,
                outcome: "failed",
                endReason,
                queuedAt: at(),
                startedAt: at(),
                deadlineAt: at(),
                finishedAt: at(),
                createdAt: at(),
                updatedAt: at(),
                deletedAt: null,
            });

            expect(run).toMatchObject({ executor: "cloud", endReason });
        }
    );

    it("reads a run stored before cycles existed as outside any cycle", () => {
        const { cycleId: _cycleId, ...old } = newRunDocument(
            NEW_RUN,
            new Date(AT)
        );
        expect(runMapper.toDTO({ id: "r1", ...old }).cycleId).toBeNull();
        expect(
            toRunDTO(
                runMapper.toDTO({
                    id: "r2",
                    ...newRunDocument(
                        { ...NEW_RUN, cycleId: "c1" },
                        new Date(AT)
                    ),
                })
            ).cycleId
        ).toBe("c1");
    });

    it("reads a run stored before discoveries existed as a card run", () => {
        const {
            kind: _kind,
            discoveryId: _discoveryId,
            ...old
        } = newRunDocument(NEW_RUN, new Date(AT));
        expect(runMapper.toDTO({ id: "r1", ...old })).toMatchObject({
            kind: "card",
            discoveryId: null,
            auditId: null,
        });
    });

    it("reads the discovery trigger as itself, not as a drag", () => {
        const run = runMapper.toDTO({
            id: "r1",
            ...newRunDocument(
                {
                    ...NEW_RUN,
                    kind: "discovery",
                    discoveryId: "d1",
                    cardId: "",
                    slug: "",
                    trigger: "discovery",
                },
                new Date(AT)
            ),
        });
        expect(run).toMatchObject({
            kind: "discovery",
            discoveryId: "d1",
            trigger: "discovery",
        });
    });

    it("keeps who triggered and who stopped out of the public run, except the login", () => {
        const dto = toRunDTO(
            runMapper.toDTO({
                id: "r1",
                ...newRunDocument(NEW_RUN, new Date(AT)),
            })
        );

        expect(dto.triggeredByLogin).toBe("octo");
        expect(dto).not.toHaveProperty("triggeredBy");
        expect(dto).not.toHaveProperty("stoppedBy");
        expect(dto).not.toHaveProperty("sessionUrl");
    });
});

describe("run requested executor", () => {
    it("reads a run without it as automatic and carries a stored one into both DTOs", () => {
        const { requestedExecutor: _omitted, ...document } = newRunDocument(
            NEW_RUN,
            new Date(AT)
        );
        const old = runMapper.toDTO({ id: "r1", ...document });
        expect(old.requestedExecutor).toBe("auto");

        const cloud = runMapper.toDTO({
            id: "r1",
            ...newRunDocument(
                { ...NEW_RUN, requestedExecutor: "cloud" },
                new Date(AT)
            ),
        });
        expect(toRunDTO(cloud).requestedExecutor).toBe("cloud");
        expect(toCardRunDTO(cloud, 1).requestedExecutor).toBe("cloud");
    });
});

describe("run model override", () => {
    const override = { model: "sonnet", effort: "max" } as const;

    it("reads a run without it, or with an invalid one, as null", () => {
        const { modelOverride: _omitted, ...document } = newRunDocument(
            NEW_RUN,
            new Date(AT)
        );

        expect(runMapper.toDTO({ id: "r1", ...document }).modelOverride).toBe(
            null
        );
        expect(
            runMapper.toDTO({
                id: "r1",
                ...document,
                modelOverride: { model: "gpt", effort: "max" },
            }).modelOverride
        ).toBe(null);
    });

    it("carries a stored override into both DTOs", () => {
        const record = runMapper.toDTO({
            id: "r1",
            ...newRunDocument(
                { ...NEW_RUN, modelOverride: override },
                new Date(AT)
            ),
        });

        expect(toRunDTO(record).modelOverride).toEqual(override);
        expect(toCardRunDTO(record, 1).modelOverride).toEqual(override);
    });
});

describe("run sandboxed", () => {
    it("starts unknown and keeps only a boolean the runner reported", () => {
        const fresh = runMapper.toDTO({
            id: "r1",
            ...newRunDocument(NEW_RUN, new Date(AT)),
        });
        expect(fresh.sandboxed).toBeNull();
        expect(toRunDTO(fresh).sandboxed).toBeNull();

        const stored = (sandboxed: unknown) =>
            runMapper.toDTO({
                id: "r1",
                ...newRunDocument(NEW_RUN, new Date(AT)),
                sandboxed,
            }).sandboxed;
        expect(stored(true)).toBe(true);
        expect(stored(false)).toBe(false);
        expect(stored("yes")).toBeNull();
        expect(stored(undefined)).toBeNull();
    });
});

describe("run cliError", () => {
    it("reads the kept code and null on a document without it", () => {
        const read = (extra: Record<string, unknown>) =>
            runMapper.toDTO({ id: "r1", ...extra }).cliError;

        expect(read({ cliError: "server_error" })).toBe("server_error");
        expect(read({})).toBeNull();
        expect(read({ cliError: 500 })).toBeNull();
    });
});

describe("permissionDenials", () => {
    const read = (permissionDenials?: unknown) =>
        runMapper.toDTO({
            id: "r1",
            ...newRunDocument(NEW_RUN, new Date(AT)),
            permissionDenials,
        });

    it("starts at 0, reads a missing field as 0 and keeps a number", () => {
        expect(newRunDocument(NEW_RUN, new Date(AT)).permissionDenials).toBe(0);
        expect(read(undefined).permissionDenials).toBe(0);
        expect(read("2").permissionDenials).toBe(0);
        expect(read(4).permissionDenials).toBe(4);
        expect(toCardRunDTO(read(4), 1).permissionDenials).toBe(4);
    });
});

describe("run agent token", () => {
    const SHA256_HEX_LENGTH = 64;
    const TOKEN_HASH = "f".repeat(SHA256_HEX_LENGTH);

    it("reads a run written before tokens existed as without one", () => {
        expect(toRunTokenState({ status: "running" })).toEqual({
            tokenHash: null,
            tokenExpiresAt: null,
        });
    });

    it("turns the expiry into ISO and keeps the hash out of the run and its DTO", () => {
        const row = {
            id: "r1",
            ...newRunDocument(NEW_RUN, new Date(AT)),
            tokenHash: TOKEN_HASH,
            tokenExpiresAt: at(),
        };

        expect(toRunTokenState(row)).toEqual({
            tokenHash: TOKEN_HASH,
            tokenExpiresAt: AT,
        });
        const run = runMapper.toDTO(row);
        expect(run).not.toHaveProperty("tokenHash");
        expect(JSON.stringify(toRunDTO(run))).not.toContain(TOKEN_HASH);
    });

    it("creates every run with no token", () => {
        expect(newRunDocument(NEW_RUN, new Date(AT))).toMatchObject({
            tokenHash: null,
            tokenExpiresAt: null,
        });
    });
});

describe("toStageSettings", () => {
    it("is empty when the board never chose anything", () => {
        expect(toStageSettings(undefined, config)).toEqual({});
    });

    it("drops stages that left board.yml and gates where the stage does not allow it", () => {
        expect(
            toStageSettings(
                {
                    analyze: { wipLimit: 2, approvalGate: true },
                    develop: { wipLimit: 0, approvalGate: true },
                    deploy: { wipLimit: 1, approvalGate: false },
                },
                config
            )
        ).toEqual({
            analyze: { wipLimit: 2, approvalGate: true },
            develop: { wipLimit: null, approvalGate: false },
        });
    });
});

describe("runMapper queueRank", () => {
    const row = {
        id: "r1",
        queuedAt: "2026-12-18T10:00:00.000Z",
        createdAt: "2026-12-18T10:00:00.000Z",
        updatedAt: "2026-12-18T10:00:00.000Z",
    };

    it("reads a number and falls back to null", () => {
        const rank = Date.parse(row.queuedAt);
        expect(runMapper.toDTO({ ...row, queueRank: rank }).queueRank).toBe(
            rank
        );
        expect(runMapper.toDTO(row).queueRank).toBeNull();
    });
});

describe("run verification", () => {
    it("reads an older document, or an invalid value, as null", () => {
        const {
            verify: _verify,
            verifyGate: _gate,
            verification: _measured,
            ...document
        } = newRunDocument(NEW_RUN, new Date(AT));

        for (const stored of [
            {},
            {
                verify: { command: "" },
                verifyGate: "maybe",
                verification: { status: "passed" },
            },
        ]) {
            expect(
                runMapper.toDTO({ id: "r1", ...document, ...stored })
            ).toMatchObject({
                verify: null,
                verifyGate: null,
                verification: null,
            });
        }
    });
});

describe("runMapper and live messages", () => {
    it("reads a run stored before them as taking none", () => {
        const stored = runMapper.toDTO({ id: "r1", queuedAt: new Date(0) });

        expect(stored).toMatchObject({
            acceptsMessages: false,
            pendingMessages: [],
        });
    });
});
