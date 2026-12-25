import { STAGE_RESULT_LABEL_MAX } from "@repo/kanban-contract";
import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
    cardIdFor,
    cardMapper,
    deliveryRevertDocument,
    pullRequestDocument,
    splitDocument,
    toCardDTO,
} from "@/(shared)/mappers/card.mapper";

const AT = "2026-11-26T10:00:00.000Z";
const LONG_LABEL = 60;

describe("cardMapper", () => {
    it("turns Firestore timestamps into ISO strings", () => {
        const card = cardMapper.toDTO({
            id: cardIdFor("b", "search-cards"),
            boardId: "b",
            slug: "search-cards",
            title: "Busca",
            spec: {
                path: "specs/features/search-cards.md",
                sha: "abc",
                status: "approved",
            },
            ready: true,
            orphan: false,
            lane: "stage",
            stageKey: "analyze",
            state: "idle",
            reworkLoops: 0,
            order: 2,
            branch: "feat/search-cards",
            movedAt: Timestamp.fromDate(new Date(AT)),
            movedByUserId: "p1",
            syncedAt: Timestamp.fromDate(new Date(AT)),
            createdAt: Timestamp.fromDate(new Date(AT)),
            updatedAt: Timestamp.fromDate(new Date(AT)),
            deletedAt: null,
        });

        expect(card).toMatchObject({
            id: "b__search-cards",
            lane: "stage",
            stageKey: "analyze",
            movedAt: AT,
            syncedAt: AT,
            createdAt: AT,
            deletedAt: null,
        });
    });

    it("reads the retry counter, and 0 for a document written before it", () => {
        expect(
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                retries: 2,
            }).retries
        ).toBe(2);
        expect(
            cardMapper.toDTO({ id: "b__x", boardId: "b", slug: "x" }).retries
        ).toBe(0);
    });

    it("reads contendsOn and falls back to an empty list when it is absent or malformed", () => {
        const read = (spec: Record<string, unknown> | undefined) =>
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                spec,
            }).spec.contendsOn;

        expect(read({ contendsOn: ["x.ts", false, ""] })).toEqual(["x.ts"]);
        expect(read({ contendsOn: "x.ts" })).toEqual([]);
        expect(read({ path: "specs/features/x.md" })).toEqual([]);
        expect(read(undefined)).toEqual([]);
    });

    it("fills defaults for a document missing optional fields", () => {
        const card = cardMapper.toDTO({ id: "b__x", boardId: "b", slug: "x" });

        expect(card).toMatchObject({
            title: "x",
            ready: false,
            orphan: false,
            doneBySync: false,
            lane: "tasks",
            stageKey: null,
            state: "idle",
            reworkLoops: 0,
            retries: 0,
            order: 0,
            branch: null,
            activeRunId: null,
            lastRun: null,
            cycleId: null,
            movedAt: null,
            movedByUserId: null,
        });
    });

    it("reads the spec reader version, keeping it out of the DTO", () => {
        const old = cardMapper.toDTO({ id: "b__x", boardId: "b" });
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            specReadVersion: 1,
        });

        expect(old.specReadVersion).toBeNull();
        expect(card.specReadVersion).toBe(1);
        expect(toCardDTO(card)).not.toHaveProperty("specReadVersion");
        expect(cardMapper.toPersistence({ specReadVersion: 1 })).toEqual({
            specReadVersion: 1,
        });
    });

    it("reads doneBySync and persists it", () => {
        expect(
            cardMapper.toDTO({ id: "b__x", boardId: "b", doneBySync: true })
                .doneBySync
        ).toBe(true);
        expect(
            cardMapper.toPersistence({ doneBySync: true } as never)
        ).toMatchObject({ doneBySync: true });
    });

    it("reads the cycle a card runs in and persists it", () => {
        expect(
            cardMapper.toDTO({ id: "b__x", boardId: "b", cycleId: "c1" })
                .cycleId
        ).toBe("c1");
        expect(cardMapper.toPersistence({ cycleId: null })).toEqual({
            cycleId: null,
        });
    });

    it("reads an old document as a repository card with its spec on the base branch", () => {
        const card = cardMapper.toDTO({ id: "b__x", boardId: "b", slug: "x" });

        expect(card).toMatchObject({
            origin: "repository",
            request: null,
            specApproval: null,
            spec: { ref: null },
        });
    });

    it("reads the blockers and drops an entry it does not know", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            blockers: [
                {
                    reason: "frontmatter_invalid",
                    error: { code: "yaml_invalid", message: "bad", line: 3 },
                },
                { reason: "frontmatter_invalid", error: { code: "other" } },
                { reason: "status_blocked", status: "deferred" },
                { reason: "dependency_pending", slug: "a", status: "proposed" },
                { reason: "dependency_pending", slug: "b" },
                { reason: "dependency_missing", slug: "ghost" },
                { reason: "dependency_missing" },
                { reason: "made_up" },
                "text",
            ],
        });

        expect(card.blockers).toEqual([
            {
                reason: "frontmatter_invalid",
                error: { code: "yaml_invalid", message: "bad", line: 3 },
            },
            { reason: "status_blocked", status: "deferred" },
            { reason: "dependency_pending", slug: "a", status: "proposed" },
            { reason: "dependency_pending", slug: "b", status: null },
            { reason: "dependency_missing", slug: "ghost" },
        ]);
    });

    it("reads a document without blockers as an empty list and persists the key", () => {
        expect(cardMapper.toDTO({ id: "b__x", boardId: "b" }).blockers).toEqual(
            []
        );
        expect(cardMapper.toPersistence({ blockers: [] })).toEqual({
            blockers: [],
        });
    });

    it("reads the sha of the approval, empty for an approval saved before it", () => {
        const at = Timestamp.fromDate(new Date(AT));

        expect(
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                specApproval: { userId: "u", login: "octo", at, sha: "s1" },
            }).specApproval
        ).toEqual({ userId: "u", login: "octo", at: AT, sha: "s1" });
        expect(
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                specApproval: { userId: "u", login: "octo", at },
            }).specApproval?.sha
        ).toBe("");
    });

    it("reads the proposal a draft came from, and nothing when it is partial", () => {
        const withProposal = (proposal: unknown) =>
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                lane: "drafts",
                request: {
                    text: "t",
                    attachments: [],
                    requestedBy: { userId: "u1", login: "octo" },
                    requestedAt: AT,
                    proposal,
                },
            }).request?.proposal;

        expect(
            withProposal({ discoveryId: "d1", proposalId: "p1", refine: true })
        ).toEqual({ discoveryId: "d1", proposalId: "p1", refine: true });
        expect(withProposal({ discoveryId: "d1" })).toBeNull();
        expect(withProposal(undefined)).toBeNull();
    });

    it("keeps a draft's stage key and hides the bucket path of its attachments", () => {
        const record = cardMapper.toDTO({
            id: "b__slack-alerts",
            boardId: "b",
            slug: "slack-alerts",
            lane: "drafts",
            stageKey: "spec",
            origin: "board",
            spec: {
                path: "specs/features/slack-alerts.md",
                sha: "",
                status: "",
                ref: "feat/slack-alerts",
            },
            request: {
                text: "Avisar no Slack",
                attachments: [
                    {
                        id: "3f0c9e1a-1b2c-4d5e-8f90-123456789abc",
                        name: "print.png",
                        contentType: "image/png",
                        size: 10,
                        path: "uploads/u1/3f0c9e1a-1b2c-4d5e-8f90-123456789abc.png",
                    },
                    {
                        id: "x",
                        name: "bad",
                        contentType: "application/zip",
                        path: "p",
                    },
                ],
                requestedBy: { userId: "u1", login: "octo" },
                requestedAt: Timestamp.fromDate(new Date(AT)),
            },
        });

        expect(record).toMatchObject({
            lane: "drafts",
            stageKey: "spec",
            origin: "board",
            spec: { ref: "feat/slack-alerts" },
        });
        expect(record.request?.attachments).toHaveLength(1);
        expect(record.request?.attachments[0]?.path).toContain("uploads/u1/");

        const dto = toCardDTO(record);
        expect(dto.request).toEqual({
            text: "Avisar no Slack",
            attachments: [
                {
                    id: "3f0c9e1a-1b2c-4d5e-8f90-123456789abc",
                    name: "print.png",
                    contentType: "image/png",
                    size: 10,
                },
            ],
            requestedBy: { userId: "u1", login: "octo" },
            requestedAt: AT,
            proposal: null,
            followup: null,
            split: null,
        });
    });

    it("reads where a draft was suggested from and drops an incomplete origin", () => {
        const request = (followup: unknown) =>
            cardMapper.toDTO({
                id: "b__x",
                lane: "drafts",
                request: {
                    text: "x",
                    requestedBy: { userId: "u1", login: "octo" },
                    requestedAt: Timestamp.fromDate(new Date(AT)),
                    followup,
                },
            }).request;

        expect(
            request({ cardSlug: "a", cardTitle: "Card A", eventId: "ev1" })
                ?.followup
        ).toEqual({ cardSlug: "a", cardTitle: "Card A", eventId: "ev1" });
        expect(
            request({ cardSlug: "a", cardTitle: "Card A" })?.followup
        ).toBeNull();
        expect(request(undefined)?.followup).toBeNull();
    });

    it("reads the live run and the last run, dropping an incomplete one", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            lane: "stage",
            stageKey: "develop",
            activeRunId: "r2",
            lastRun: {
                id: "r1",
                stageKey: "analyze",
                status: "stopped",
                outcome: null,
                endReason: "stopped",
                stoppedByLogin: "octo",
                finishedAt: Timestamp.fromDate(new Date(AT)),
            },
        });

        expect(card).toMatchObject({
            activeRunId: "r2",
            lastRun: {
                id: "r1",
                stageKey: "analyze",
                status: "stopped",
                outcome: null,
                endReason: "stopped",
                stoppedByLogin: "octo",
                finishedAt: AT,
            },
        });
        expect(
            cardMapper.toDTO({ id: "b__x", lastRun: { id: "r1" } }).lastRun
        ).toBeNull();
        expect(
            cardMapper.toDTO({
                id: "b__x",
                lastRun: { id: "r1", stageKey: "analyze", status: "exploded" },
            }).lastRun
        ).toBeNull();
    });

    it("reads the phase of the live run, and none when it belongs to an earlier run", () => {
        const at = Timestamp.fromDate(new Date(AT));
        const activeRun = {
            id: "r2",
            phase: "running",
            runnerName: "mac",
            claimedAt: at,
            startedAt: at,
            notBefore: null,
        };

        expect(
            cardMapper.toDTO({ id: "b__x", activeRunId: "r2", activeRun })
                .activeRun
        ).toEqual({
            id: "r2",
            phase: "running",
            runnerName: "mac",
            claimedAt: AT,
            startedAt: AT,
            notBefore: null,
            waitsForUsageLimit: false,
            acceptsMessages: false,
        });
        expect(
            cardMapper.toDTO({
                id: "b__x",
                activeRunId: "r2",
                activeRun: { ...activeRun, waitsForUsageLimit: true },
            }).activeRun?.waitsForUsageLimit
        ).toBe(true);
        expect(
            cardMapper.toDTO({ id: "b__x", activeRunId: "r3", activeRun })
                .activeRun
        ).toBeNull();
        expect(
            cardMapper.toDTO({ id: "b__x", activeRunId: null, activeRun })
                .activeRun
        ).toBeNull();
    });

    it("keeps the stage report of the last run, and null on a run closed before it", () => {
        const lastRun = {
            id: "r1",
            stageKey: "analyze",
            status: "finished",
            outcome: "failed",
            endReason: "agent",
        };

        expect(
            cardMapper.toDTO({
                id: "b__x",
                lastRun: { ...lastRun, summary: "### Falhou" },
            }).lastRun?.summary
        ).toBe("### Falhou");
        expect(
            cardMapper.toDTO({ id: "b__x", lastRun }).lastRun?.summary
        ).toBeNull();
    });

    it("keeps lane and stage key together", () => {
        expect(
            cardMapper.toDTO({ id: "b__x", lane: "stage", stageKey: null })
        ).toMatchObject({ lane: "tasks", stageKey: null });
        expect(
            cardMapper.toDTO({ id: "b__x", lane: "done", stageKey: "analyze" })
        ).toMatchObject({ lane: "done", stageKey: null });
    });

    it("does not send who moved the card out of the API", () => {
        const card = cardMapper.toDTO({ id: "b__x", movedByUserId: "p1" });

        expect(toCardDTO(card)).not.toHaveProperty("movedByUserId");
    });
});

describe("cardMapper last run failure fields", () => {
    const lastRun = { id: "r1", stageKey: "develop", status: "finished" };
    const read = (extra: Record<string, unknown>) =>
        cardMapper.toDTO({ id: "b__x", lastRun: { ...lastRun, ...extra } })
            .lastRun;

    it("tells a document that never kept the fields from a run that never started", () => {
        expect(read({})).toMatchObject({ cliError: null });
        expect(read({})?.executor).toBeUndefined();
        expect(read({})?.triggeredBy).toBeUndefined();
        expect(read({ executor: null, triggeredBy: null })).toMatchObject({
            executor: null,
            triggeredBy: null,
        });
    });

    it("reads the kept fields and drops values of the wrong shape", () => {
        const triggeredBy = { userId: "u1", login: "octo" };
        expect(
            read({
                cliError: "server_error",
                executor: "local",
                triggeredBy,
            })
        ).toMatchObject({
            cliError: "server_error",
            executor: "local",
            triggeredBy,
        });
        expect(
            read({ cliError: 500, executor: "mainframe", triggeredBy: "octo" })
        ).toMatchObject({
            cliError: null,
            executor: null,
            triggeredBy: null,
        });
    });
});

describe("cardMapper stage results", () => {
    const stored = (label: unknown, tone: unknown, at: unknown) => ({
        label,
        tone,
        at,
    });
    const read = (stageResults: unknown) =>
        cardMapper.toDTO({ id: "b__x", stageResults }).stageResults;

    it("turns the map into an array ordered by when each stage reported", () => {
        expect(
            read({
                review: stored(
                    "Aprovada",
                    "positive",
                    Timestamp.fromDate(new Date("2026-11-26T12:00:00.000Z"))
                ),
                "pr-check": stored("2 achados", "caution", AT),
            })
        ).toEqual([
            {
                stageKey: "pr-check",
                label: "2 achados",
                tone: "caution",
                at: AT,
            },
            {
                stageKey: "review",
                label: "Aprovada",
                tone: "positive",
                at: "2026-11-26T12:00:00.000Z",
            },
        ]);
    });

    it("drops an entry with an unknown tone, an empty label or no date", () => {
        expect(
            read({
                a: stored("Ok", "great", AT),
                b: stored("   ", "neutral", AT),
                c: stored("Ok", "neutral", null),
                d: stored("Ok", "neutral", AT),
            })
        ).toMatchObject([{ stageKey: "d" }]);
    });

    it("cuts a stored label to 40 characters", () => {
        expect(
            read({ a: stored("x".repeat(LONG_LABEL), "neutral", AT) })?.[0]
                ?.label
        ).toBe("x".repeat(STAGE_RESULT_LABEL_MAX));
    });

    it("reads a document without the field as an empty list", () => {
        expect(read(undefined)).toEqual([]);
    });
});

describe("cardMapper pull request", () => {
    const stored = {
        number: 12,
        url: "https://github.com/acme/app/pull/12",
        title: "Busca",
        draft: true,
        state: "open",
        headRef: "feat/x",
        baseRef: "main",
        headSha: "sha-1",
        commits: 3,
        openedAt: Timestamp.fromDate(new Date(AT)),
        openedByBoard: true,
        dispatchAs: { userId: "p-secret-id", login: "octo" },
        closedAt: null,
        closedByLogin: null,
        checks: [
            {
                app: "github-actions",
                name: "CI",
                conclusion: "failure",
                headSha: "sha-1",
                at: Timestamp.fromDate(new Date(AT)),
            },
            { name: "broken" },
        ],
        reviews: [
            {
                login: "qa",
                state: "approved",
                at: Timestamp.fromDate(new Date(AT)),
            },
            { login: "bad", state: "pending" },
        ],
        commentRunsAt: [Timestamp.fromDate(new Date(AT))],
        unhandledCommentAt: Timestamp.fromDate(new Date(AT)),
    };

    it("reads an old card without pull request as null", () => {
        const card = cardMapper.toDTO({ id: "b__x", boardId: "b", slug: "x" });

        expect(card.pullRequest).toBeNull();
        expect(card.pullRequestError).toBeNull();
    });

    it("turns the timestamps into ISO and drops malformed checks and reviews", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: stored,
            pullRequestError: {
                code: "GITHUB_APP_PERMISSION_MISSING",
                at: Timestamp.fromDate(new Date(AT)),
            },
        });

        expect(card.pullRequest).toMatchObject({
            openedAt: AT,
            checks: [{ app: "github-actions", at: AT }],
            reviews: [{ login: "qa", state: "approved", at: AT }],
            commentRunsAt: [AT],
            unhandledCommentAt: AT,
        });
        expect(card.pullRequest?.checks).toHaveLength(1);
        expect(card.pullRequest?.reviews).toHaveLength(1);
        expect(card.pullRequestError).toEqual({
            code: "GITHUB_APP_PERMISSION_MISSING",
            at: AT,
        });
    });

    it("keeps the review id both ways and reads a review stored without one", () => {
        const review = { login: "qa", state: "approved" };
        const readReviews = (reviews: unknown[]) => {
            const { pullRequest } = cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                pullRequest: { ...stored, reviews },
            });
            if (!pullRequest) {
                throw new Error("pull request expected");
            }
            return pullRequest;
        };
        const at = Timestamp.fromDate(new Date(AT));

        const saved = readReviews([{ ...review, at, reviewId: 9 }]);

        expect(saved.reviews).toEqual([{ ...review, at: AT, reviewId: 9 }]);
        expect(pullRequestDocument(saved)).toMatchObject({
            reviews: [{ reviewId: 9 }],
        });
        expect(readReviews([{ ...review, at }]).reviews[0]).not.toHaveProperty(
            "reviewId"
        );
    });

    it("keeps an https check link, keeps null and drops anything else", () => {
        const at = Timestamp.fromDate(new Date(AT));
        const check = (url: unknown) => ({
            app: "ci",
            name: "ci",
            conclusion: "success",
            headSha: "sha-1",
            at,
            ...(url === undefined ? {} : { url }),
        });
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: {
                ...stored,
                checks: [
                    check("https://github.com/acme/app/runs/1"),
                    check("http://github.com/acme/app/runs/1"),
                    check("javascript:alert(1)"),
                    check(null),
                    check(undefined),
                    check(true),
                ],
            },
        });

        const urls = card.pullRequest?.checks.map((item) => item.url);
        expect(urls).toEqual([
            "https://github.com/acme/app/runs/1",
            null,
            null,
            null,
            undefined,
            undefined,
        ]);
        expect(card.pullRequest?.checks[4]).not.toHaveProperty("url");
    });

    it("keeps who runs the comments in the API and derives the summaries", () => {
        const dto = toCardDTO(
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                pullRequest: stored,
            })
        );

        expect(dto.pullRequest).toMatchObject({
            checksSummary: "failure",
            reviewsSummary: "approved",
            pendingComment: true,
        });
        expect(dto.pullRequest).not.toHaveProperty("dispatchAs");
        expect(dto.pullRequest).not.toHaveProperty("commentRunsAt");
        expect(dto.pullRequest).not.toHaveProperty("unhandledCommentAt");
        expect(JSON.stringify(dto)).not.toContain("p-secret-id");
    });

    it("reads the checks fields written by the board and stores them back", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: {
                ...stored,
                checksAttemptSha: "sha-1",
                checksAttempts: 2,
                checksRunsAt: [Timestamp.fromDate(new Date(AT))],
                checksEscalatedSha: "sha-1",
            },
        });

        expect(card.pullRequest).toMatchObject({
            checksAttemptSha: "sha-1",
            checksAttempts: 2,
            checksRunsAt: [AT],
            checksEscalatedSha: "sha-1",
        });
        if (card.pullRequest === null) {
            throw new Error("expected a pull request");
        }
        expect(pullRequestDocument(card.pullRequest)).toMatchObject({
            checksAttemptSha: "sha-1",
            checksAttempts: 2,
            checksRunsAt: [new Date(AT)],
            checksEscalatedSha: "sha-1",
        });
    });

    it("reads a document without the checks fields as zero attempts and nothing escalated", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: stored,
        });

        expect(card.pullRequest).toMatchObject({
            checksAttemptSha: null,
            checksAttempts: 0,
            checksRunsAt: [],
            checksEscalatedSha: null,
        });
    });

    describe("previews", () => {
        const preview = (extra: Record<string, unknown> = {}) => ({
            environment: "Preview – app",
            state: "success",
            url: "https://app-preview.example.com/",
            deploymentId: 42,
            statusId: 9001,
            headSha: "sha-1",
            at: Timestamp.fromDate(new Date(AT)),
            ...extra,
        });
        const read = (previews: unknown) =>
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                pullRequest: { ...stored, previews },
            });

        it("reads Timestamps, drops invalid items and nulls an unsafe link", () => {
            const card = read([
                preview(),
                preview({ environment: "unsafe", url: "javascript:alert(1)" }),
                preview({ environment: "bad-state", state: "weird" }),
                preview({ environment: "" }),
                preview({ environment: "no-ids", deploymentId: "x" }),
            ]);

            expect(card.pullRequest?.previews).toEqual([
                expect.objectContaining({
                    environment: "Preview – app",
                    at: AT,
                }),
                expect.objectContaining({ environment: "unsafe", url: null }),
            ]);
        });

        it("stores the instant back as a Date", () => {
            const pullRequest = cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                pullRequest: { ...stored, previews: [preview()] },
            }).pullRequest;
            if (pullRequest === null || pullRequest === undefined) {
                throw new Error("pull request expected");
            }

            const document = pullRequestDocument(pullRequest) as {
                previews: { at: unknown }[];
            };
            expect(document.previews[0]?.at).toEqual(new Date(AT));
        });

        it("exposes only the previews of the current head, and none for an old card", () => {
            const dto = (previews: unknown) =>
                toCardDTO(read(previews)).pullRequest?.previews;

            expect(
                dto([
                    preview(),
                    preview({ environment: "old", headSha: "sha-0" }),
                ])
            ).toHaveLength(1);
            expect(dto(undefined)).toEqual([]);
        });
    });

    it("round-trips the merge commit and the base check failure", () => {
        const failure = {
            app: "github-actions",
            name: "GitHub Actions",
            conclusion: "failure",
            url: "https://github.com/acme/app/commit/m1/checks?check_suite_id=9",
            at: AT,
        };
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: {
                ...stored,
                mergeCommitSha: "m1",
                baseCheckFailure: {
                    ...failure,
                    at: Timestamp.fromDate(new Date(AT)),
                },
            },
        });

        expect(card.pullRequest).toMatchObject({
            mergeCommitSha: "m1",
            baseCheckFailure: failure,
        });
        if (card.pullRequest === null) {
            throw new Error("expected a pull request");
        }
        expect(pullRequestDocument(card.pullRequest)).toMatchObject({
            mergeCommitSha: "m1",
            baseCheckFailure: { ...failure, at: new Date(AT) },
        });
    });

    it("reads a document from before the base checks as nothing recorded", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: stored,
        });

        expect(card.pullRequest).toMatchObject({
            mergeCommitSha: null,
            baseCheckFailure: null,
        });
    });

    it("keeps the checks run history out of the DTO", () => {
        const dto = toCardDTO(
            cardMapper.toDTO({
                id: "b__x",
                boardId: "b",
                slug: "x",
                pullRequest: {
                    ...stored,
                    checksRunsAt: [Timestamp.fromDate(new Date(AT))],
                },
            })
        );

        expect(dto.pullRequest).not.toHaveProperty("checksRunsAt");
        expect(dto.pullRequest).toHaveProperty("checksAttempts", 0);
    });

    it("reads the sync fields of a document written before them with their defaults", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: stored,
        });

        expect(card.pullRequest).toMatchObject({
            nodeId: null,
            mergeability: "unknown",
            behindBy: null,
        });
        expect(card.pullRequestSyncedAt).toBeNull();
        expect(card.pullRequestCheckedAt).toBeNull();
    });

    it("reads the sync fields and keeps the node id and the check instant in the API", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: {
                ...stored,
                nodeId: "PR_secret_node",
                mergeability: "behind",
                behindBy: 2,
            },
            pullRequestSyncedAt: Timestamp.fromDate(new Date(AT)),
            pullRequestCheckedAt: Timestamp.fromDate(new Date(AT)),
        });
        const dto = toCardDTO(card);

        expect(card.pullRequest).toMatchObject({
            nodeId: "PR_secret_node",
            mergeability: "behind",
            behindBy: 2,
        });
        expect(dto.pullRequest).toMatchObject({
            mergeability: "behind",
            behindBy: 2,
        });
        expect(dto.pullRequestSyncedAt).toBe(AT);
        expect(dto).not.toHaveProperty("pullRequestCheckedAt");
        expect(JSON.stringify(dto)).not.toContain("PR_secret_node");
    });

    it("round trips the revert and keeps the requester id and node id in the API", () => {
        const absent = cardMapper.toDTO({ id: "b__x" });
        const written = deliveryRevertDocument({
            deliveryNumber: 12,
            requestedBy: { userId: "p-secret", login: "ana" },
            requestedAt: AT,
            reason: null,
            error: { code: "DELIVERY_REVERT_REJECTED", at: AT },
            pullRequest: null,
        });
        const card = cardMapper.toDTO({ id: "b__x", deliveryRevert: written });

        expect(absent.deliveryRevert).toBeNull();
        expect(written.requestedAt).toBeInstanceOf(Date);
        expect(card.deliveryRevert?.requestedAt).toBe(AT);
        expect(card.deliveryRevert?.error?.at).toBe(AT);
        expect(toCardDTO(card).deliveryRevert?.requestedBy).toEqual({
            login: "ana",
        });
        expect(JSON.stringify(toCardDTO(card))).not.toContain("p-secret");
    });

    it("falls back to unknown for a mergeability the contract does not know", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            pullRequest: { ...stored, mergeability: "weird" },
        });

        expect(card.pullRequest?.mergeability).toBe("unknown");
    });
});

describe("cardMapper discard", () => {
    const stored = {
        reason: "Mercado pequeno.",
        stageKey: "triage",
        by: { kind: "person", userId: "u1", login: "octocat" },
        at: Timestamp.fromDate(new Date(AT)),
        pending: false,
        recorded: null,
    };
    const read = (discard: unknown) =>
        cardMapper.toDTO({ id: "b__x", boardId: "b", slug: "x", discard })
            .discard;

    it("is null for a document written before discards existed", () => {
        expect(read(undefined)).toBeNull();
        expect(read(null)).toBeNull();
    });

    it("turns the Timestamp into ISO", () => {
        expect(read(stored)).toEqual({
            reason: "Mercado pequeno.",
            stageKey: "triage",
            by: { kind: "person", userId: "u1", login: "octocat" },
            at: AT,
            pending: false,
            recorded: null,
        });
    });

    it("reads an agent author and the recorded flag", () => {
        expect(
            read({
                ...stored,
                by: { kind: "agent", runId: "r1", stageKey: "triage" },
                pending: true,
                recorded: false,
            })
        ).toMatchObject({
            by: { kind: "agent", runId: "r1", stageKey: "triage" },
            pending: true,
            recorded: false,
        });
    });

    it("is null for an invalid shape", () => {
        expect(read({ ...stored, by: { kind: "robot" } })).toBeNull();
        expect(read({ ...stored, reason: "" })).toBeNull();
        expect(read({ ...stored, at: null })).toBeNull();
    });

    it("persists the discard field", () => {
        expect(
            cardMapper.toPersistence({ discard: { reason: "x" } } as never)
        ).toMatchObject({ discard: { reason: "x" } });
    });
});

describe("cardMapper startOnRelease", () => {
    const mark = { userId: "u1", login: "octo", githubId: "7" };

    it("reads a card written before the field as unmarked", () => {
        const card = cardMapper.toDTO({ id: "b__x", boardId: "b", slug: "x" });

        expect(card.startOnRelease).toBeNull();
        expect(toCardDTO(card).startOnRelease).toBeNull();
    });

    it("keeps the GitHub id out of the DTO", () => {
        const card = cardMapper.toDTO({
            id: "b__x",
            boardId: "b",
            slug: "x",
            startOnRelease: { ...mark, at: Timestamp.fromDate(new Date(AT)) },
        });

        expect(card.startOnRelease).toEqual({ ...mark, at: AT });
        expect(toCardDTO(card).startOnRelease).toEqual({
            userId: "u1",
            login: "octo",
            at: AT,
        });
    });
});

describe("cardMapper split", () => {
    const stored = {
        id: "b1__big",
        split: {
            runId: "r1",
            parts: [
                { slug: "a", title: "A", request: "full", status: "odd" },
                { slug: "broken" },
            ],
            decidedAt: new Date("2026-12-24T12:00:00.000Z"),
            decidedBy: { userId: "u1", login: "octo" },
        },
    };

    it("drops broken parts and hides the request and the user id once decided", () => {
        const dto = toCardDTO(cardMapper.toDTO(stored));

        expect(dto.split?.parts).toEqual([
            expect.objectContaining({
                slug: "a",
                status: "pending",
                request: null,
            }),
        ]);
        expect(dto.split?.decidedBy).toEqual({ login: "octo" });
    });

    it("keeps one copy of a dependency the agent repeated", () => {
        const [, second] = splitDocument("r1", [
            {
                slug: "a",
                title: "A",
                summary: "s",
                request: "r",
                dependsOn: [],
            },
            {
                slug: "b",
                title: "B",
                summary: "s",
                request: "r",
                dependsOn: ["a", "a"],
            },
        ]).parts;

        expect(second.dependsOn).toEqual(["a"]);
    });

    it("reads a card without a split as null", () => {
        expect(cardMapper.toDTO({ id: "b1__old" }).split).toBeNull();
    });
});
