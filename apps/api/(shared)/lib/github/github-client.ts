import type {
    GithubRepoRole,
    PullRequestMergeMethod,
} from "@repo/kanban-contract";
import { env } from "@/env";
import {
    githubAppCredentials,
    resolveGithubClientMode,
} from "./github-app-config";
import { githubFakeClient } from "./github-fake-client";
import { createGithubRestClient } from "./github-rest-client";

export type GithubRepositoryRef = {
    installationId: number;
    owner: string;
    name: string;
};

export type GithubRepository = GithubRepositoryRef & {
    fullName: string;
    defaultBranch: string;
    private: boolean;
};

export type GithubFile = { content: string; sha: string };

/** `content` is `null` when the file is over the cap or GitHub withheld its body. */
export type GithubFileReadout = {
    sha: string;
    size: number;
    content: string | null;
};

export type GithubPullRequest = {
    number: number;
    url: string;
    title: string;
    draft: boolean;
    headRef: string;
    baseRef: string;
    headSha: string;
    commits: number | null;
    nodeId: string | null;
    state: "open" | "merged" | "closed";
    closedAt: string | null;
    /** Who merged it; GitHub does not say who closed a pull request without merging. */
    closedByLogin: string | null;
    /** `null` while GitHub still computes it; also `null` on listings, which do not carry it. */
    mergeable: boolean | null;
    mergeableState: string | null;
    /** The commit the merge left on the base; `null` while the pull request is not merged. */
    mergeCommitSha: string | null;
};

/** The latest check suite of one GitHub App on a commit. */
export type GithubCheckSuite = {
    id: number;
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    at: string;
};

export type GithubCommitStatus = {
    context: string;
    state: string;
    description: string | null;
    url: string | null;
    headSha: string;
    at: string;
};

export type GithubCheckRun = {
    id: number;
    suiteId: number | null;
    conclusion: string | null;
    url: string | null;
};

export type GithubPullRequestInput = {
    head: string;
    base: string;
    title: string;
    body: string;
    draft: boolean;
};

export type GithubChangedFile = {
    filename: string;
    previousFilename: string | null;
    status: string;
    additions: number;
    deletions: number;
};

export type GithubCompareResult =
    | { kind: "not_modified" }
    | { kind: "missing" }
    | {
          kind: "ok";
          etag: string | null;
          headSha: string;
          files: GithubChangedFile[];
      };

export type GithubDiffStats = {
    additions: number;
    deletions: number;
    changedFiles: number;
};

export type GithubRepositoryDetails = {
    id: number;
    ownerId: number;
    defaultBranch: string;
    private: boolean;
};

export type GithubTreeEntry = {
    path: string;
    type: "blob" | "tree";
    mode: string;
    /** The git object id; for a blob, the same `sha` that `readFile` answers. */
    sha: string;
};

export type GithubNewTreeEntry = {
    path: string;
    mode: string;
    /** Text goes inline; binary goes through `createBlob` and comes back as `sha`. */
    content?: string;
    sha?: string;
};

export type GithubTree = { entries: GithubTreeEntry[]; truncated: boolean };

export type GithubBranchMerge =
    | "merged"
    | "up_to_date"
    | "conflict"
    | "refused";

export type GithubClient = {
    /** `null` when the branch does not exist. */
    getTree(
        repo: GithubRepositoryRef,
        branch: string
    ): Promise<GithubTree | null>;
    getBranchHead(
        repo: GithubRepositoryRef,
        branch: string
    ): Promise<{ sha: string; treeSha: string }>;
    createBlob(repo: GithubRepositoryRef, base64: string): Promise<string>;
    createTree(
        repo: GithubRepositoryRef,
        baseTree: string,
        entries: GithubNewTreeEntry[]
    ): Promise<string>;
    createCommit(
        repo: GithubRepositoryRef,
        input: { message: string; tree: string; parents: string[] }
    ): Promise<string>;
    /** `"exists"` when the branch is already there. */
    createBranchRef(
        repo: GithubRepositoryRef,
        branch: string,
        sha: string
    ): Promise<"created" | "exists">;
    listInstallationRepositories(): Promise<GithubRepository[]>;
    /** Authenticated as the App itself: `null` when the App is not installed or the repository does not exist. */
    getRepositoryInstallation(
        owner: string,
        name: string
    ): Promise<{ installationId: number } | null>;
    getRepository(
        repo: GithubRepositoryRef
    ): Promise<GithubRepositoryDetails | null>;
    /** Ids of a public repository and its owner, read as the App; `null` when it is private or missing. */
    getPublicRepositoryIds(
        owner: string,
        name: string
    ): Promise<{ id: number; ownerId: number } | null>;
    readFile(
        repo: GithubRepositoryRef,
        path: string,
        ref: string
    ): Promise<GithubFile | null>;
    readFileUpTo(
        repo: GithubRepositoryRef,
        path: string,
        ref: string,
        maxBytes: number
    ): Promise<GithubFileReadout | null>;
    getCollaboratorRole(
        repo: GithubRepositoryRef,
        username: string
    ): Promise<GithubRepoRole>;
    createPullRequest(
        repo: GithubRepositoryRef,
        input: GithubPullRequestInput
    ): Promise<GithubPullRequest>;
    findOpenPullRequest(
        repo: GithubRepositoryRef,
        head: string
    ): Promise<GithubPullRequest | null>;
    getPullRequest(
        repo: GithubRepositoryRef,
        number: number
    ): Promise<GithubPullRequest>;
    findLatestPullRequest(
        repo: GithubRepositoryRef,
        head: string
    ): Promise<GithubPullRequest | null>;
    compareBehindBy(
        repo: GithubRepositoryRef,
        base: string,
        headSha: string
    ): Promise<number>;
    compareChanges(
        repo: GithubRepositoryRef,
        base: string,
        head: string,
        etag: string | null
    ): Promise<GithubCompareResult>;
    listPullRequestFiles(
        repo: GithubRepositoryRef,
        number: number
    ): Promise<GithubChangedFile[]>;
    getPullRequestDiffStats(
        repo: GithubRepositoryRef,
        number: number
    ): Promise<GithubDiffStats>;
    listCheckSuites(
        repo: GithubRepositoryRef,
        sha: string
    ): Promise<GithubCheckSuite[]>;
    listCommitStatuses(
        repo: GithubRepositoryRef,
        sha: string
    ): Promise<GithubCommitStatus[]>;
    listCheckRuns(
        repo: GithubRepositoryRef,
        sha: string
    ): Promise<GithubCheckRun[]>;
    markReadyForReview(
        repo: GithubRepositoryRef,
        nodeId: string
    ): Promise<void>;
    /** Opens, ready for review, the pull request that undoes the merged one of `nodeId`. */
    revertPullRequest(
        repo: GithubRepositoryRef,
        input: { nodeId: string; body: string }
    ): Promise<GithubPullRequest>;
    updatePullRequestBranch(
        repo: GithubRepositoryRef,
        number: number,
        expectedHeadSha: string
    ): Promise<void>;
    mergePullRequest(
        repo: GithubRepositoryRef,
        number: number,
        input: { sha: string; method: PullRequestMergeMethod }
    ): Promise<{ sha: string | null }>;
    /** A branch that is already gone counts as deleted. */
    deleteBranchRef(repo: GithubRepositoryRef, branch: string): Promise<void>;
    /** Merges `head` into `base` with no pull request; `refused` is a repository rule or a missing permission. */
    mergeBranch(
        repo: GithubRepositoryRef,
        input: { base: string; head: string }
    ): Promise<GithubBranchMerge>;
    updatePullRequest(
        repo: GithubRepositoryRef,
        number: number,
        input: { state?: "open" | "closed"; base?: string; body?: string }
    ): Promise<GithubPullRequest>;
    getMergeSettings(
        repo: GithubRepositoryRef
    ): Promise<{ allowMergeCommit: boolean }>;
    /** The types of the rules that apply to the branch, whether it exists yet or not. */
    getBranchRules(
        repo: GithubRepositoryRef,
        branch: string
    ): Promise<string[]>;
    getCommitParents(repo: GithubRepositoryRef, sha: string): Promise<string[]>;
};

let restClient: GithubClient | null = null;

/**
 * `null` means the App is not configured outside the emulator: answer with
 * `githubAppNotConfiguredResponse()`. Errors thrown by the client are `GithubApiError`,
 * turned into a response by `githubErrorResponse()`.
 */
export function getGithubClient(): GithubClient | null {
    switch (resolveGithubClientMode(env)) {
        case "app": {
            const credentials = githubAppCredentials(env);
            if (credentials && !restClient) {
                restClient = createGithubRestClient(credentials);
            }
            return restClient;
        }
        case "fake":
            return githubFakeClient;
        default:
            return null;
    }
}
