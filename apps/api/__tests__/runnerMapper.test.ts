import { describe, expect, it } from "vitest";
import { runnerMapper, toRunnerDTO } from "@/(shared)/mappers/runner.mapper";
import { runFixture, runnerFixture } from "./runnerFixtures";

const MAX_PLUS_ONE = 5;
const FRACTION = 2.5;

const row = (extra: Record<string, unknown> = {}) => ({
    id: "r1",
    userId: "u1",
    name: "mac",
    lastSeenAt: new Date().toISOString(),
    ...extra,
});

describe("runnerMapper slots and current runs", () => {
    it("reads currentRunIds as a list", () => {
        expect(
            runnerMapper.toDTO(row({ currentRunIds: ["a", "b"], slots: 2 }))
        ).toMatchObject({ currentRunIds: ["a", "b"], slots: 2 });
    });

    it("turns the legacy single run into a list of one", () => {
        expect(
            runnerMapper.toDTO(row({ currentRunId: "a" })).currentRunIds
        ).toEqual(["a"]);
    });

    it("reads a runner with no run as an empty list", () => {
        expect(runnerMapper.toDTO(row()).currentRunIds).toEqual([]);
        expect(
            runnerMapper.toDTO(row({ currentRunId: null })).currentRunIds
        ).toEqual([]);
    });

    it("prefers the list over the legacy field when both exist", () => {
        expect(
            runnerMapper.toDTO(row({ currentRunId: "a", currentRunIds: [] }))
                .currentRunIds
        ).toEqual([]);
    });

    it.each([0, MAX_PLUS_ONE, FRACTION, "2", null, undefined])(
        "reads slots %s as one",
        (slots) => {
            expect(runnerMapper.toDTO(row({ slots })).slots).toBe(1);
        }
    );

    it("lists only the active runs in the DTO", () => {
        const dto = toRunnerDTO(
            runnerFixture({ slots: 2 }),
            [
                runFixture({ id: "a", active: true }),
                runFixture({ id: "b", active: false }),
            ],
            new Date(),
            new Map()
        );
        expect(dto.slots).toBe(2);
        expect(dto.currentRuns).toHaveLength(1);
    });

    it("fills the board name from the map and null when the board is missing", () => {
        const runs = [
            runFixture({ id: "a", boardId: "b1" }),
            runFixture({ id: "b", boardId: "b2" }),
        ];
        const dto = toRunnerDTO(
            runnerFixture({ slots: 2 }),
            runs,
            new Date(),
            new Map([["b1", "acme/app"]])
        );
        expect(dto.currentRuns.map((run) => run.boardName)).toEqual([
            "acme/app",
            null,
        ]);
    });
});
