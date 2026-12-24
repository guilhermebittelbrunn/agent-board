import { type BoardRole, canTriggerStages } from "@repo/kanban-contract";
import type { SplitDraftsResultDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import {
    createFakeCardEventRepository,
    type FakeCardEventRepository,
} from "./fakeCardEventRepository";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const {
    access,
    cardStore,
    eventStore,
    executorChoiceMock,
    githubMock,
    triggerMock,
} = vi.hoisted(() => ({
    access: { role: "operator" as string },
    cardStore: { current: null as FakeCardRepository | null },
    eventStore: { current: null as FakeCardEventRepository | null },
    executorChoiceMock: vi.fn(),
    githubMock: vi.fn(),
    triggerMock: vi.fn(),
}));

const BOARD_ID = "b1";
const SLUG = "big-request";

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            _capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (!canTriggerStages(access.role as BoardRole)) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: 403 }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: {
                    id: BOARD_ID,
                    config: {
                        baseBranch: "main",
                        branchPattern: "feat/{slug}",
                        protectedBranches: [],
                        specAuthoring: {
                            path: "specs/features/{slug}.md",
                            runners: ["local"],
                        },
                    },
                    repository: { owner: "o", name: "n" },
                    stageSettings: {},
                },
                profile: { id: "u1" },
                member: { login: "octo" },
            });
        },
}));

const proxyTo = (store: { current: { repository: object } | null }) =>
    new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (store.current?.repository as Record<string, unknown>)[
                    property
                ],
        }
    );

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        ...Object.fromEntries(
            ["findBySlug", "findById", "splitDraft"].map((method) => [
                method,
                (...args: unknown[]) =>
                    (
                        proxyTo(cardStore) as Record<
                            string,
                            (...values: unknown[]) => unknown
                        >
                    )[method](...args),
            ])
        ),
        isIdTaken: (id: string) =>
            Promise.resolve(cardStore.current?.documents.has(id) ?? false),
    },
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: proxyTo(eventStore),
}));
vi.mock("@/(shared)/repositories/board-activity.repository", () => ({
    boardActivityRepository: {},
}));
vi.mock("@/(shared)/lib/storage", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => executorChoiceMock(...args),
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => githubMock(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));

const { POST } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/split/route"
);

const split = (body: unknown, slug = SLUG) =>
    POST(
        new Request("http://localhost/x", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
        }) as unknown as NextRequest,
        { params: Promise.resolve({ id: BOARD_ID, slug }) }
    );
const errorCode = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

const part = (slug: string, dependsOn: string[] = []) => ({
    slug,
    title: `Title ${slug}`,
    summary: "summary",
    request: `Request ${slug}`,
    dependsOn,
    status: "pending",
    draftSlug: null,
});

let cards: FakeCardRepository;
let events: FakeCardEventRepository;

beforeEach(() => {
    access.role = "operator";
    executorChoiceMock.mockReset().mockResolvedValue({ ok: true });
    githubMock.mockReset().mockReturnValue({
        readFile: () => Promise.resolve(null),
    });
    triggerMock.mockReset().mockResolvedValue({ ok: true });
    cards = createFakeCardRepository();
    cardStore.current = cards;
    cards.seed(BOARD_ID, SLUG, {
        title: "Big request",
        lane: "drafts",
        stageKey: "spec",
        lastRun: {
            id: "r1",
            stageKey: "spec",
            status: "finished",
            outcome: "success",
        },
        split: {
            runId: "r1",
            parts: [
                part("invite-link"),
                part("roles", ["invite-link"]),
                part("audit", ["roles"]),
            ],
            decidedAt: null,
            decidedBy: null,
        },
    });
    // The suggested slug of the first part is already held by another card.
    cards.seed(BOARD_ID, "invite-link");
    events = createFakeCardEventRepository(cards);
    eventStore.current = events;
});

describe("POST /boards/[id]/cards/[slug]/split", () => {
    it("creates linked drafts with final slugs and discards the original", async () => {
        triggerMock.mockRejectedValueOnce(new Error("queue down"));

        const response = await split({
            runId: "r1",
            slugs: ["roles", "invite-link"],
        });

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const { data } = (await response.json()) as {
            data: SplitDraftsResultDTO;
        };
        expect(data.notQueued).toBe(1);
        expect(data.card.lane).toBe("discarded");
        expect(data.card.discard?.reason).toBe("Dividido em 2 tarefas");
        expect(
            data.card.split?.parts.map((item) => [item.status, item.draftSlug])
        ).toEqual([
            ["created", "invite-link-2"],
            ["created", "roles"],
            ["dismissed", null],
        ]);
        expect(data.card.split?.parts[0].request).toBeNull();
        expect(data.drafts.map((draft) => [draft.slug, draft.order])).toEqual([
            ["invite-link-2", 0],
            ["roles", 1],
        ]);
        expect(data.drafts[1].request?.text).toBe(
            "Title roles\n\nRequest roles"
        );
        expect(data.drafts[1].request?.split).toEqual({
            cardSlug: SLUG,
            cardTitle: "Big request",
            part: 2,
            total: 2,
            dependsOn: [{ slug: "invite-link-2", title: "Title invite-link" }],
            missing: [],
        });
    });

    it("records the unselected dependency and refuses a second click", async () => {
        const first = await split({ runId: "r1", slugs: ["audit"] });
        const { data } = (await first.json()) as { data: SplitDraftsResultDTO };

        expect(data.drafts[0].request?.split?.missing).toEqual(["Title roles"]);
        expect(
            await errorCode(await split({ runId: "r1", slugs: ["audit"] }))
        ).toBe("CARD_SPLIT_ALREADY_DECIDED");
    });

    it.each([
        [{ runId: "r0", slugs: ["audit"] }, "CARD_SPLIT_CHANGED"],
        [{ runId: "r1", slugs: ["unknown"] }, "CARD_SPLIT_CHANGED"],
        [{ runId: "r1", slugs: [] }, "VALIDATION_FAILED"],
        [{ runId: "r1", slugs: ["audit", "audit"] }, "VALIDATION_FAILED"],
    ])("refuses %o", async (body, code) => {
        expect(await errorCode(await split(body))).toBe(code);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("does not reach a card of another board through its slug", async () => {
        cards.seed("another-board", "foreign-request", {
            lane: "drafts",
            split: { runId: "r1", parts: [part("audit")] },
        });

        const response = await split(
            { runId: "r1", slugs: ["audit"] },
            "foreign-request"
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await errorCode(response)).toBe("CARD_NOT_FOUND");
        expect(cards.documents.has("b1__audit")).toBe(false);
    });

    it("keeps the split available when GitHub fails or the App is missing", async () => {
        githubMock.mockReturnValue({
            readFile: () => Promise.reject(new GithubApiError("rate_limited")),
        });
        const failed = await split({ runId: "r1", slugs: ["audit"] });
        expect(await errorCode(failed)).toBe("GITHUB_RATE_LIMITED");

        githubMock.mockReturnValue(null);
        expect((await split({ runId: "r1", slugs: ["audit"] })).ok).toBe(false);

        expect(cards.documents.has("b1__audit")).toBe(false);
        expect(cards.documents.get(`b1__${SLUG}`)?.lane).toBe("drafts");
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("changes nothing without an executor or below the trigger role", async () => {
        executorChoiceMock.mockResolvedValue({ ok: false });
        expect(
            await errorCode(await split({ runId: "r1", slugs: ["audit"] }))
        ).toBe("RUN_EXECUTOR_UNAVAILABLE");

        access.role = "viewer";
        expect((await split({ runId: "r1", slugs: ["audit"] })).status).toBe(
            HTTP_STATUS.FORBIDDEN
        );
        expect(cards.documents.has("b1__audit")).toBe(false);
    });
});
