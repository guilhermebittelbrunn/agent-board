import {
    CHAT_WEBHOOK_EVENTS,
    type NotificationParamValue,
} from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    chatMessage,
    chatTestMessage,
} from "@/(shared)/lib/chat-webhook/chat-message";

const APP_URL = "https://app.example.test/";
const DISCORD_CONTENT_LIMIT = 2000;
const PLACEHOLDER = /\{\w+\}/;

const BOLD_LINE = /^\*\*.+\*\*$/;
/** Title, body and link. */
const LINES_WITH_LINK = 3;
const HUGE_LENGTH = 5000;
const BOARD_ID_LENGTH = 150;
const SLUG_LENGTH = 100;

const PARAMS: Record<string, NotificationParamValue> = {
    boardId: "acme--site",
    boardName: "agent-board",
    cardSlug: "login",
    cardTitle: "Login pelo GitHub",
    stageKey: "develop",
    stageTitle: "Desenvolvimento",
    toStageTitle: "Revisão",
    toLane: "stage",
    attempt: 2,
    maxAttempts: 3,
    prNumber: 42,
    checkName: "GitHub Actions",
    discoveryId: "d1",
    proposals: 5,
    cycleId: "c1",
    done: 2,
    total: 3,
    failed: false,
    reason: "owner_lost",
    ownerLogin: "octo",
    reviewerLogin: "qa_ana",
    reviewState: "approved",
};

const linkOf = (message: string) => message.split("\n")[2];

describe("chatMessage", () => {
    it.each(CHAT_WEBHOOK_EVENTS)(
        "fills every value of %s, as title, body and link",
        (type) => {
            const message = chatMessage({ type, params: PARAMS }, APP_URL);
            const lines = message.split("\n");

            expect(message).not.toMatch(PLACEHOLDER);
            expect(lines).toHaveLength(LINES_WITH_LINK);
            expect(lines[0]).toMatch(BOLD_LINE);
        }
    );

    it.each([
        ["waiting_input", "/boards/acme--site/cards/login"],
        ["cycle_finished", "/boards/acme--site/cycles/c1"],
        ["discovery_finished", "/boards/acme--site/discoveries/d1"],
        ["cycle_schedule_failed", "/boards/acme--site/settings"],
    ] as const)("links %s to %s", (type, path) => {
        const message = chatMessage({ type, params: PARAMS }, APP_URL);

        expect(linkOf(message)).toBe(`https://app.example.test/pt-br${path}`);
    });

    it("goes without the link when the API does not know the app address", () => {
        const message = chatMessage(
            { type: "waiting_input", params: PARAMS },
            undefined
        );

        expect(message.split("\n")).toHaveLength(2);
    });

    it("uses the failure wording of a cycle that failed", () => {
        const message = chatMessage(
            { type: "cycle_finished", params: { ...PARAMS, failed: true } },
            APP_URL
        );

        expect(message).toContain("parou com falha");
    });

    it.each([
        ["approved", "aprovou"],
        ["changes_requested", "pediu mudanças"],
    ])(
        "says what the review decided on %s, with the login escaped",
        (reviewState, verb) => {
            const message = chatMessage(
                { type: "pr_reviewed", params: { ...PARAMS, reviewState } },
                APP_URL
            );

            expect(message).toContain(`@qa\\_ana ${verb}`);
        }
    );

    it("sends markdown, links and mentions typed by a person as plain text", () => {
        const message = chatMessage(
            {
                type: "waiting_input",
                params: {
                    ...PARAMS,
                    cardTitle:
                        "@everyone @here\n[clique](https://x.test) **já** <@123>",
                },
            },
            APP_URL
        );

        expect(message).not.toContain("@everyone");
        expect(message).not.toContain("@here");
        expect(message).toContain("@\u200beveryone");
        expect(message).toContain("\\[clique\\](https://x.test)");
        expect(message).toContain("\\*\\*já\\*\\* \\<@123\\>");
        expect(message.split("\n")).toHaveLength(LINES_WITH_LINK);
    });

    it("breaks a mention written by the copy around a login named after one", () => {
        const message = chatMessage(
            {
                type: "cycle_schedule_failed",
                params: {
                    ...PARAMS,
                    reason: "owner_lost",
                    ownerLogin: "here",
                },
            },
            APP_URL
        );

        expect(message).toContain("@\u200bhere");
        expect(message).not.toContain("@here");
    });

    it("stays under the Discord limit with the longest values, all escaped", () => {
        const huge = "*".repeat(HUGE_LENGTH);
        const params = {
            ...PARAMS,
            boardName: huge,
            cardTitle: huge,
            stageTitle: huge,
            toStageTitle: huge,
            checkName: huge,
            ownerLogin: huge,
            boardId: "o".repeat(BOARD_ID_LENGTH),
            cardSlug: "s".repeat(SLUG_LENGTH),
        };

        for (const type of CHAT_WEBHOOK_EVENTS) {
            expect(
                chatMessage({ type, params }, APP_URL).length
            ).toBeLessThanOrEqual(DISCORD_CONTENT_LIMIT);
        }
    });

    it("writes the test message with the board name and its link", () => {
        const message = chatTestMessage(
            { id: "acme--site", name: "$& *site*" },
            APP_URL
        );

        expect(message).toContain("do board $& \\*site\\* chegam");
        expect(linkOf(message)).toBe(
            "https://app.example.test/pt-br/boards/acme--site"
        );
    });
});
