import { createHash } from "node:crypto";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type {
    GithubChangedFile,
    GithubClient,
    GithubPullRequest,
    GithubRepository,
    GithubRepositoryRef,
} from "./github-client";
import { GithubApiError } from "./github-errors";
import {
    type GithubPermissionCache,
    githubPermissionCache,
} from "./github-permission-cache";
import {
    SAMPLE_COLLABORATOR_ROLES,
    SAMPLE_INSTALLATION_ID,
    SAMPLE_OWNER,
    SAMPLE_REPOSITORIES,
    type SampleRepository,
} from "./github-sample-repositories";

// Same format as a git blob id, so a reload can compare it like the real one.
const blobSha = (content: string): string => {
    const bytes = Buffer.from(content, "utf8");
    return createHash("sha1")
        .update(`blob ${bytes.length}\0`)
        .update(bytes)
        .digest("hex");
};

// The Promise constructor turns a synchronous throw into a rejection, like the real client.
const settle = <T>(compute: () => T): Promise<T> =>
    new Promise((resolve) => resolve(compute()));

function findSample(repo: GithubRepositoryRef): SampleRepository {
    const sample =
        repo.installationId === SAMPLE_INSTALLATION_ID &&
        repo.owner.toLowerCase() === SAMPLE_OWNER
            ? SAMPLE_REPOSITORIES.find(
                  (candidate) => candidate.name === repo.name.toLowerCase()
              )
            : undefined;
    if (!sample) {
        throw new GithubApiError("not_found");
    }
    return sample;
}

const DRAFT_SPEC_PATH = /^specs\/features\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

/**
 * No agent writes on a card branch while the test executor runs, so a spec read there is
 * answered with a proposed draft whose `id` is the slug, the shape an approval expects.
 */
function syntheticDraft(path: string): string | null {
    const slug = DRAFT_SPEC_PATH.exec(path)?.[1];
    if (slug === undefined) {
        return null;
    }
    return [
        "---",
        `id: ${slug}`,
        `title: Spec draft ${slug}`,
        "status: proposed",
        "---",
        "",
        `# Spec draft ${slug}`,
        "",
        "Written by the test executor.",
        "",
    ].join("\n");
}

const ARTIFACT_PATH = /^docs\/features\/[a-z0-9]+(?:-[a-z0-9]+)*\//;
const BYTES_PER_KIB = 1024;
const BYTES_PER_MIB = BYTES_PER_KIB * BYTES_PER_KIB;
const FAKE_CHECK_SUITE_ID = 1;
const FAKE_LARGE_FILE_BYTES = 2 * BYTES_PER_MIB;
const FAKE_CSV_ROWS = 250;

const FAKE_PLAN_MARKDOWN = [
    "# Plan",
    "",
    "| Step | Owner |",
    "|------|-------|",
    "| Contract | api |",
    "",
    "- [x] Read the spec",
    "- [ ] Ship the preview",
    "",
    "<script>alert(1)</script>",
    "",
    "See the [notes](notes.md), the [backlog](../../../../specs/README.md), the [site](https://example.com) and ![print](print.png).",
    "",
].join("\n");

const FAKE_NOTES_MARKDOWN = "# Notes\n\nBack to the [plan](analyze/plan.md).\n";

const FAKE_HTML = `<!doctype html>
<html>
<head>
<style>body{font-family:sans-serif;padding:16px}h1{color:#0a5}</style>
</head>
<body>
<h1>Home screen</h1>
<p id="state">Script did not run.</p>
<img alt="External image" src="https://example.com/external.png">
<form action="https://example.com/submit"><button>Send</button></form>
<script>document.getElementById("state").textContent = "SCRIPT RAN";</script>
</body>
</html>
`;

function fakeCsv(): string {
    const rows = Array.from(
        { length: FAKE_CSV_ROWS },
        (_, index) => `${index + 1},case ${index + 1},pass`
    );
    rows[1] = '2,"case 2, with a comma",pass';
    return ["id,name,result", ...rows, ""].join("\n");
}

/** Artifacts a stage attaches under `docs/features/<slug>/`, answered at any commit. */
function syntheticArtifact(path: string): string | null {
    if (!ARTIFACT_PATH.test(path)) {
        return null;
    }
    if (path.endsWith("/analyze/plan.md")) {
        return FAKE_PLAN_MARKDOWN;
    }
    if (path.endsWith("/notes.md")) {
        return FAKE_NOTES_MARKDOWN;
    }
    if (path.endsWith(".csv")) {
        return fakeCsv();
    }
    if (path.endsWith(".html")) {
        return FAKE_HTML;
    }
    if (path.endsWith(".json")) {
        return '{\n  "stage": "develop",\n  "outcome": "success"\n}\n';
    }
    if (path.endsWith(".log") || path.endsWith(".txt")) {
        return "line one\nline two\n";
    }
    return null;
}

/** Branches that make the fake refuse the pull request, to exercise the degraded mode. */
export const FAKE_PULL_REQUEST_PERMISSION_BRANCH = "feat/qa-pr-permission";
export const FAKE_PULL_REQUEST_REJECTED_BRANCH = "feat/qa-pr-rejected";
/** Branches that give the pull request a state to exercise the sync and the actions. */
export const FAKE_PULL_REQUEST_BEHIND_BRANCH = "feat/qa-pr-behind";
export const FAKE_PULL_REQUEST_CONFLICT_BRANCH = "feat/qa-pr-conflict";
export const FAKE_PULL_REQUEST_CHECKS_FAILING_BRANCH =
    "feat/qa-pr-checks-failing";
export const FAKE_PULL_REQUEST_NO_CHECKS_BRANCH = "feat/qa-pr-no-checks";
export const FAKE_PULL_REQUEST_HEAD_MOVED_BRANCH = "feat/qa-pr-head-moved";
export const FAKE_PULL_REQUEST_MERGED_BRANCH = "feat/qa-pr-merged";
export const FAKE_PULL_REQUEST_CLOSED_BRANCH = "feat/qa-pr-closed";
/** Branches whose pull request merges normally and then cannot be reverted. */
export const FAKE_REVERT_CONFLICT_BRANCH = "feat/qa-pr-revert-conflict";
export const FAKE_REVERT_DENIED_BRANCH = "feat/qa-pr-revert-denied";
/** Branches that give the changed-files section a state to exercise. */
export const FAKE_CHANGES_EMPTY_BRANCH = "feat/qa-changes-empty";
export const FAKE_CHANGES_MISSING_BRANCH = "feat/qa-changes-missing";
export const FAKE_CHANGES_MANY_BRANCH = "feat/qa-changes-many";
export const FAKE_CHANGES_ERROR_BRANCH = "feat/qa-changes-error";
export const FAKE_CHANGES_SENSITIVE_BRANCH = "feat/qa-changes-sensitive";
const FAKE_MANY_FILES = 300;
const FAKE_MANY_FILES_TOTAL = 412;
const FAKE_MANY_FILES_ADDITIONS = 5120;
const FAKE_MANY_FILES_DELETIONS = 1308;
const RESERVED_BRANCHES = [
    FAKE_PULL_REQUEST_PERMISSION_BRANCH,
    FAKE_PULL_REQUEST_REJECTED_BRANCH,
    FAKE_PULL_REQUEST_BEHIND_BRANCH,
    FAKE_PULL_REQUEST_CONFLICT_BRANCH,
    FAKE_PULL_REQUEST_CHECKS_FAILING_BRANCH,
    FAKE_PULL_REQUEST_NO_CHECKS_BRANCH,
    FAKE_PULL_REQUEST_HEAD_MOVED_BRANCH,
    FAKE_PULL_REQUEST_MERGED_BRANCH,
    FAKE_PULL_REQUEST_CLOSED_BRANCH,
    FAKE_REVERT_CONFLICT_BRANCH,
    FAKE_REVERT_DENIED_BRANCH,
];
const FAKE_MERGER_LOGIN = "octo-merger";
const FAKE_BOT_LOGIN = "agent-board[bot]";
const FAKE_BEHIND_BY = 2;
const MAX_FAKE_PULL_REQUEST_NUMBER = 9999;
const HASH_PREFIX_LENGTH = 8;
const HEX_RADIX = 16;
const FAKE_PULL_REQUEST_COMMITS = 3;

const sha1 = (value: string): string =>
    createHash("sha1").update(value).digest("hex");

const FAKE_CHANGED_FILES: GithubChangedFile[] = [
    {
        filename: "apps/api/new-feature.ts",
        previousFilename: null,
        status: "added",
        additions: 30,
        deletions: 0,
    },
    {
        filename: "apps/app/page.tsx",
        previousFilename: null,
        status: "modified",
        additions: 12,
        deletions: 6,
    },
    {
        filename: "docs/old-notes.md",
        previousFilename: null,
        status: "removed",
        additions: 0,
        deletions: 20,
    },
    {
        filename: "docs/notes.md",
        previousFilename: "docs/draft-notes.md",
        status: "renamed",
        additions: 2,
        deletions: 1,
    },
];

const FAKE_SENSITIVE_FILES: GithubChangedFile[] = [
    {
        filename: ".github/workflows/ci.yml",
        previousFilename: null,
        status: "modified",
        additions: 4,
        deletions: 1,
    },
    {
        filename: "scripts/check.sh",
        previousFilename: ".claude/hooks/check.sh",
        status: "renamed",
        additions: 1,
        deletions: 1,
    },
    {
        filename: "apps/app/page.tsx",
        previousFilename: null,
        status: "modified",
        additions: 12,
        deletions: 6,
    },
];

const fakeManyFiles = (): GithubChangedFile[] =>
    Array.from({ length: FAKE_MANY_FILES }, (_, index) => ({
        filename: `packages/generated/file-${index + 1}.ts`,
        previousFilename: null,
        status: "added",
        additions: 1,
        deletions: 0,
    }));

function fakeChangedFiles(head: string): GithubChangedFile[] {
    if (head === FAKE_CHANGES_EMPTY_BRANCH) {
        return [];
    }
    if (head === FAKE_CHANGES_SENSITIVE_BRANCH) {
        return FAKE_SENSITIVE_FILES;
    }
    return head === FAKE_CHANGES_MANY_BRANCH
        ? fakeManyFiles()
        : FAKE_CHANGED_FILES;
}

const numberFor = (head: string): number =>
    (Number.parseInt(sha1(head).slice(0, HASH_PREFIX_LENGTH), HEX_RADIX) %
        MAX_FAKE_PULL_REQUEST_NUMBER) +
    1;

type FakePullRequestState = {
    number: number;
    head: string;
    base: string;
    title: string;
    draft: boolean;
    state: "open" | "merged" | "closed";
    headSha: string;
    behindBy: number;
    conflict: boolean;
    closedAt: string | null;
    closedByLogin: string | null;
    mergeCommitSha: string | null;
};

const stateKey = (repo: GithubRepositoryRef, number: number): string =>
    `${repo.owner.toLowerCase()}/${repo.name.toLowerCase()}#${number}`;

function initialStateOf(head: string): FakePullRequestState["state"] {
    if (head === FAKE_PULL_REQUEST_MERGED_BRANCH) {
        return "merged";
    }
    return head === FAKE_PULL_REQUEST_CLOSED_BRANCH ? "closed" : "open";
}

function initialState(
    sample: SampleRepository,
    input: { head: string; base?: string; title?: string; draft?: boolean }
): FakePullRequestState {
    const { head } = input;
    const closedState = initialStateOf(head);
    return {
        number: numberFor(head),
        head,
        base: input.base ?? sample.defaultBranch,
        title: input.title ?? head,
        draft: closedState === "open" ? (input.draft ?? false) : false,
        state: closedState,
        headSha: sha1(`head:${head}`),
        behindBy: head === FAKE_PULL_REQUEST_BEHIND_BRANCH ? FAKE_BEHIND_BY : 0,
        conflict: head === FAKE_PULL_REQUEST_CONFLICT_BRANCH,
        closedAt: closedState === "open" ? null : new Date().toISOString(),
        closedByLogin: closedState === "merged" ? FAKE_MERGER_LOGIN : null,
        mergeCommitSha: closedState === "merged" ? sha1(`merge:${head}`) : null,
    };
}

function toGithubPullRequest(
    repo: GithubRepositoryRef,
    entry: FakePullRequestState
): GithubPullRequest {
    return {
        number: entry.number,
        url: `https://github.com/${SAMPLE_OWNER}/${repo.name.toLowerCase()}/pull/${entry.number}`,
        title: entry.title,
        draft: entry.draft,
        headRef: entry.head,
        baseRef: entry.base,
        headSha: entry.headSha,
        commits: FAKE_PULL_REQUEST_COMMITS,
        nodeId: `fake-node-${entry.number}`,
        state: entry.state,
        closedAt: entry.closedAt,
        closedByLogin: entry.closedByLogin,
        mergeable: entry.state === "open" ? !entry.conflict : null,
        mergeableState: entry.conflict ? "dirty" : "clean",
        mergeCommitSha: entry.mergeCommitSha,
    };
}

function refuseReservedBranch(head: string): void {
    if (head === FAKE_PULL_REQUEST_PERMISSION_BRANCH) {
        throw new GithubApiError("permission_denied", HTTP_STATUS.FORBIDDEN);
    }
    if (head === FAKE_PULL_REQUEST_REJECTED_BRANCH) {
        throw new GithubApiError(
            "unprocessable",
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    }
}

const alreadyExists = (head: string): boolean =>
    head === FAKE_PULL_REQUEST_MERGED_BRANCH ||
    head === FAKE_PULL_REQUEST_CLOSED_BRANCH;

const FEATURE_BRANCH_PREFIX = "feat/";
const STATUS_LINE = /^status: .*$/m;

/** Merging a feature branch delivers its spec, as a branch that archives it would. */
const deliveredSpec = (content: string): string =>
    content.replace(STATUS_LINE, "status: done");

/**
 * Stands in for the GitHub App while the API runs against the emulator. The logins in
 * `SAMPLE_COLLABORATOR_ROLES` get their listed permission; everyone else is an admin, so
 * whoever ran the seed can import any sample repository as the board owner.
 */
export function createGithubFakeClient(
    permissionCache: GithubPermissionCache = githubPermissionCache
): GithubClient {
    // One process answers in dev and in the e2e run; a second one would keep its own copy.
    const pullRequests = new Map<string, FakePullRequestState>();
    // Git objects written through the Git Database API, keyed by their fake shas.
    const blobs = new Map<string, string>();
    const trees = new Map<string, Record<string, string>>();
    const commitTrees = new Map<string, string>();
    const branchCommits = new Map<string, string>();
    const deliveredSpecs = new Set<string>();
    const branchKey = (repo: GithubRepositoryRef, branch: string) =>
        `${repo.owner}/${repo.name}#${branch}`.toLowerCase();

    function writtenFiles(
        repo: GithubRepositoryRef,
        ref: string
    ): Record<string, string> | null {
        const commit = branchCommits.get(branchKey(repo, ref)) ?? ref;
        const tree = commitTrees.get(commit);
        return tree === undefined ? null : (trees.get(tree) ?? null);
    }

    function remember(
        repo: GithubRepositoryRef,
        sample: SampleRepository,
        input: { head: string; base?: string; title?: string; draft?: boolean }
    ): FakePullRequestState {
        const key = stateKey(repo, numberFor(input.head));
        const known = pullRequests.get(key);
        if (known !== undefined) {
            return known;
        }
        const created = initialState(sample, input);
        pullRequests.set(key, created);
        return created;
    }

    function recall(
        repo: GithubRepositoryRef,
        number: number
    ): FakePullRequestState {
        const sample = findSample(repo);
        const known = pullRequests.get(stateKey(repo, number));
        if (known !== undefined) {
            return known;
        }
        const head = RESERVED_BRANCHES.find(
            (branch) => numberFor(branch) === number
        );
        if (head === undefined) {
            throw new GithubApiError("not_found", HTTP_STATUS.NOT_FOUND);
        }
        return remember(repo, sample, { head });
    }

    function writable(
        repo: GithubRepositoryRef,
        number: number
    ): FakePullRequestState {
        const entry = recall(repo, number);
        if (entry.head === FAKE_PULL_REQUEST_PERMISSION_BRANCH) {
            throw new GithubApiError(
                "permission_denied",
                HTTP_STATUS.FORBIDDEN
            );
        }
        return entry;
    }

    return {
        listInstallationRepositories() {
            return settle(() =>
                SAMPLE_REPOSITORIES.map(
                    (sample): GithubRepository => ({
                        installationId: SAMPLE_INSTALLATION_ID,
                        owner: SAMPLE_OWNER,
                        name: sample.name,
                        fullName: `${SAMPLE_OWNER}/${sample.name}`,
                        defaultBranch: sample.defaultBranch,
                        private: sample.private,
                    })
                )
            );
        },

        getBranchHead(repo, branch) {
            return settle(() => {
                const sample = findSample(repo);
                const commit = branchCommits.get(branchKey(repo, branch));
                if (commit !== undefined) {
                    return {
                        sha: commit,
                        treeSha: commitTrees.get(commit) ?? "",
                    };
                }
                if (branch !== sample.defaultBranch) {
                    throw new GithubApiError(
                        "not_found",
                        HTTP_STATUS.NOT_FOUND
                    );
                }
                const treeSha = blobSha(`tree:${repo.name}`);
                trees.set(treeSha, { ...sample.files });
                return { sha: blobSha(`head:${repo.name}`), treeSha };
            });
        },

        createBlob(_repo, base64) {
            return settle(() => {
                const text = Buffer.from(base64, "base64").toString("utf8");
                const sha = blobSha(`blob:${base64}`);
                blobs.set(sha, text);
                return sha;
            });
        },

        createTree(repo, baseTree, entries) {
            return settle(() => {
                findSample(repo);
                const files = { ...(trees.get(baseTree) ?? {}) };
                for (const entry of entries) {
                    files[entry.path] =
                        entry.sha === undefined
                            ? (entry.content ?? "")
                            : (blobs.get(entry.sha) ?? "");
                }
                const sha = blobSha(`tree:${JSON.stringify(files)}`);
                trees.set(sha, files);
                return sha;
            });
        },

        createCommit(repo, input) {
            return settle(() => {
                findSample(repo);
                const sha = blobSha(
                    `commit:${input.tree}:${input.parents.join(",")}:${input.message}`
                );
                commitTrees.set(sha, input.tree);
                return sha;
            });
        },

        createBranchRef(repo, branch, sha) {
            return settle(() => {
                const sample = findSample(repo);
                const key = branchKey(repo, branch);
                if (branchCommits.has(key) || branch === sample.defaultBranch) {
                    return "exists" as const;
                }
                branchCommits.set(key, sha);
                return "created" as const;
            });
        },

        getTree(repo, branch) {
            return settle(() => {
                const sample = findSample(repo);
                const written = writtenFiles(repo, branch);
                const files =
                    written ??
                    (branch === sample.defaultBranch ? sample.files : null);
                if (files === null) {
                    return null;
                }
                return {
                    entries: Object.entries(files).map(([path, content]) => ({
                        path,
                        type: "blob" as const,
                        mode: "100644",
                        sha: blobSha(content),
                    })),
                    truncated: false,
                };
            });
        },

        getRepositoryInstallation(owner, name) {
            return settle(() =>
                owner.toLowerCase() === SAMPLE_OWNER &&
                SAMPLE_REPOSITORIES.some(
                    (sample) => sample.name === name.toLowerCase()
                )
                    ? { installationId: SAMPLE_INSTALLATION_ID }
                    : null
            );
        },

        getRepository(repo) {
            return settle(() => {
                const sample = findSample(repo);
                return {
                    id: SAMPLE_REPOSITORIES.indexOf(sample) + 1,
                    ownerId: SAMPLE_INSTALLATION_ID,
                    defaultBranch: sample.defaultBranch,
                    private: sample.private,
                };
            });
        },

        getPublicRepositoryIds(owner, name) {
            return settle(() => {
                const index = SAMPLE_REPOSITORIES.findIndex(
                    (sample) => sample.name === name.toLowerCase()
                );
                return owner.toLowerCase() === SAMPLE_OWNER && index >= 0
                    ? { id: index + 1, ownerId: SAMPLE_INSTALLATION_ID }
                    : null;
            });
        },

        readFile(repo, path, ref) {
            return settle(() => {
                const sample = findSample(repo);
                const written = writtenFiles(repo, ref);
                const content =
                    written?.[path] ??
                    (ref === sample.defaultBranch
                        ? sample.files[path]
                        : syntheticDraft(path));
                if (content === undefined || content === null) {
                    return null;
                }
                const read =
                    ref === sample.defaultBranch &&
                    deliveredSpecs.has(branchKey(repo, path))
                        ? deliveredSpec(content)
                        : content;
                return { content: read, sha: blobSha(read) };
            });
        },

        readFileUpTo(repo, path, _ref, maxBytes) {
            return settle(() => {
                const sample = findSample(repo);
                if (ARTIFACT_PATH.test(path) && path.includes(".large.")) {
                    return FAKE_LARGE_FILE_BYTES > maxBytes
                        ? {
                              sha: blobSha(path),
                              size: FAKE_LARGE_FILE_BYTES,
                              content: null,
                          }
                        : null;
                }
                const content = sample.files[path] ?? syntheticArtifact(path);
                if (content === null) {
                    return null;
                }
                return {
                    sha: blobSha(content),
                    size: Buffer.byteLength(content, "utf8"),
                    content,
                };
            });
        },

        getCollaboratorRole(repo, username) {
            return settle(() => {
                findSample(repo);
                const fullName = `${repo.owner}/${repo.name}`;
                const cached = permissionCache.get(fullName, username);
                if (cached) {
                    return cached;
                }
                const role =
                    SAMPLE_COLLABORATOR_ROLES[username.toLowerCase()] ??
                    "admin";
                permissionCache.set(fullName, username, role);
                return role;
            });
        },

        createPullRequest(repo, input) {
            return settle(() => {
                const sample = findSample(repo);
                refuseReservedBranch(input.head);
                if (alreadyExists(input.head)) {
                    throw new GithubApiError(
                        "unprocessable",
                        HTTP_STATUS.UNPROCESSABLE_ENTITY
                    );
                }
                return toGithubPullRequest(repo, remember(repo, sample, input));
            });
        },

        findOpenPullRequest(repo, head) {
            return settle(() => {
                const sample = findSample(repo);
                if (
                    head === FAKE_PULL_REQUEST_PERMISSION_BRANCH ||
                    head === FAKE_PULL_REQUEST_REJECTED_BRANCH ||
                    alreadyExists(head)
                ) {
                    return null;
                }
                // Only `revertPullRequest` creates a revert branch.
                if (
                    head.startsWith("revert-") &&
                    !pullRequests.has(stateKey(repo, numberFor(head)))
                ) {
                    return null;
                }
                const entry = remember(repo, sample, { head });
                return entry.state === "open"
                    ? toGithubPullRequest(repo, entry)
                    : null;
            });
        },

        findLatestPullRequest(repo, head) {
            return settle(() => {
                const sample = findSample(repo);
                if (
                    head === FAKE_PULL_REQUEST_PERMISSION_BRANCH ||
                    head === FAKE_PULL_REQUEST_REJECTED_BRANCH
                ) {
                    return null;
                }
                const entry = pullRequests.get(stateKey(repo, numberFor(head)));
                if (entry === undefined && !alreadyExists(head)) {
                    return null;
                }
                return toGithubPullRequest(
                    repo,
                    entry ?? remember(repo, sample, { head })
                );
            });
        },

        getPullRequest(repo, number) {
            return settle(() =>
                toGithubPullRequest(repo, recall(repo, number))
            );
        },

        compareBehindBy(repo, base, headSha) {
            return settle(() => {
                // Only the default branch has moved on in these samples.
                if (base !== findSample(repo).defaultBranch) {
                    return 0;
                }
                const entry = [...pullRequests.values()].find(
                    (candidate) => candidate.headSha === headSha
                );
                return entry?.behindBy ?? 0;
            });
        },

        compareChanges(repo, _base, ref, etag) {
            return settle(() => {
                findSample(repo);
                // With a pull request the comparison is by its head sha, not by the branch name.
                const head =
                    [...pullRequests.values()].find(
                        (candidate) => candidate.headSha === ref
                    )?.head ?? ref;
                if (head === FAKE_CHANGES_MISSING_BRANCH) {
                    return { kind: "missing" as const };
                }
                if (head === FAKE_CHANGES_ERROR_BRANCH) {
                    throw new GithubApiError(
                        "unavailable",
                        HTTP_STATUS.BAD_GATEWAY
                    );
                }
                const fakeEtag = `"fake-${sha1(head)}"`;
                if (etag === fakeEtag) {
                    return { kind: "not_modified" as const };
                }
                return {
                    kind: "ok" as const,
                    etag: fakeEtag,
                    headSha: sha1(`head:${head}`),
                    files: fakeChangedFiles(head),
                };
            });
        },

        listPullRequestFiles(repo, number) {
            return settle(() => fakeChangedFiles(recall(repo, number).head));
        },

        getPullRequestDiffStats(repo, number) {
            return settle(() => {
                const { head } = recall(repo, number);
                if (head === FAKE_CHANGES_MANY_BRANCH) {
                    return {
                        additions: FAKE_MANY_FILES_ADDITIONS,
                        deletions: FAKE_MANY_FILES_DELETIONS,
                        changedFiles: FAKE_MANY_FILES_TOTAL,
                    };
                }
                const files = fakeChangedFiles(head);
                return {
                    additions: files.reduce((sum, f) => sum + f.additions, 0),
                    deletions: files.reduce((sum, f) => sum + f.deletions, 0),
                    changedFiles: files.length,
                };
            });
        },

        listCheckSuites(repo, sha) {
            return settle(() => {
                findSample(repo);
                const entry = [...pullRequests.values()].find(
                    (candidate) => candidate.headSha === sha
                );
                if (entry?.head === FAKE_PULL_REQUEST_NO_CHECKS_BRANCH) {
                    return [];
                }
                return [
                    {
                        id: FAKE_CHECK_SUITE_ID,
                        app: "fake-ci",
                        name: "Fake CI",
                        conclusion:
                            entry?.head ===
                            FAKE_PULL_REQUEST_CHECKS_FAILING_BRANCH
                                ? "failure"
                                : "success",
                        headSha: sha,
                        at: new Date().toISOString(),
                    },
                ];
            });
        },

        listCheckRuns(repo, sha) {
            return settle(() => {
                findSample(repo);
                const entry = [...pullRequests.values()].find(
                    (candidate) => candidate.headSha === sha
                );
                return entry?.head === FAKE_PULL_REQUEST_NO_CHECKS_BRANCH
                    ? []
                    : [
                          {
                              id: FAKE_CHECK_SUITE_ID,
                              suiteId: FAKE_CHECK_SUITE_ID,
                              conclusion:
                                  entry?.head ===
                                  FAKE_PULL_REQUEST_CHECKS_FAILING_BRANCH
                                      ? "failure"
                                      : "success",
                              url: `https://github.com/${repo.owner}/${repo.name}/actions/runs/${FAKE_CHECK_SUITE_ID}`,
                          },
                      ];
            });
        },

        listCommitStatuses(repo) {
            return settle(() => {
                findSample(repo);
                return [];
            });
        },

        markReadyForReview(repo, nodeId) {
            return settle(() => {
                const number = Number.parseInt(
                    nodeId.replace("fake-node-", ""),
                    10
                );
                writable(repo, number).draft = false;
            });
        },

        revertPullRequest(repo, input) {
            return settle(() => {
                const sample = findSample(repo);
                const original = writable(
                    repo,
                    Number.parseInt(input.nodeId.replace("fake-node-", ""), 10)
                );
                if (original.head === FAKE_REVERT_DENIED_BRANCH) {
                    throw new GithubApiError(
                        "permission_denied",
                        HTTP_STATUS.FORBIDDEN
                    );
                }
                if (
                    original.head === FAKE_REVERT_CONFLICT_BRANCH ||
                    original.state !== "merged"
                ) {
                    throw new GithubApiError(
                        "unprocessable",
                        HTTP_STATUS.UNPROCESSABLE_ENTITY
                    );
                }
                const name = `revert-${original.number}-${original.head}`;
                let head = name;
                for (
                    let attempt = 2;
                    pullRequests.get(stateKey(repo, numberFor(head)))?.state ===
                    "closed";
                    attempt += 1
                ) {
                    head = `${name}-${attempt}`;
                }
                return toGithubPullRequest(
                    repo,
                    remember(repo, sample, {
                        head,
                        base: original.base,
                        title: `Revert "${original.title}"`,
                    })
                );
            });
        },

        updatePullRequestBranch(repo, number, expectedHeadSha) {
            return settle(() => {
                const entry = writable(repo, number);
                if (entry.headSha !== expectedHeadSha || entry.conflict) {
                    throw new GithubApiError(
                        "unprocessable",
                        HTTP_STATUS.UNPROCESSABLE_ENTITY
                    );
                }
                entry.behindBy = 0;
                entry.headSha = sha1(`head:${entry.head}:updated`);
            });
        },

        mergePullRequest(repo, number, input) {
            return settle(() => {
                const entry = writable(repo, number);
                if (
                    entry.head === FAKE_PULL_REQUEST_HEAD_MOVED_BRANCH ||
                    entry.headSha !== input.sha
                ) {
                    throw new GithubApiError(
                        "head_changed",
                        HTTP_STATUS.CONFLICT
                    );
                }
                if (entry.draft || entry.conflict || entry.state !== "open") {
                    throw new GithubApiError(
                        "not_mergeable",
                        HTTP_STATUS.METHOD_NOT_ALLOWED
                    );
                }
                entry.state = "merged";
                entry.closedAt = new Date().toISOString();
                entry.closedByLogin = FAKE_BOT_LOGIN;
                entry.mergeCommitSha = sha1(`merge:${entry.head}`);
                if (
                    entry.base === findSample(repo).defaultBranch &&
                    entry.head.startsWith(FEATURE_BRANCH_PREFIX)
                ) {
                    const slug = entry.head.slice(FEATURE_BRANCH_PREFIX.length);
                    deliveredSpecs.add(
                        branchKey(repo, `specs/features/${slug}.md`)
                    );
                }
                return { sha: entry.mergeCommitSha };
            });
        },

        deleteBranchRef(repo, branch) {
            return settle(() => {
                findSample(repo);
                branchCommits.delete(branchKey(repo, branch));
            });
        },

        mergeBranch(repo, { base }) {
            return settle(() => {
                findSample(repo);
                return base.endsWith("-conflict") ? "conflict" : "up_to_date";
            });
        },

        updatePullRequest(repo, number, input) {
            return settle(() => {
                const entry = writable(repo, number);
                entry.base = input.base ?? entry.base;
                if (input.state !== undefined && entry.state !== "merged") {
                    entry.state = input.state;
                    entry.closedAt =
                        input.state === "closed"
                            ? new Date().toISOString()
                            : null;
                    entry.closedByLogin =
                        input.state === "closed" ? FAKE_BOT_LOGIN : null;
                }
                return toGithubPullRequest(repo, entry);
            });
        },

        getMergeSettings(repo) {
            return settle(() => {
                findSample(repo);
                return { allowMergeCommit: true };
            });
        },

        getBranchRules(repo) {
            return settle(() => {
                findSample(repo);
                return [];
            });
        },

        getCommitParents(repo, sha) {
            return settle(() => {
                const sample = findSample(repo);
                const base = sha1(`base:${sample.defaultBranch}`);
                const merged = [...pullRequests.values()].find(
                    (entry) => entry.mergeCommitSha === sha
                );
                return merged ? [base, merged.headSha] : [base];
            });
        },
    };
}

export const githubFakeClient = createGithubFakeClient();
