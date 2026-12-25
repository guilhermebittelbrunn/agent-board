import type { CardPullRequest, DeliveryRevert } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubPullRequest } from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import {
    deliveryRevertDocument,
    pullRequestDocument,
} from "@/(shared)/mappers/card.mapper";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const { cardStore, appendMock, github } = vi.hoisted(() => ({
    cardStore: { current: null as FakeCardRepository | null },
    appendMock: vi.fn(),
    github: {
        getPullRequest: vi.fn(),
        findOpenPullRequest: vi.fn(),
        revertPullRequest: vi.fn(),
    },
}));

vi.mock("@/env", () => ({ env: {} }));

vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => github,
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (
                    cardStore.current?.repository as unknown as Record<
                        string,
                        unknown
                    >
                )[property],
        }
    ),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        appendAgentEvent: (...args: unknown[]) => appendMock(...args),
    },
}));

const { requestDeliveryRevert } = await import(
    "@/(shared)/lib/pull-request/delivery-revert"
);

const BOARD_ID = "agent-board-demo--sample-app";
const NOW = new Date("2026-12-24T12:00:00.000Z");
const BEFORE = "2026-12-24T11:00:00.000Z";
const SLUG = "search-cards";
const BY = { userId: "p-op", login: "ana" };
const board = {
    id: BOARD_ID,
    config: { stages: [] },
    repository: { installationId: 1, owner: "acme", name: "app" },
} as unknown as Parameters<typeof requestDeliveryRevert>[0]["board"];

const delivery: CardPullRequest = {
    number: 12,
    url: "https://github.com/acme/app/pull/12",
    title: "Busca",
    draft: false,
    state: "merged",
    headRef: "feat/search-cards",
    baseRef: "main",
    headSha: "sha-1",
    commits: 1,
    openedAt: BEFORE,
    openedByBoard: true,
    dispatchAs: BY,
    closedAt: BEFORE,
    closedByLogin: "ana",
    nodeId: "PR_node",
    mergeability: "unknown",
    behindBy: null,
    checks: [],
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
};

const revertRemote: GithubPullRequest = {
    number: 15,
    url: "https://github.com/acme/app/pull/15",
    title: 'Revert "Busca"',
    draft: false,
    headRef: "revert-12-feat/search-cards",
    baseRef: "main",
    headSha: "sha-9",
    commits: 1,
    nodeId: "PR_revert",
    state: "open",
    closedAt: null,
    closedByLogin: null,
    mergeable: null,
    mergeableState: null,
    mergeCommitSha: null,
};

const failed: DeliveryRevert = {
    deliveryNumber: 12,
    requestedBy: BY,
    requestedAt: BEFORE,
    reason: null,
    pullRequest: null,
    error: { code: "GITHUB_UNAVAILABLE", at: BEFORE },
};

let cards: FakeCardRepository;

const seed = (
    pullRequest: CardPullRequest = delivery,
    revert: DeliveryRevert | null = null
) =>
    cards.seed(BOARD_ID, SLUG, {
        lane: "done",
        pullRequest: pullRequestDocument(pullRequest),
        deliveryRevert: revert && deliveryRevertDocument(revert),
    });

const ask = (reason?: string) =>
    requestDeliveryRevert({ board, slug: SLUG, reason, by: BY, now: NOW });

const stored = async () =>
    (await cards.repository.findBySlug(BOARD_ID, SLUG))?.deliveryRevert;

beforeEach(() => {
    cards = createFakeCardRepository();
    cardStore.current = cards;
    for (const mock of [appendMock, ...Object.values(github)]) {
        mock.mockReset();
    }
    github.revertPullRequest.mockResolvedValue(revertRemote);
    github.findOpenPullRequest.mockResolvedValue(null);
});

describe("requestDeliveryRevert", () => {
    it("opens the pull request with the reason in its body and writes the timeline", async () => {
        seed();

        await ask("Quebrou o login.");

        expect(github.revertPullRequest.mock.calls[0][1]).toEqual({
            nodeId: "PR_node",
            body: "Reverte a PR #12.\n\nMotivo: Quebrou o login.\n\nPedido por @ana no agent-board.",
        });
        expect(github.findOpenPullRequest).not.toHaveBeenCalled();
        expect((await stored())?.pullRequest?.number).toBe(revertRemote.number);
        expect(appendMock.mock.calls[0][1].markdown).toBe(
            "@ana pediu o revert da PR #12. PR #15 aberta contra main. Motivo: Quebrou o login."
        );
    });

    it("calls GitHub once when two requests arrive together", async () => {
        seed();

        const results = await Promise.all([ask(), ask()]);

        expect(github.revertPullRequest).toHaveBeenCalledTimes(1);
        expect(results[1]).toMatchObject({
            ok: false,
            code: "DELIVERY_REVERT_IN_PROGRESS",
        });
    });

    it("reads the node id from GitHub for a card written without it", async () => {
        seed({ ...delivery, nodeId: null });
        github.getPullRequest.mockResolvedValue({ nodeId: "PR_read" });

        await ask();

        expect(github.revertPullRequest.mock.calls[0][1].nodeId).toBe(
            "PR_read"
        );
    });

    it("adopts the pull request a failed request left behind", async () => {
        seed(delivery, failed);
        github.findOpenPullRequest.mockResolvedValue(revertRemote);

        await ask();

        expect(github.findOpenPullRequest.mock.calls[0][1]).toBe(
            "revert-12-feat/search-cards"
        );
        expect(github.revertPullRequest).not.toHaveBeenCalled();
        expect((await stored())?.pullRequest?.number).toBe(revertRemote.number);
    });

    it("ignores a branch of that name opened against another base", async () => {
        seed(delivery, failed);
        github.findOpenPullRequest.mockResolvedValue({
            ...revertRemote,
            baseRef: "release",
        });

        await ask();

        expect(github.revertPullRequest).toHaveBeenCalledTimes(1);
    });

    const revertPullRequest = (
        state: CardPullRequest["state"]
    ): CardPullRequest => ({ ...delivery, number: 14, state });

    it("opens a new pull request after the previous revert was closed", async () => {
        seed(delivery, {
            ...failed,
            error: null,
            pullRequest: revertPullRequest("closed"),
        });

        await ask();

        expect(github.findOpenPullRequest).not.toHaveBeenCalled();
        expect(github.revertPullRequest).toHaveBeenCalledTimes(1);
        expect((await stored())?.pullRequest).toMatchObject({
            number: revertRemote.number,
            state: "open",
        });
    });

    it("looks for the pull request first once a reservation expired", async () => {
        seed(delivery, { ...failed, error: null });
        github.findOpenPullRequest.mockResolvedValue(revertRemote);

        await ask();

        expect(github.findOpenPullRequest).toHaveBeenCalledTimes(1);
        expect(github.revertPullRequest).not.toHaveBeenCalled();
        expect((await stored())?.pullRequest?.number).toBe(revertRemote.number);
    });

    it("answers not found for a slug the board does not have", async () => {
        const result = await ask();

        expect(result).toMatchObject({ ok: false, code: "CARD_NOT_FOUND" });
        expect(github.revertPullRequest).not.toHaveBeenCalled();
    });

    it("keeps the failure on the card and on the timeline", async () => {
        seed();
        github.revertPullRequest.mockRejectedValue(
            new GithubApiError("unprocessable")
        );

        const result = await ask();

        expect(result).toMatchObject({
            ok: false,
            code: "DELIVERY_REVERT_REJECTED",
        });
        expect(await stored()).toMatchObject({
            pullRequest: null,
            error: { code: "DELIVERY_REVERT_REJECTED" },
        });
        expect(appendMock).toHaveBeenCalledTimes(1);
    });
});
