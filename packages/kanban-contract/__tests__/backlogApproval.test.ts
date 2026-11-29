import { describe, expect, it } from "vitest";
import {
    type BacklogApprovalInput,
    backlogApprovalRefusal,
    backlogBlockers,
    isDeliveredSpec,
    specSlugFromPath,
} from "../src/backlogApproval";

const backlog = {
    readyStatus: "approved",
    approvableStatus: "proposed",
    doneStatus: "done",
};

const specs: Record<string, string | null> = {
    open: "proposed",
    shipped: "done",
    broken: null,
};

const blockersOf = (status: string, dependsOn: string[] = []) =>
    backlogBlockers({
        slug: "me",
        frontmatter: { ok: true, status, dependsOn },
        backlog,
        statusOf: (slug) => specs[slug],
    });

describe("backlogBlockers", () => {
    it("blocks a spec whose frontmatter does not open", () => {
        const error = {
            code: "yaml_invalid" as const,
            message: "bad",
            line: 3,
        };

        expect(
            backlogBlockers({
                slug: "me",
                frontmatter: { ok: false, error },
                backlog,
                statusOf: () => specs.unlisted,
            })
        ).toEqual([{ reason: "frontmatter_invalid", error }]);
    });

    it("does not block a delivered spec, whatever it depends on", () => {
        expect(blockersOf("done", ["open"])).toEqual([]);
    });

    it("blocks a status outside the flow", () => {
        for (const status of ["deferred", "superseded", "in-progress"]) {
            expect(blockersOf(status)).toEqual([
                { reason: "status_blocked", status },
            ]);
        }
    });

    it("does not block approvable or ready specs without dependencies", () => {
        expect(blockersOf("proposed")).toEqual([]);
        expect(blockersOf("approved")).toEqual([]);
    });

    it("reports a dependency that is not delivered, unreadable or missing", () => {
        expect(
            blockersOf("proposed", ["open", "broken", "ghost", "shipped"])
        ).toEqual([
            { reason: "dependency_pending", slug: "open", status: "proposed" },
            { reason: "dependency_pending", slug: "broken", status: null },
            { reason: "dependency_missing", slug: "ghost" },
        ]);
    });

    it("ignores a self dependency and counts a repeated one once", () => {
        expect(blockersOf("approved", ["me", "open", "open"])).toEqual([
            { reason: "dependency_pending", slug: "open", status: "proposed" },
        ]);
    });
});

describe("backlogApprovalRefusal", () => {
    const card: BacklogApprovalInput = {
        lane: "tasks",
        orphan: false,
        specApproval: null,
        blockers: [],
        spec: { status: "proposed" },
    };
    const refusal = (overrides: Partial<BacklogApprovalInput>) =>
        backlogApprovalRefusal({ ...card, ...overrides }, backlog);

    it("accepts a proposed card in Tasks with no blocker", () => {
        expect(refusal({})).toBeNull();
    });

    it("answers one reason, in order", () => {
        const blockers = [{ reason: "dependency_missing", slug: "x" } as const];

        expect(refusal({ lane: "stage", orphan: true })).toBe("not_in_tasks");
        expect(refusal({ orphan: true, specApproval: {} })).toBe("orphan");
        expect(refusal({ specApproval: {}, blockers })).toBe(
            "already_approved"
        );
        expect(refusal({ blockers })).toBe("dependency_missing");
        expect(refusal({ spec: { status: "approved" } })).toBe(
            "status_not_approvable"
        );
    });

    it("uses the first blocker's reason", () => {
        expect(
            refusal({
                blockers: [
                    { reason: "status_blocked", status: "deferred" },
                    { reason: "dependency_missing", slug: "x" },
                ],
            })
        ).toBe("status_blocked");
    });
});

describe("isDeliveredSpec", () => {
    it("compares with the done status of the board", () => {
        expect(isDeliveredSpec("done", backlog)).toBe(true);
        expect(isDeliveredSpec("approved", backlog)).toBe(false);
    });
});

describe("specSlugFromPath", () => {
    it("takes the folder of an archived spec", () => {
        expect(
            specSlugFromPath(
                "docs/features/orchestrator/spec.md",
                "docs/features"
            )
        ).toBe("orchestrator");
    });

    it("takes the file name otherwise", () => {
        expect(
            specSlugFromPath("specs/features/yaml-broken.md", "docs/features")
        ).toBe("yaml-broken");
        expect(
            specSlugFromPath("docs/features/a/b/spec.md", "docs/features")
        ).toBe("spec");
    });
});
