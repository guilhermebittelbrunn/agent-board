/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import {
    RUN_KINDS as BOARD_RUN_KINDS,
    RUNNER_MAX_SLOTS,
    type RunnerHealth,
    runnerClaimSchema,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    claimRequest,
    createRunnerApi,
    MAX_VERSION_LENGTH,
} from "../src/api.ts";

describe("claimRequest", () => {
    it("tells the board every run kind this runner knows, and its version when it has one", () => {
        expect(claimRequest("abc1234")).toEqual({
            version: "abc1234",
            kinds: BOARD_RUN_KINDS.filter((kind) => kind !== "cycle"),
            slots: 1,
            verifies: true,
            liveMessages: true,
        });
        expect(claimRequest(null)).toEqual({
            kinds: BOARD_RUN_KINDS.filter((kind) => kind !== "cycle"),
            slots: 1,
            verifies: true,
            liveMessages: true,
        });
    });

    it("tells the board how many slots the runner has", () => {
        const slots = RUNNER_MAX_SLOTS - 1;
        expect(claimRequest(null, null, slots).slots).toBe(slots);
        expect(
            runnerClaimSchema.parse(claimRequest(null, null, RUNNER_MAX_SLOTS))
                .slots
        ).toBe(RUNNER_MAX_SLOTS);
    });

    it("cuts a version longer than the board accepts instead of having the claim refused", () => {
        const version = `3915bac+local (${"a".repeat(MAX_VERSION_LENGTH)}) · instalado em 2026-12-01T02:03:48.288Z`;
        const body = claimRequest(version);
        expect(() => runnerClaimSchema.parse(body)).not.toThrow();
        expect(body.version).toBe(version.slice(0, MAX_VERSION_LENGTH).trim());
    });
});

const readyHealth = (): RunnerHealth => ({
    claude: { installed: true, version: "2.1.321 (Claude Code)" },
    login: { status: "valid", kind: "long_lived_token", expiresAt: null },
    git: { installed: true, version: "git version 2.47.1" },
    gh: { installed: true, authenticated: true },
    node: { version: "v22.12.0" },
});

describe("claimRequest health", () => {
    it("carries the health report when there is one and omits it otherwise", () => {
        const health = readyHealth();
        expect(claimRequest("abc1234", health).health).toEqual(health);
        expect(claimRequest("abc1234", null)).not.toHaveProperty("health");
        expect(
            runnerClaimSchema.parse(claimRequest(null, health)).health
        ).toEqual(health);
    });
});

describe("createRunnerApi", () => {
    it("sends the health the monitor holds at the moment of each claim", async () => {
        const bodies: Record<string, unknown>[] = [];
        const fakeFetch = ((_url: string, init?: RequestInit) => {
            bodies.push(JSON.parse(String(init?.body)));
            return Promise.resolve(
                new Response(JSON.stringify({ data: { job: null } }), {
                    status: 200,
                })
            );
        }) as typeof fetch;
        let current: RunnerHealth | null = null;
        const api = createRunnerApi(
            "http://localhost:3002",
            "kbl_token",
            fakeFetch,
            { version: null, health: () => current }
        );
        await api.claim();
        current = readyHealth();
        await api.claim();

        expect(bodies[0]).not.toHaveProperty("health");
        expect(bodies[1]?.health).toEqual(readyHealth());
    });

    it("sends the version and kinds on every claim", async () => {
        const bodies: unknown[] = [];
        const fakeFetch = ((_url: string, init?: RequestInit) => {
            bodies.push(JSON.parse(String(init?.body)));
            return Promise.resolve(
                new Response(JSON.stringify({ data: { job: null } }), {
                    status: 200,
                })
            );
        }) as typeof fetch;

        const api = createRunnerApi(
            "http://localhost:3002",
            "kbl_token",
            fakeFetch,
            { version: "abc1234", health: () => null }
        );
        await api.claim();
        await api.claim();

        expect(bodies).toEqual([
            {
                version: "abc1234",
                kinds: ["card", "discovery", "audit", "setup"],
                slots: 1,
                verifies: true,
                liveMessages: true,
            },
            {
                version: "abc1234",
                kinds: ["card", "discovery", "audit", "setup"],
                slots: 1,
                verifies: true,
                liveMessages: true,
            },
        ]);
    });

    it("sends the slots the runner was started with", async () => {
        const bodies: unknown[] = [];
        const fakeFetch = ((_url: string, init?: RequestInit) => {
            bodies.push(JSON.parse(String(init?.body)));
            return Promise.resolve(
                new Response(JSON.stringify({ data: { job: null } }), {
                    status: 200,
                })
            );
        }) as typeof fetch;

        const api = createRunnerApi(
            "http://localhost:3002",
            "kbl_token",
            fakeFetch,
            { version: null, health: () => null, slots: 3 }
        );
        await api.claim();

        expect(bodies[0]).toMatchObject({ slots: 3 });
    });
});

describe("createRunnerApi heartbeat", () => {
    it("sends the session only when there is a batch", async () => {
        const bodies: unknown[] = [];
        const fakeFetch = ((_url: string, init?: RequestInit) => {
            bodies.push(JSON.parse(String(init?.body)));
            return Promise.resolve(
                new Response(
                    JSON.stringify({ data: { active: true, sessionSeq: 1 } }),
                    { status: 200 }
                )
            );
        }) as typeof fetch;
        const api = createRunnerApi(
            "http://localhost:3002",
            "kbl_token",
            fakeFetch,
            { version: null, health: () => null }
        );
        const batch = {
            events: [
                {
                    seq: 1,
                    at: "2026-12-03T13:20:05.120Z",
                    kind: "text" as const,
                    text: "ok",
                },
            ],
        };

        await api.heartbeat("run1", { turns: 0 });
        await api.heartbeat("run1", { turns: 1, session: null });
        const answer = await api.heartbeat("run1", {
            turns: 2,
            session: batch,
        });

        expect(bodies).toEqual([
            { turns: 0 },
            { turns: 1 },
            { turns: 2, session: batch },
        ]);
        expect(answer.sessionSeq).toBe(1);
    });
});

describe("createRunnerApi heartbeat deliveries", () => {
    it("sends the confirmed comment ids only when there are some", async () => {
        const bodies: unknown[] = [];
        const fakeFetch = ((_url: string, init?: RequestInit) => {
            bodies.push(JSON.parse(String(init?.body)));
            return Promise.resolve(
                new Response(JSON.stringify({ data: { active: true } }), {
                    status: 200,
                })
            );
        }) as typeof fetch;
        const api = createRunnerApi(
            "http://localhost:3002",
            "kbl_token",
            fakeFetch,
            { version: null, health: () => null }
        );

        await api.heartbeat("run1", { turns: 1, delivered: [] });
        await api.heartbeat("run1", { turns: 2, delivered: ["ev1"] });

        expect(bodies).toEqual([
            { turns: 1 },
            { turns: 2, delivered: ["ev1"] },
        ]);
    });
});

describe("createRunnerApi heartbeat denials", () => {
    it("sends the denial count only above zero", async () => {
        const bodies: unknown[] = [];
        const fakeFetch = ((_url: string, init?: RequestInit) => {
            bodies.push(JSON.parse(String(init?.body)));
            return Promise.resolve(
                new Response(JSON.stringify({ data: { active: true } }), {
                    status: 200,
                })
            );
        }) as typeof fetch;
        const api = createRunnerApi(
            "http://localhost:3002",
            "kbl_token",
            fakeFetch,
            { version: null, health: () => null }
        );

        await api.heartbeat("run1", { turns: 1, permissionDenials: 0 });
        await api.heartbeat("run1", { turns: 2, permissionDenials: 3 });

        expect(bodies).toEqual([
            { turns: 1 },
            { turns: 2, permissionDenials: 3 },
        ]);
    });
});
