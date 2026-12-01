import {
    RUN_KINDS as BOARD_RUN_KINDS,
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
            kinds: [...BOARD_RUN_KINDS],
        });
        expect(claimRequest(null)).toEqual({ kinds: [...BOARD_RUN_KINDS] });
    });

    it("cuts a version longer than the board accepts instead of having the claim refused", () => {
        const version = `3915bac+local (${"a".repeat(MAX_VERSION_LENGTH)}) · instalado em 2026-12-01T02:03:48.288Z`;
        const body = claimRequest(version);
        expect(() => runnerClaimSchema.parse(body)).not.toThrow();
        expect(body.version).toBe(version.slice(0, MAX_VERSION_LENGTH).trim());
    });
});

describe("createRunnerApi", () => {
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
            "abc1234"
        );
        await api.claim();
        await api.claim();

        expect(bodies).toEqual([
            { version: "abc1234", kinds: ["card", "discovery"] },
            { version: "abc1234", kinds: ["card", "discovery"] },
        ]);
    });
});
