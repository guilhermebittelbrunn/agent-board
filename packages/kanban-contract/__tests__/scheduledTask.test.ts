import { describe, expect, it } from "vitest";
import type { StageDispatch } from "../src/run";
import {
    buildScheduledTaskFireText,
    SCHEDULED_TASK_PROMPT,
} from "../src/scheduledTask";

const dispatch = {
    runId: "r1",
    kind: "card",
    boardId: "b1",
    cardId: "c1",
    slug: "theme-toggle",
    stageKey: "develop",
    command: "/develop",
    agent: null,
    model: "sonnet",
    effort: "high",
    maxTurns: 40,
    branch: "feat/theme-toggle",
    baseBranch: "main",
    repository: { owner: "acme", name: "shop" },
    triggeredBy: { userId: "u1", login: "ana" },
    cycleId: null,
    discoveryId: null,
    spec: "never sent",
    comments: ["never sent"],
} as StageDispatch;

const extra = { apiUrl: "https://api.example.dev", runToken: "kbr_r1_secret" };

describe("buildScheduledTaskFireText for a discovery", () => {
    it("sends the discovery id as cardId with an empty slug, and keeps version 1", () => {
        const parsed = JSON.parse(
            buildScheduledTaskFireText(
                {
                    ...dispatch,
                    kind: "discovery",
                    cardId: "",
                    slug: "ignored",
                    discoveryId: "d1",
                },
                extra
            )
        );
        expect(parsed).toMatchObject({ cardId: "d1", slug: "", v: 1 });
    });

    it("leaves a card run as it was", () => {
        expect(
            JSON.parse(buildScheduledTaskFireText(dispatch, extra))
        ).toMatchObject({ cardId: "c1", slug: "theme-toggle" });
    });
});

describe("buildScheduledTaskFireText", () => {
    it("carries exactly the expected keys, in order, and nothing from the card", () => {
        const text = buildScheduledTaskFireText(dispatch, extra);

        expect(Object.keys(JSON.parse(text))).toEqual([
            "v",
            "apiUrl",
            "runToken",
            "cardId",
            "slug",
            "stage",
            "command",
            "branch",
            "baseBranch",
            "model",
            "effort",
            "cycleId",
        ]);
        expect(text).not.toContain("never sent");
    });

    it("maps the dispatch and keeps a missing cycle as null", () => {
        expect(JSON.parse(buildScheduledTaskFireText(dispatch, extra))).toEqual(
            {
                v: 1,
                apiUrl: "https://api.example.dev",
                runToken: "kbr_r1_secret",
                cardId: "c1",
                slug: "theme-toggle",
                stage: "develop",
                command: "/develop",
                branch: "feat/theme-toggle",
                baseBranch: "main",
                model: "sonnet",
                effort: "high",
                cycleId: null,
            }
        );
    });

    it("passes the cycle id through", () => {
        const text = buildScheduledTaskFireText(
            { ...dispatch, cycleId: "cy1" },
            extra
        );
        expect(JSON.parse(text).cycleId).toBe("cy1");
    });
});

describe("SCHEDULED_TASK_PROMPT", () => {
    it("lists every field the session may read", () => {
        for (const field of [
            "apiUrl",
            "runToken",
            "cardId",
            "slug",
            "stage",
            "command",
            "branch",
            "baseBranch",
            "model",
            "effort",
            "cycleId",
        ]) {
            expect(SCHEDULED_TASK_PROMPT).toContain(field);
        }
    });
});
