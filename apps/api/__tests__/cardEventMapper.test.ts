import {
    MAX_INFRA_PENDING,
    MAX_STAGE_DECISIONS,
    MAX_STAGE_SUGGESTIONS,
} from "@repo/kanban-contract";
import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { cardIdFor, cardMapper } from "@/(shared)/mappers/card.mapper";
import {
    cardEventDocument,
    cardEventMapper,
    toCardEventView,
} from "@/(shared)/mappers/card-event.mapper";

const AT = "2026-11-26T10:00:00.000Z";
const stamp = Timestamp.fromDate(new Date(AT));
const base = {
    boardId: "b",
    cardId: cardIdFor("b", "search-cards"),
    stageKey: "analyze",
    lane: "stage" as const,
};
const row = (write: Parameters<typeof cardEventDocument>[0]) => ({
    id: "e1",
    ...cardEventDocument(write),
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
});

describe("cardEventMapper", () => {
    it("turns timestamps into ISO and keeps only the fields of the type", () => {
        const event = cardEventMapper.toDTO(
            row({
                ...base,
                type: "report",
                author: { kind: "agent", name: "desenvolvedor" },
                markdown: "### Develop",
                outcome: "success",
            })
        );

        expect(event).toEqual({
            id: "e1",
            ...base,
            type: "report",
            author: { kind: "agent", name: "desenvolvedor" },
            markdown: "### Develop",
            outcome: "success",
            unpushedWork: null,
            decisions: [],
            infraPending: [],
            infraPendingDone: {},
            decisionReviews: {},
            suggestions: [],
            suggestionStates: {},
            verification: null,
            runId: null,
            createdAt: AT,
            updatedAt: AT,
        });
    });

    it("reads the measured verification, and null for one it cannot trust", () => {
        const verification = {
            measured: false,
            command: "pnpm test",
            reason: "sandbox",
        };
        const read = (stored: unknown) =>
            cardEventMapper.toDTO(
                row({ ...base, type: "report", verification: stored } as never)
            );

        expect(read(verification)).toMatchObject({ verification });
        expect(read({ measured: true })).toMatchObject({ verification: null });
    });

    it("reads infra pending and keeps only valid decision reviews", () => {
        const event = cardEventMapper.toDTO({
            ...row({
                ...base,
                type: "report",
                author: { kind: "agent", name: "planejador-tarefa" },
                markdown: "### Analyze",
                outcome: "success",
                infraPending: ["Set the env."],
            }),
            infraPending: ["Set the env.", "", Number.NaN],
            decisionReviews: {
                "0": {
                    verdict: "change",
                    answer: "Use the table.",
                    by: { userId: "u1", login: "octo" },
                    at: stamp,
                    appliedAt: null,
                    applyCode: "CARD_RUN_ACTIVE",
                },
                "1": { verdict: "bogus", by: { userId: "u1", login: "octo" } },
                [String(MAX_STAGE_DECISIONS)]: {
                    verdict: "agree",
                    by: { userId: "u1", login: "octo" },
                    at: stamp,
                },
            },
        });

        expect(event).toMatchObject({
            infraPending: ["Set the env."],
            decisionReviews: {
                0: {
                    verdict: "change",
                    answer: "Use the table.",
                    byLogin: "octo",
                    at: AT,
                    appliedAt: null,
                    applyCode: "CARD_RUN_ACTIVE",
                },
            },
        });
        expect(
            Object.keys((event as { decisionReviews: object }).decisionReviews)
        ).toEqual(["0"]);
    });

    it("reads the infra pending marks and drops the invalid ones", () => {
        const done = { by: { userId: "u1", login: "octo" }, at: stamp };
        const event = cardEventMapper.toDTO({
            ...row({
                ...base,
                type: "report",
                author: { kind: "agent", name: "planejador-tarefa" },
                markdown: "### Analyze",
                outcome: "success",
                infraPending: ["A", "B"],
            }),
            infraPendingDone: {
                "0": done,
                "1": { by: { userId: "u1", login: "octo" } },
                "2": { at: stamp },
                [String(MAX_INFRA_PENDING)]: done,
            },
        });

        expect(event).toMatchObject({
            infraPendingDone: { 0: { byLogin: "octo", at: AT } },
        });
        expect(
            Object.keys(
                (event as { infraPendingDone: object }).infraPendingDone
            )
        ).toEqual(["0"]);
    });

    it("reads the suggestions and keeps only the valid choices", () => {
        const chosen = (status: string) => ({
            status,
            by: { userId: "u1", login: "octo" },
            at: stamp,
            draftSlug: status === "drafted" ? "fix-toast" : null,
        });
        const event = cardEventMapper.toDTO({
            ...row({
                ...base,
                type: "report",
                author: { kind: "agent", name: "revisor-codigo" },
                markdown: "### Review",
                outcome: "success",
                suggestions: [{ title: "Fix toast", body: "Called twice." }],
            }),
            suggestions: [
                { title: "Fix toast", body: "Called twice." },
                { title: "", body: "no title" },
                "junk",
            ],
            suggestionStates: {
                "0": chosen("drafted"),
                "1": chosen("dismissed"),
                "2": chosen("archived"),
                "3": { status: "dismissed", at: stamp },
                [String(MAX_STAGE_SUGGESTIONS)]: chosen("dismissed"),
            },
        });

        expect(event).toMatchObject({
            suggestions: [{ title: "Fix toast", body: "Called twice." }],
            suggestionStates: {
                0: {
                    status: "drafted",
                    byLogin: "octo",
                    at: AT,
                    draftSlug: "fix-toast",
                },
                1: { status: "dismissed", draftSlug: null },
            },
        });
        expect(
            Object.keys(
                (event as { suggestionStates: object }).suggestionStates
            )
        ).toEqual(["0", "1"]);
    });

    it("reads unpushed work back and drops a malformed one", () => {
        const read = (unpushedWork: unknown) =>
            cardEventMapper.toDTO({
                ...row({
                    ...base,
                    type: "report",
                    author: { kind: "agent", name: "desenvolvedor" },
                    markdown: "### Develop",
                    outcome: "success",
                }),
                unpushedWork: unpushedWork as never,
            });
        const pending = {
            state: "pending",
            commits: 1,
            fileCount: 1,
            files: ["a.ts"],
        };

        expect(read(pending)).toMatchObject({ unpushedWork: pending });
        expect(read({ state: "pending" })).toMatchObject({
            unpushedWork: null,
        });
    });

    it("reads the suggestion an action refers to", () => {
        const action = (suggestion?: {
            title: string;
            draftSlug: string | null;
        }) =>
            cardEventMapper.toDTO(
                row({
                    ...base,
                    type: "action",
                    author: { kind: "person", userId: "u1", login: "octo" },
                    action: "suggestion_drafted",
                    suggestion,
                })
            );

        expect(
            action({ title: "Fix toast", draftSlug: "fix-toast" })
        ).toMatchObject({
            suggestion: { title: "Fix toast", draftSlug: "fix-toast" },
        });
        expect(action()).toMatchObject({ suggestion: null });
    });

    it("reads the item an action refers to", () => {
        const withText = cardEventMapper.toDTO(
            row({
                ...base,
                type: "action",
                author: { kind: "person", userId: "u1", login: "octo" },
                action: "infra_pending_done",
                infraPending: ["Create the variable."],
            })
        );
        const without = cardEventMapper.toDTO(
            row({
                ...base,
                type: "action",
                author: { kind: "person", userId: "u1", login: "octo" },
                action: "move",
            })
        );

        expect(withText).toMatchObject({
            infraPendingText: "Create the variable.",
        });
        expect(without).toMatchObject({ infraPendingText: null });
    });

    it("reads a comment's edit time and its author", () => {
        const event = cardEventMapper.toDTO({
            ...row({
                ...base,
                type: "comment",
                author: { kind: "person", userId: "u1", login: "octo" },
                markdown: "oi",
            }),
            editedAt: stamp,
        });

        expect(event).toMatchObject({
            type: "comment",
            editedAt: AT,
            author: { kind: "person", userId: "u1", login: "octo" },
        });
    });

    it("reads a question and its answer link", () => {
        const event = cardEventMapper.toDTO({
            ...row({
                ...base,
                type: "question",
                author: { kind: "agent", name: "planejador-tarefa" },
                questions: [
                    {
                        question: "Escopo?",
                        header: "Escopo",
                        options: [{ label: "A" }, { label: "B" }],
                    },
                ],
            }),
            answeredByEventId: "e2",
        });

        expect(event).toMatchObject({
            type: "question",
            answeredByEventId: "e2",
        });
        expect(Object.keys(event)).not.toContain("markdown");
    });

    it("marks only the reader's own comment as theirs", () => {
        const comment = cardEventMapper.toDTO(
            row({
                ...base,
                type: "comment",
                author: { kind: "person", userId: "u1", login: "octo" },
                markdown: "oi",
            })
        );
        const update = cardEventMapper.toDTO(
            row({
                ...base,
                type: "update",
                author: { kind: "agent", name: "u1" },
                markdown: "oi",
            })
        );

        expect(toCardEventView(comment, "u1").isOwn).toBe(true);
        expect(toCardEventView(comment, "u2").isOwn).toBe(false);
        expect(toCardEventView(update, "u1").isOwn).toBe(false);
    });

    it("keeps the request that started a run out of reach of its author", () => {
        const request = cardEventMapper.toDTO(
            row({
                ...base,
                type: "comment",
                author: { kind: "person", userId: "u1", login: "octo" },
                markdown: "split it",
                runId: "r1",
            })
        );

        expect(toCardEventView(request, "u1").isOwn).toBe(false);
    });
});

describe("cardMapper pendingAsk", () => {
    const cardRow = (extra: Record<string, unknown>) => ({
        id: cardIdFor("b", "search-cards"),
        boardId: "b",
        slug: "search-cards",
        lane: "stage",
        stageKey: "analyze",
        ...extra,
    });

    it("reads a missing or broken pending ask as null", () => {
        expect(cardMapper.toDTO(cardRow({})).pendingAsk).toBeNull();
        expect(
            cardMapper.toDTO(cardRow({ pendingAsk: { count: 2 } })).pendingAsk
        ).toBeNull();
    });

    it("reads the pending ask", () => {
        expect(
            cardMapper.toDTO(
                cardRow({
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        count: 2,
                    },
                })
            ).pendingAsk
        ).toEqual({ eventId: "e1", stageKey: "analyze", count: 2 });
    });
});

describe("cardEventMapper action events", () => {
    const person = { kind: "person" as const, userId: "u1", login: "octo" };
    const EXPIRES = new Date("2027-05-30T10:00:00.000Z");

    it("reads the action and leaves expiresAt out of the DTO", () => {
        const event = cardEventMapper.toDTO(
            row({
                ...base,
                type: "action",
                author: person,
                action: "approve_stage",
                expiresAt: EXPIRES,
            })
        );

        expect(event).toMatchObject({
            type: "action",
            action: "approve_stage",
            author: person,
        });
        expect(event).not.toHaveProperty("expiresAt");
    });

    it("keeps a model override and reads a missing or invalid one as null", () => {
        const override = { model: "opus", effort: "high" } as const;
        const withOverride = row({
            ...base,
            type: "action",
            author: person,
            action: "rerun",
            modelOverride: override,
        });

        expect(cardEventMapper.toDTO(withOverride)).toMatchObject({
            modelOverride: override,
        });
        expect(
            cardEventMapper.toDTO({ ...withOverride, modelOverride: undefined })
        ).toMatchObject({ modelOverride: null });
        expect(
            cardEventMapper.toDTO({
                ...withOverride,
                modelOverride: { model: "gpt", effort: "high" },
            })
        ).toMatchObject({ modelOverride: null });
    });

    it("falls back to move for an action this version does not know", () => {
        const event = cardEventMapper.toDTO({
            ...row({ ...base, type: "action", author: person }),
            action: "teleport",
        });

        expect(event).toMatchObject({ type: "action", action: "move" });
    });

    it("stores action and expiresAt as null on the other types", () => {
        const document = cardEventDocument({
            ...base,
            type: "update",
            author: { kind: "agent", name: "desenvolvedor" },
            markdown: "x",
        });

        expect(document.action).toBeNull();
        expect(document.expiresAt).toBeNull();
    });
});

describe("cardEventMapper discard events", () => {
    const author = { kind: "person" as const, userId: "u1", login: "octocat" };

    it("round trips a discarded event with its reason and record stage", () => {
        const event = cardEventMapper.toDTO(
            row({
                ...base,
                type: "discarded",
                author,
                reason: "Mercado pequeno.",
                via: "graduate",
            })
        );

        expect(event).toMatchObject({
            type: "discarded",
            reason: "Mercado pequeno.",
            via: "graduate",
        });
    });

    it("reads the summary of a file artifact and none from an older document", () => {
        const artifactOf = (artifact: unknown) => {
            const event = cardEventMapper.toDTO({
                ...row({
                    ...base,
                    type: "update",
                    author: { kind: "agent", name: "desenvolvedor" },
                    markdown: "x",
                }),
                type: "artifact",
                artifact,
            });
            return event.type === "artifact" ? event.artifact : null;
        };

        expect(
            artifactOf({
                kind: "file",
                path: "a.md",
                commitSha: "c",
                summary: "Done",
            })
        ).toMatchObject({ summary: "Done" });
        expect(
            artifactOf({ kind: "file", path: "a.md", commitSha: "c" })
        ).toMatchObject({ summary: null });
        expect(
            artifactOf({ kind: "image", contentType: "image/png", label: null })
        ).not.toHaveProperty("summary");
    });

    it("reads when a picture expired as an ISO instant, and a missing mark as null", () => {
        const expiredAt = new Date("2026-12-17T04:00:12.000Z");
        const artifactOf = (artifact: Record<string, unknown>) => {
            const event = cardEventMapper.toDTO({
                ...row({
                    ...base,
                    type: "update",
                    author: { kind: "agent", name: "desenvolvedor" },
                    markdown: "x",
                }),
                type: "artifact",
                artifact,
            });
            return event.type === "artifact" ? event.artifact : null;
        };

        expect(
            artifactOf({ kind: "image", contentType: "image/png", expiredAt })
        ).toMatchObject({ expiredAt: expiredAt.toISOString() });
        expect(
            artifactOf({ kind: "image", contentType: "image/png" })
        ).toMatchObject({ expiredAt: null });
        expect(
            artifactOf({
                kind: "file",
                path: "a.md",
                commitSha: "c",
                expiredAt,
            })
        ).not.toHaveProperty("expiredAt");
    });

    it("round trips a reopened event and defaults an unknown target to tasks", () => {
        expect(
            cardEventMapper.toDTO(
                row({ ...base, type: "reopened", author, target: "stage" })
            )
        ).toMatchObject({ type: "reopened", target: "stage" });
        expect(
            cardEventMapper.toDTO({
                ...row({ ...base, type: "reopened", author }),
                target: "done",
            })
        ).toMatchObject({ type: "reopened", target: "tasks" });
    });
});

describe("comment delivery", () => {
    const written = row({
        ...base,
        type: "comment",
        author: { kind: "person", userId: "u1", login: "octo" },
        markdown: "oi",
    });
    const sent = (status: string) =>
        cardEventMapper.toDTO({
            ...written,
            delivery: { runId: "r1", status, deliveredAt: stamp },
        });

    it("reads a comment stored before delivery existed as only published", () => {
        const { delivery: _absent, ...stored } = written;

        expect(cardEventMapper.toDTO(stored)).toMatchObject({ delivery: null });
        expect(sent("delivered")).toMatchObject({
            delivery: { runId: "r1", status: "delivered", deliveredAt: AT },
        });
    });

    it.each([
        ["pending", false],
        ["delivered", false],
        ["undelivered", true],
    ])("lets the author change a %s comment: %s", (status, editable) => {
        expect(toCardEventView(sent(status), "u1").isOwn).toBe(editable);
    });
});
