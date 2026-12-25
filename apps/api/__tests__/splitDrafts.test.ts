import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const { cardStore, splitDraftMock, triggerMock } = vi.hoisted(() => ({
    cardStore: { current: null as FakeCardRepository | null },
    splitDraftMock: vi.fn(),
    triggerMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        findById: (id: string) => cardStore.current?.repository.findById(id),
        isIdTaken: (id: string) => cardStore.current?.repository.isIdTaken(id),
        splitDraft: (...args: unknown[]) => splitDraftMock(...args),
    },
}));
vi.mock("@/(shared)/lib/storage", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));

const { createSplitDrafts } = await import("@/(shared)/lib/split-drafts");

const BOARD = {
    id: "b1",
    config: {
        baseBranch: "main",
        branchPattern: "feat/{slug}",
        protectedBranches: [],
        specAuthoring: { path: "specs/features/{slug}.md" },
        discard: { via: "pr" },
    },
    repository: { owner: "o", name: "n" },
    stageSettings: {},
} as unknown as Parameters<typeof createSplitDrafts>[0]["board"];
const GITHUB = {
    readFile: () => Promise.resolve(null),
} as unknown as GithubClient;

const part = (slug: string, dependsOn: string[] = []) => ({
    slug,
    title: `Title ${slug}`,
    summary: "summary",
    request: `Request ${slug}`,
    dependsOn,
    status: "pending",
    draftSlug: null,
});

const CREATE_ATTEMPTS = 3;
let cards: FakeCardRepository;

const create = async (slugs: string[]) => {
    const card = await cards.repository.findById("b1__big");
    if (card === null) {
        throw new Error("seed missing");
    }
    return createSplitDrafts({
        board: BOARD,
        card,
        runId: "r1",
        slugs,
        by: { userId: "u1", login: "octo" },
        github: GITHUB,
    });
};

const seedSplit = (
    parts: ReturnType<typeof part>[],
    extra: Record<string, unknown> = {}
) =>
    cards.seed("b1", "big", {
        lane: "drafts",
        stageKey: "spec",
        lastRun: {
            id: "r1",
            stageKey: "spec",
            status: "finished",
            outcome: "success",
        },
        split: { runId: "r1", parts, decidedAt: null, decidedBy: null },
        ...extra,
    });

beforeEach(() => {
    cards = createFakeCardRepository();
    cardStore.current = cards;
    splitDraftMock
        .mockReset()
        .mockImplementation((id, input) =>
            cards.repository.splitDraft(id, input)
        );
    triggerMock.mockReset().mockResolvedValue({ ok: true });
});

describe("createSplitDrafts", () => {
    it("picks other slugs when one is taken between the check and the write", async () => {
        seedSplit([part("link"), part("roles", ["link"])]);
        splitDraftMock.mockImplementationOnce(() => {
            cards.seed("b1", "link");
            return Promise.resolve({ ok: false, code: null });
        });

        const result = await create(["link", "roles"]);

        expect(splitDraftMock).toHaveBeenCalledTimes(2);
        expect(result.ok && result.drafts.map((draft) => draft.slug)).toEqual([
            "link-2",
            "roles",
        ]);
        expect(result.ok && result.drafts[1].request?.split?.dependsOn).toEqual(
            [{ slug: "link-2", title: "Title link" }]
        );
    });

    it("never gives two parts of one batch the same slug", async () => {
        seedSplit([part("link"), part("link-2", ["link"])]);
        cards.seed("b1", "link");

        const result = await create(["link", "link-2"]);

        expect(result.ok && result.drafts.map((draft) => draft.slug)).toEqual([
            "link-2",
            "link-2-2",
        ]);
    });

    it("gives up after three collisions without queueing anything", async () => {
        seedSplit([part("link"), part("roles")]);
        splitDraftMock.mockResolvedValue({ ok: false, code: null });

        const result = await create(["link"]);

        expect(result).toMatchObject({
            ok: false,
            code: "SPEC_DRAFT_SLUG_UNAVAILABLE",
        });
        expect(splitDraftMock).toHaveBeenCalledTimes(CREATE_ATTEMPTS);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("refuses when no candidate of a part is free", async () => {
        seedSplit([part("link"), part("roles")]);
        for (const suffix of [
            "",
            "-2",
            "-3",
            "-4",
            "-5",
            "-6",
            "-7",
            "-8",
            "-9",
        ]) {
            cards.seed("b1", `link${suffix}`);
        }

        const result = await create(["link"]);

        expect(result).toMatchObject({
            ok: false,
            code: "SPEC_DRAFT_SLUG_UNAVAILABLE",
        });
        expect(splitDraftMock).not.toHaveBeenCalled();
    });

    it("gives every part the attachments of the original request", async () => {
        const attachment = {
            id: "a1",
            name: "conversa.png",
            contentType: "image/png",
            size: 2048,
            path: "attachments/u1/a1",
        };
        seedSplit([part("link"), part("roles")], {
            request: {
                text: "Pedido grande",
                attachments: [attachment],
                requestedBy: { userId: "u1", login: "octo" },
                requestedAt: new Date("2026-11-27T08:00:00.000Z"),
            },
        });

        const result = await create(["link", "roles"]);

        expect(
            result.ok &&
                result.drafts.map((draft) =>
                    draft.request?.attachments.map(({ id }) => id)
                )
        ).toEqual([["a1"], ["a1"]]);
    });

    it("queues only the writing of the parts, with no stage to record the discard", async () => {
        seedSplit([part("link"), part("roles")]);

        const result = await create(["link", "roles"]);

        expect(
            triggerMock.mock.calls.map(([call]) => [call.slug, call.stageKey])
        ).toEqual([
            ["link", "spec"],
            ["roles", "spec"],
        ]);
        expect(result.ok && result.card.discard?.pending).toBe(false);
    });

    it("counts a refused queue entry and still queues the others in order", async () => {
        seedSplit([part("link"), part("roles")]);
        triggerMock.mockResolvedValueOnce({ ok: false, code: "X" });

        const result = await create(["roles", "link"]);

        expect(result.ok && result.notQueued).toBe(1);
        expect(triggerMock.mock.calls.map(([call]) => call.slug)).toEqual([
            "link",
            "roles",
        ]);
    });
});
