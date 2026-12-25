import { createHash } from "node:crypto";
import { parseBoardConfig } from "@repo/kanban-contract";
import { parseBoardConfigYaml } from "@repo/kanban-contract/board-config-yaml";
import { parseSpecFrontmatter } from "@repo/kanban-contract/spec-frontmatter";
import { describe, expect, it } from "vitest";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import {
    BOARD_CONFIG_PATH,
    SAMPLE_BACKLOG_INDEX_PATH,
    SAMPLE_BOARD_CONFIGS,
} from "@/(shared)/lib/github/github-sample-repositories";

const client = createGithubFakeClient(createGithubPermissionCache());

const MAX_FAKE_NUMBER = 9999;
const HEX_SHA_LENGTH = 40;
const HASH_PREFIX_LENGTH = 8;
const UNSEEN_NUMBER = 424_242;
const repo = (name: string) => ({
    installationId: 1,
    owner: "agent-board-demo",
    name,
});

describe("githubFakeClient", () => {
    it("lists the three sample repositories of installation 1", async () => {
        const repositories = await client.listInstallationRepositories();

        expect(repositories.map((r) => r.fullName)).toEqual([
            "agent-board-demo/sample-app",
            "agent-board-demo/invalid-config",
            "agent-board-demo/no-kanban",
        ]);
        expect(
            repositories.every(
                (r) => r.installationId === 1 && r.defaultBranch === "main"
            )
        ).toBe(true);
    });

    it("reads the board config with a git blob sha", async () => {
        const file = await client.readFile(
            repo("sample-app"),
            BOARD_CONFIG_PATH,
            "main"
        );
        expect(file).not.toBeNull();

        const bytes = Buffer.from(file?.content ?? "");
        const blobSha = createHash("sha1")
            .update(`blob ${bytes.length}\0`)
            .update(bytes)
            .digest("hex");

        expect(file?.content).toContain("name: sample-app");
        expect(file?.sha).toBe(blobSha);
    });

    it("lists the tree with the same sha readFile answers", async () => {
        const tree = await client.getTree(repo("sample-app"), "main");
        const file = await client.readFile(
            repo("sample-app"),
            BOARD_CONFIG_PATH,
            "main"
        );

        expect(
            tree?.entries.find((entry) => entry.path === BOARD_CONFIG_PATH)?.sha
        ).toBe(file?.sha);
    });

    it("answers null for a repository without the kit, a missing path or another ref", async () => {
        expect(
            await client.readFile(repo("no-kanban"), BOARD_CONFIG_PATH, "main")
        ).toBeNull();
        expect(
            await client.readFile(repo("sample-app"), "README.md", "main")
        ).toBeNull();
        expect(
            await client.readFile(repo("sample-app"), BOARD_CONFIG_PATH, "dev")
        ).toBeNull();
    });

    it("serves the sample-app backlog with the frontmatter each sync outcome needs", async () => {
        const read = async (path: string) =>
            (await client.readFile(repo("sample-app"), path, "main"))
                ?.content ?? null;
        const frontmatterOf = async (path: string) => {
            const content = await read(path);
            return content === null ? "missing" : parseSpecFrontmatter(content);
        };

        expect(await read(SAMPLE_BACKLOG_INDEX_PATH)).toContain(
            "features/search-cards.md"
        );
        expect(
            await frontmatterOf("specs/features/search-cards.md")
        ).toMatchObject({
            ok: true,
            spec: { id: "search-cards", status: "approved" },
        });
        expect(
            await frontmatterOf("specs/features/slack-alerts.md")
        ).toMatchObject({
            ok: true,
            spec: { status: "proposed" },
        });
        expect(
            await frontmatterOf("specs/features/keyboard-shortcuts.md")
        ).toMatchObject({
            ok: true,
            spec: { title: null, status: "approved" },
        });
        expect(
            await frontmatterOf("specs/features/dark-theme.md")
        ).toMatchObject({
            ok: true,
            spec: { status: "approved" },
        });
        expect(
            await frontmatterOf("docs/features/fork-cleanup/spec.md")
        ).toMatchObject({ ok: true, spec: { status: "done" } });
        expect(
            await frontmatterOf("specs/features/broken-frontmatter.md")
        ).toMatchObject({
            ok: false,
            error: { code: "status_missing" },
        });
        expect(
            await frontmatterOf("specs/features/yaml-broken.md")
        ).toMatchObject({
            ok: false,
            error: { code: "yaml_invalid", line: expect.any(Number) },
        });
        expect(
            await frontmatterOf("specs/features/cycle-alerts.md")
        ).toMatchObject({ ok: true, spec: { dependsOn: ["slack-alerts"] } });
        expect(
            await frontmatterOf("specs/features/ghost-dependent.md")
        ).toMatchObject({ ok: true, spec: { dependsOn: ["ghost-spec"] } });
        expect(
            await frontmatterOf("specs/features/legacy-sync.md")
        ).toMatchObject({ ok: true, spec: { status: "deferred" } });
        expect(await frontmatterOf("specs/README.md")).toBeNull();
        expect(await frontmatterOf("specs/features/legacy-export.md")).toBe(
            "missing"
        );
    });

    it("throws not_found for a repository outside the samples", async () => {
        await expect(
            client.readFile(repo("unknown"), BOARD_CONFIG_PATH, "main")
        ).rejects.toMatchObject({ kind: "not_found" });
        await expect(
            client.getCollaboratorRole(
                { ...repo("sample-app"), installationId: 2 },
                "octocat"
            )
        ).rejects.toMatchObject({ kind: "not_found" });
    });

    it("makes everyone outside the QA logins an admin of the samples", async () => {
        expect(
            await client.getCollaboratorRole(repo("sample-app"), "anyone")
        ).toBe("admin");
    });

    it("answers the listed permission for the QA logins, ignoring case", async () => {
        const fresh = createGithubFakeClient(createGithubPermissionCache());
        expect(
            await fresh.getCollaboratorRole(repo("sample-app"), "qa-reader")
        ).toBe("read");
        expect(
            await fresh.getCollaboratorRole(repo("no-kanban"), "QA-Outsider")
        ).toBe("none");
        expect(
            await fresh.getCollaboratorRole(repo("sample-app"), "qa-writer")
        ).toBe("write");
        expect(
            await fresh.getCollaboratorRole(repo("sample-app"), "qa-maintainer")
        ).toBe("maintain");
    });
});

describe("sample board configs", () => {
    it("the valid sample passes the board.yml schema", () => {
        expect(parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).success).toBe(true);
    });

    it("the invalid sample fails on the rework target of its third stage", () => {
        const result = parseBoardConfig(SAMPLE_BOARD_CONFIGS.invalid);

        expect(result.success).toBe(false);
        expect(result.error?.issues.map((issue) => issue.path)).toEqual([
            ["stages", 2, "onRework"],
        ]);
    });
});

describe("sample board.yml text", () => {
    it("parses into the sample objects once the schema defaults are applied", async () => {
        const valid = await client.readFile(
            repo("sample-app"),
            BOARD_CONFIG_PATH,
            "main"
        );
        const invalid = await client.readFile(
            repo("invalid-config"),
            BOARD_CONFIG_PATH,
            "main"
        );

        const validResult = parseBoardConfigYaml(valid?.content ?? "");
        const expected = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
        expect(validResult).toEqual({ ok: true, config: expected.data });

        const invalidResult = parseBoardConfigYaml(invalid?.content ?? "");
        expect(invalidResult).toMatchObject({
            ok: false,
            raw: SAMPLE_BOARD_CONFIGS.invalid,
            issues: [
                {
                    path: "stages[2].onRework",
                    rule: "rework_target_invalid",
                },
            ],
        });
        expect(invalidResult.ok ? null : invalidResult.raw).toEqual(
            SAMPLE_BOARD_CONFIGS.invalid
        );
    });
});

describe("githubFakeClient pull requests", () => {
    const input = (head: string) => ({
        head,
        base: "main",
        title: "Login",
        body: "",
        draft: true,
    });

    it("answers the same pull request for the same branch", async () => {
        const first = await client.createPullRequest(
            repo("sample-app"),
            input("feat/login")
        );
        const again = await client.findOpenPullRequest(
            repo("sample-app"),
            "feat/login"
        );

        expect(first).toMatchObject({
            title: "Login",
            draft: true,
            headRef: "feat/login",
            baseRef: "main",
            commits: 3,
        });
        expect(first.number).toBeGreaterThanOrEqual(1);
        expect(first.number).toBeLessThanOrEqual(MAX_FAKE_NUMBER);
        expect(first.url).toBe(
            `https://github.com/agent-board-demo/sample-app/pull/${first.number}`
        );
        expect(again?.number).toBe(first.number);
        expect(again?.headSha).toBe(first.headSha);
    });

    it("refuses the reserved branches like a real App would", async () => {
        await expect(
            client.createPullRequest(
                repo("sample-app"),
                input("feat/qa-pr-permission")
            )
        ).rejects.toMatchObject({ kind: "permission_denied" });
        await expect(
            client.createPullRequest(
                repo("sample-app"),
                input("feat/qa-pr-rejected")
            )
        ).rejects.toMatchObject({ kind: "unprocessable" });
        expect(
            await client.findOpenPullRequest(
                repo("sample-app"),
                "feat/qa-pr-rejected"
            )
        ).toBeNull();
    });

    it("does not reach a repository outside the samples", async () => {
        await expect(
            client.createPullRequest(repo("other"), input("feat/x"))
        ).rejects.toMatchObject({ kind: "not_found" });
    });
});

describe("githubFakeClient pull request state", () => {
    const sample = repo("sample-app");
    const open = async (head: string) => {
        const created = await client.createPullRequest(sample, {
            head,
            base: "main",
            title: head,
            body: "",
            draft: true,
        });
        return created;
    };

    it("starts a branch with no reserved name open, clean and up to date with the base", async () => {
        const created = await open("feat/plain-state");
        const read = await client.getPullRequest(sample, created.number);

        expect(read).toMatchObject({
            state: "open",
            draft: true,
            mergeable: true,
            mergeableState: "clean",
        });
        expect(await client.compareBehindBy(sample, "main", read.headSha)).toBe(
            0
        );
        const suites = await client.listCheckSuites(sample, read.headSha);
        expect(suites.map((suite) => suite.conclusion)).toEqual(["success"]);
    });

    it("keeps the draft flag off after marking ready", async () => {
        const created = await open("feat/ready-state");

        await client.markReadyForReview(sample, created.nodeId ?? "");

        expect(
            (await client.getPullRequest(sample, created.number)).draft
        ).toBe(false);
    });

    it("is behind by two commits until the branch is updated, which changes the head", async () => {
        const created = await open("feat/qa-pr-behind");
        expect(
            await client.compareBehindBy(sample, "main", created.headSha)
        ).toBe(2);

        await client.updatePullRequestBranch(
            sample,
            created.number,
            created.headSha
        );

        const after = await client.getPullRequest(sample, created.number);
        expect(after.headSha).not.toBe(created.headSha);
        expect(
            await client.compareBehindBy(sample, "main", after.headSha)
        ).toBe(0);
    });

    it("refuses to update with a stale head", async () => {
        const created = await open("feat/stale-head");

        await expect(
            client.updatePullRequestBranch(
                sample,
                created.number,
                "0".repeat(HEX_SHA_LENGTH)
            )
        ).rejects.toMatchObject({ kind: "unprocessable" });
    });

    it("answers a conflict on the conflict branch", async () => {
        const created = await open("feat/qa-pr-conflict");
        const read = await client.getPullRequest(sample, created.number);

        expect(read).toMatchObject({
            mergeable: false,
            mergeableState: "dirty",
        });
    });

    it("fails the checks of the failing branch", async () => {
        const created = await open("feat/qa-pr-checks-failing");

        const suites = await client.listCheckSuites(sample, created.headSha);

        expect(suites.map((suite) => suite.conclusion)).toEqual(["failure"]);
    });

    it("reports no check on the no-checks branch", async () => {
        const created = await open("feat/qa-pr-no-checks");

        expect(await client.listCheckSuites(sample, created.headSha)).toEqual(
            []
        );
    });

    it("answers 409 on the merge of the head-moved branch", async () => {
        const created = await open("feat/qa-pr-head-moved");

        await expect(
            client.mergePullRequest(sample, created.number, {
                sha: created.headSha,
                method: "merge",
            })
        ).rejects.toMatchObject({ kind: "head_changed" });
    });

    it("merges and then reports the pull request merged", async () => {
        const created = await open("feat/merge-state");
        await client.markReadyForReview(sample, created.nodeId ?? "");

        await client.mergePullRequest(sample, created.number, {
            sha: created.headSha,
            method: "squash",
        });

        expect(
            await client.getPullRequest(sample, created.number)
        ).toMatchObject({
            state: "merged",
        });
    });

    it("delivers the spec of the branch it merged into the base", async () => {
        const path = "specs/features/search-cards.md";
        const created = await open("feat/search-cards");
        await client.markReadyForReview(sample, created.nodeId ?? "");
        const before = await client.readFile(sample, path, "main");

        await client.mergePullRequest(sample, created.number, {
            sha: created.headSha,
            method: "merge",
        });

        const after = await client.readFile(sample, path, "main");
        expect(before?.content).toContain("status: approved");
        expect(after?.content).toContain("status: done");
        expect(after?.sha).not.toBe(before?.sha);
    });

    it("refuses to merge a draft", async () => {
        const created = await open("feat/draft-merge");

        await expect(
            client.mergePullRequest(sample, created.number, {
                sha: created.headSha,
                method: "merge",
            })
        ).rejects.toMatchObject({ kind: "not_mergeable" });
    });

    it("refuses creation but finds the merged and the closed pull request of their branches", async () => {
        await expect(open("feat/qa-pr-merged")).rejects.toMatchObject({
            kind: "unprocessable",
        });
        await expect(open("feat/qa-pr-closed")).rejects.toMatchObject({
            kind: "unprocessable",
        });
        expect(
            await client.findOpenPullRequest(sample, "feat/qa-pr-merged")
        ).toBeNull();

        const merged = await client.findLatestPullRequest(
            sample,
            "feat/qa-pr-merged"
        );
        const closed = await client.findLatestPullRequest(
            sample,
            "feat/qa-pr-closed"
        );

        expect(merged).toMatchObject({
            state: "merged",
            closedByLogin: "octo-merger",
        });
        expect(closed).toMatchObject({ state: "closed", closedByLogin: null });
    });

    it("finds nothing for a branch that never had a pull request", async () => {
        expect(
            await client.findLatestPullRequest(sample, "feat/never")
        ).toBeNull();
    });

    it("answers 403 on the writes of the permission branch", async () => {
        const number =
            (Number.parseInt(
                createHash("sha1")
                    .update("feat/qa-pr-permission")
                    .digest("hex")
                    .slice(0, HASH_PREFIX_LENGTH),
                16
            ) %
                MAX_FAKE_NUMBER) +
            1;
        const read = await client.getPullRequest(sample, number);

        await expect(
            client.mergePullRequest(sample, number, {
                sha: read.headSha,
                method: "merge",
            })
        ).rejects.toMatchObject({ kind: "permission_denied" });
        await expect(
            client.markReadyForReview(sample, read.nodeId ?? "")
        ).rejects.toMatchObject({ kind: "permission_denied" });
    });

    it("does not know a number that was never seen", async () => {
        await expect(
            client.getPullRequest(sample, UNSEEN_NUMBER)
        ).rejects.toMatchObject({
            kind: "not_found",
        });
    });

    describe("readFileUpTo", () => {
        const ONE_MIB = 1_048_576;
        const base = "docs/features/search/";
        const CSV_DATA_ROWS = 250;

        it("serves synthetic artifacts at any commit", async () => {
            const plan = await client.readFileUpTo(
                repo("sample-app"),
                `${base}analyze/plan.md`,
                "3f2a9c1",
                ONE_MIB
            );
            const csv = await client.readFileUpTo(
                repo("sample-app"),
                `${base}test/results.csv`,
                "3f2a9c1",
                ONE_MIB
            );

            expect(plan?.content).toContain("<script>");
            expect(csv?.content?.split("\n").length).toBeGreaterThan(
                CSV_DATA_ROWS
            );
        });

        it("withholds the body of a large file under the cap", async () => {
            const large = await client.readFileUpTo(
                repo("sample-app"),
                `${base}test/trace.large.log`,
                "3f2a9c1",
                ONE_MIB
            );

            expect(large).toMatchObject({ size: 2 * ONE_MIB, content: null });
        });

        it("answers null outside the feature folder", async () => {
            expect(
                await client.readFileUpTo(
                    repo("sample-app"),
                    "src/index.ts",
                    "3f2a9c1",
                    ONE_MIB
                )
            ).toBeNull();
        });
    });
    describe("changed files", () => {
        const sampleRepo = repo("sample-app");

        it("lists one file of each status for an ordinary branch and answers 304 to its ETag", async () => {
            const first = await client.compareChanges(
                sampleRepo,
                "main",
                "feat/ordinary",
                null
            );
            if (first.kind !== "ok") {
                throw new Error("expected ok");
            }
            expect(first.files.map((file) => file.status).sort()).toEqual([
                "added",
                "modified",
                "removed",
                "renamed",
            ]);
            expect(
                await client.compareChanges(
                    sampleRepo,
                    "main",
                    "feat/ordinary",
                    first.etag
                )
            ).toEqual({ kind: "not_modified" });
        });

        it("gives each reserved branch its state", async () => {
            const read = (head: string) =>
                client.compareChanges(sampleRepo, "main", head, null);

            expect(await read("feat/qa-changes-empty")).toMatchObject({
                kind: "ok",
                files: [],
            });
            expect(await read("feat/qa-changes-missing")).toEqual({
                kind: "missing",
            });
            expect(await read("feat/qa-changes-many")).toMatchObject({
                files: { length: 300 },
            });
            await expect(read("feat/qa-changes-error")).rejects.toMatchObject({
                kind: "unavailable",
            });
        });
    });
});
