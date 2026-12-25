import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { isValidWebhookSignature } from "@/(shared)/lib/github/github-webhook-signature";
import {
    buildWebhook,
    signWebhook,
    WEBHOOK_EVENTS,
} from "../scripts/githubWebhookPayload.mjs";

vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {
        findById: vi.fn(() => Promise.resolve(null)),
        deleteForRepository: vi.fn(() => Promise.resolve()),
        save: vi.fn(() => Promise.resolve()),
    },
}));

vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
    notifyPullRequestReviewed: vi.fn(),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({}));
vi.mock("@/(shared)/lib/pull-request/pull-request-checks", () => ({
    fixChecksAutomatically: vi.fn(),
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {},
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {},
}));

const { parsePullRequestWebhook } = await import(
    "@/(shared)/lib/pull-request/pull-request-webhook"
);

const NOW = new Date("2026-11-27T10:00:00.000Z");
const input = {
    fullName: "agent-board-demo/sample-app",
    pullRequest: {
        number: 12,
        title: "Busca",
        draft: true,
        commits: 3,
        headRef: "feat/search-cards",
        headSha: "sha-1",
    },
    login: "qa-pr-flow",
    app: "github-actions",
};

describe("github-webhook script payloads", () => {
    it.each(WEBHOOK_EVENTS)("builds %s in the shape the API reads", (kind) => {
        const { event, body } = buildWebhook(kind, input) as {
            event: string;
            body: unknown;
        };

        const parsed = parsePullRequestWebhook(event, body, NOW);

        expect(parsed).not.toBe("invalid");
        expect(parsed).toMatchObject({
            repositoryFullName: input.fullName,
            installationId: 1,
            numbers: kind.startsWith("preview-")
                ? []
                : [input.pullRequest.number],
        });
    });

    it("sends a preview for the head of the stored pull request", () => {
        const { event, body } = buildWebhook("preview-success", input) as {
            event: string;
            body: unknown;
        };

        expect(parsePullRequestWebhook(event, body, NOW)).toMatchObject({
            headSha: input.pullRequest.headSha,
            event: {
                kind: "deployment_status",
                state: "success",
                url: "https://github-actions-preview.example.com/",
            },
        });
    });

    it("dismisses the review stored for the login, and repeats one by id", () => {
        const reviewIdOf = (kind: string, options = {}) => {
            const { event, body } = buildWebhook(kind, {
                ...input,
                pullRequest: {
                    ...input.pullRequest,
                    reviews: [{ login: input.login, reviewId: 41 }],
                },
                ...options,
            }) as { event: string; body: unknown };
            return parsePullRequestWebhook(event, body, NOW);
        };

        expect(reviewIdOf("review-dismissed")).toMatchObject({
            event: { kind: "review_dismissed", reviewId: 41 },
        });
        expect(
            reviewIdOf("review-approved", { reviewId: 7, bot: true })
        ).toMatchObject({ event: { reviewId: 7, byBot: true } });
    });

    it("signs like GitHub", () => {
        const body = JSON.stringify({ zen: "x" });

        expect(
            isValidWebhookSignature(
                Buffer.from(body),
                signWebhook(body, "secret"),
                "secret"
            )
        ).toBe(true);
    });

    it("refuses to run outside the emulators", () => {
        const result = spawnSync(
            process.execPath,
            [
                join(__dirname, "../scripts/github-webhook.mjs"),
                "board",
                "slug",
                "merged",
            ],
            {
                env: {
                    PATH: process.env.PATH ?? "",
                } as unknown as NodeJS.ProcessEnv,
                encoding: "utf8",
            }
        );

        expect(result.status).toBe(1);
        expect(result.stderr).toContain("Refusing to seed");
    });
});
