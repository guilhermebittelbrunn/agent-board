import { GITHUB_REPO_ROLES, type GithubRepoRole } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { z } from "zod";
import type { GithubAppCredentials } from "./github-app-config";
import { createAppJwt } from "./github-app-jwt";
import type {
    GithubChangedFile,
    GithubClient,
    GithubFile,
    GithubPullRequest,
    GithubRepository,
    GithubRepositoryRef,
} from "./github-client";
import { GithubApiError, type GithubApiErrorKind } from "./github-errors";
import {
    createInstallationTokenCache,
    type InstallationTokenCache,
} from "./github-installation-tokens";
import {
    type GithubPermissionCache,
    githubPermissionCache,
} from "./github-permission-cache";

const GITHUB_API_ORIGIN = "https://api.github.com";
const GITHUB_API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 10_000;
const GIT_WRITE_TIMEOUT_MS = 30_000;
const MS_PER_SECOND = 1000;
// GitHub serves at most 100 items per page.
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const MAX_PULL_REQUEST_FILE_PAGES = 3;
const NEXT_PAGE_LINK = /<([^>]+)>;\s*rel="next"/;

const installationsSchema = z.array(z.object({ id: z.number().int() }));

const installationRepositoriesSchema = z.object({
    repositories: z.array(
        z.object({
            name: z.string(),
            full_name: z.string(),
            owner: z.object({ login: z.string() }),
            default_branch: z.string(),
            private: z.boolean(),
        })
    ),
});

const installationSchema = z.object({ id: z.number().int() });

const repositoryDetailsSchema = z.object({
    id: z.number().int(),
    owner: z.object({ id: z.number().int() }),
    default_branch: z.string(),
    private: z.boolean(),
});

const treeSchema = z.object({
    tree: z.array(
        z.object({
            path: z.string(),
            type: z.string(),
            mode: z.string(),
            sha: z.string(),
        })
    ),
    truncated: z.boolean(),
});

const shaSchema = z.object({ sha: z.string().min(1) });

const mergeSettingsSchema = z.object({
    allow_merge_commit: z.boolean().optional(),
});

const branchRulesSchema = z.array(z.object({ type: z.string() }));

const commitParentsSchema = z.object({
    parents: z.array(z.object({ sha: z.string().min(1) })),
});

const branchHeadSchema = z.object({
    object: z.object({ sha: z.string().min(1) }),
});

const commitTreeSchema = z.object({
    tree: z.object({ sha: z.string().min(1) }),
});

const accessTokenSchema = z.object({
    token: z.string().min(1),
    expires_at: z.string(),
});

const contentSchema = z.union([
    z.object({
        type: z.literal("file"),
        content: z.string(),
        encoding: z.literal("base64"),
        sha: z.string(),
    }),
    z.object({ type: z.string() }),
    z.array(z.unknown()),
]);

const sizedContentSchema = z.union([
    z.object({
        type: z.literal("file"),
        sha: z.string(),
        size: z.number().int().nonnegative(),
        encoding: z.string(),
        content: z.string(),
    }),
    z.object({ type: z.string() }),
    z.array(z.unknown()),
]);

const collaboratorPermissionSchema = z.object({
    permission: z.enum(["admin", "write", "read", "none"]),
    role_name: z.string().optional(),
});

const pullRequestSchema = z.object({
    number: z.number().int(),
    html_url: z.string(),
    title: z.string(),
    draft: z.boolean().optional(),
    head: z.object({ ref: z.string(), sha: z.string() }),
    base: z.object({ ref: z.string() }),
    commits: z.number().int().optional(),
    node_id: z.string().optional(),
    state: z.enum(["open", "closed"]).optional(),
    merged: z.boolean().optional(),
    merged_at: z.string().nullish(),
    merged_by: z.object({ login: z.string() }).nullish(),
    closed_at: z.string().nullish(),
    mergeable: z.boolean().nullish(),
    mergeable_state: z.string().nullish(),
    merge_commit_sha: z.string().nullish(),
});

const mergeResponseSchema = z.object({ sha: z.string().nullish() });

const compareSchema = z.object({ behind_by: z.number().int() });

const changedFileSchema = z.object({
    filename: z.string(),
    previous_filename: z.string().optional(),
    status: z.string(),
    additions: z.number().int().nonnegative(),
    deletions: z.number().int().nonnegative(),
});

const compareChangesSchema = z.object({
    merge_base_commit: z.object({ sha: z.string() }),
    commits: z.array(z.object({ sha: z.string() })),
    files: z.array(changedFileSchema).optional(),
});

const pullRequestStatsSchema = z.object({
    additions: z.number().int(),
    deletions: z.number().int(),
    changed_files: z.number().int(),
});

const checkSuitesSchema = z.object({
    check_suites: z.array(
        z.object({
            id: z.number().int(),
            head_sha: z.string(),
            status: z.string().nullish(),
            conclusion: z.string().nullish(),
            updated_at: z.string().nullish(),
            latest_check_runs_count: z.number().int().optional(),
            app: z.object({ slug: z.string(), name: z.string().nullish() }),
        })
    ),
});

const commitStatusSchema = z.object({
    sha: z.string(),
    statuses: z.array(
        z.object({
            context: z.string(),
            state: z.string(),
            description: z.string().nullish(),
            target_url: z.string().nullish(),
            updated_at: z.string().nullish(),
        })
    ),
});

const checkRunsSchema = z.object({
    check_runs: z.array(
        z.object({
            id: z.number().int(),
            conclusion: z.string().nullish(),
            html_url: z.string().nullish(),
            check_suite: z.object({ id: z.number().int() }).nullish(),
        })
    ),
});

const graphqlSchema = z.object({
    errors: z.array(z.object({ type: z.string().nullish() })).nullish(),
});

const MARK_READY_MUTATION =
    "mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { id } } }";

const REVERT_MUTATION =
    "mutation($id: ID!, $body: String!) { revertPullRequest(input: { pullRequestId: $id, body: $body, draft: false }) { revertPullRequest { id number url title isDraft headRefName headRefOid baseRefName commits { totalCount } } } }";

const revertSchema = graphqlSchema.extend({
    data: z
        .object({
            revertPullRequest: z
                .object({
                    revertPullRequest: z
                        .object({
                            id: z.string(),
                            number: z.number().int(),
                            url: z.string(),
                            title: z.string(),
                            isDraft: z.boolean(),
                            headRefName: z.string(),
                            headRefOid: z.string(),
                            baseRefName: z.string(),
                            commits: z.object({ totalCount: z.number().int() }),
                        })
                        .nullish(),
                })
                .nullish(),
        })
        .nullish(),
});

const GRAPHQL_ERROR_KINDS = new Map<string, GithubApiErrorKind>(
    Object.entries({
        FORBIDDEN: "permission_denied",
        RATE_LIMITED: "rate_limited",
    } as const)
);

/** GraphQL answers 200 and lists what failed; `type` is not always there. */
function graphqlFailure(
    errors: z.infer<typeof graphqlSchema>["errors"],
    status: number
): GithubApiError | null {
    const [first] = errors ?? [];
    if (first === undefined) {
        return null;
    }
    const kind = GRAPHQL_ERROR_KINDS.get(first.type ?? "") ?? "unprocessable";
    return new GithubApiError(kind, status);
}

function stateOf(
    body: z.infer<typeof pullRequestSchema>
): GithubPullRequest["state"] {
    if (body.merged === true || body.merged_at) {
        return "merged";
    }
    return body.state === "closed" ? "closed" : "open";
}

const toPullRequest = (
    body: z.infer<typeof pullRequestSchema>
): GithubPullRequest => ({
    number: body.number,
    url: body.html_url,
    title: body.title,
    draft: body.draft ?? false,
    headRef: body.head.ref,
    baseRef: body.base.ref,
    headSha: body.head.sha,
    commits: body.commits ?? null,
    nodeId: body.node_id ?? null,
    state: stateOf(body),
    closedAt: body.closed_at ?? null,
    closedByLogin: body.merged_by?.login ?? null,
    mergeable: body.mergeable ?? null,
    mergeableState: body.mergeable_state ?? null,
    mergeCommitSha:
        stateOf(body) === "merged" ? (body.merge_commit_sha ?? null) : null,
});

const toChangedFile = (
    file: z.infer<typeof changedFileSchema>
): GithubChangedFile => ({
    filename: file.filename,
    previousFilename: file.previous_filename ?? null,
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
});

type Auth = { scheme: "Bearer" | "token"; credential: string };

function isRateLimited(response: Response): boolean {
    return (
        (response.status === HTTP_STATUS.FORBIDDEN ||
            response.status === HTTP_STATUS.TOO_MANY_REQUESTS) &&
        (response.headers.get("x-ratelimit-remaining") === "0" ||
            response.headers.has("retry-after"))
    );
}

/**
 * A 403 that is not a quota is GitHub saying the installation cannot reach the resource
 * ("Resource not accessible by integration"), which for the caller is the same as the
 * repository not being there.
 */
function classify(response: Response): GithubApiError {
    if (response.status === HTTP_STATUS.UNAUTHORIZED) {
        logEvent("github", "app-credentials-rejected");
        return new GithubApiError("credentials_rejected", response.status);
    }
    if (isRateLimited(response)) {
        return new GithubApiError("rate_limited", response.status);
    }
    if (
        response.status === HTTP_STATUS.NOT_FOUND ||
        response.status === HTTP_STATUS.FORBIDDEN
    ) {
        return new GithubApiError("not_found", response.status);
    }
    return new GithubApiError("unavailable", response.status);
}

/**
 * On a write, a 403 that is not a quota means the installation lacks the permission (it can
 * read the repository, or the write would be a 404), and a 422 is GitHub refusing the content.
 */
function classifyWrite(response: Response): GithubApiError {
    if (response.status === HTTP_STATUS.FORBIDDEN && !isRateLimited(response)) {
        return new GithubApiError("permission_denied", response.status);
    }
    if (response.status === HTTP_STATUS.UNPROCESSABLE_ENTITY) {
        return new GithubApiError("unprocessable", response.status);
    }
    if (response.status === HTTP_STATUS.CONFLICT) {
        return new GithubApiError("head_changed", response.status);
    }
    if (response.status === HTTP_STATUS.METHOD_NOT_ALLOWED) {
        return new GithubApiError("not_mergeable", response.status);
    }
    return classify(response);
}

function nextPageUrl(response: Response): string | null {
    const match = response.headers.get("link")?.match(NEXT_PAGE_LINK);
    if (!match) {
        return null;
    }
    // A token is attached to the next request, so it never leaves GitHub's API host.
    const url = new URL(match[1]);
    return url.origin === GITHUB_API_ORIGIN ? url.toString() : null;
}

const encodeFilePath = (path: string): string =>
    path
        .split("/")
        .filter(Boolean)
        .map((segment) => encodeURIComponent(segment))
        .join("/");

const repositoryPath = ({ owner, name }: GithubRepositoryRef): string =>
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;

function roleFromPermission(
    permission: z.infer<typeof collaboratorPermissionSchema>
): GithubRepoRole {
    const roleName = permission.role_name as GithubRepoRole | undefined;
    if (roleName && GITHUB_REPO_ROLES.includes(roleName)) {
        return roleName;
    }
    return permission.permission;
}

export type GithubRestClientOptions = {
    permissionCache?: GithubPermissionCache;
    now?: () => number;
};

export function createGithubRestClient(
    credentials: GithubAppCredentials,
    {
        permissionCache = githubPermissionCache,
        now = Date.now,
    }: GithubRestClientOptions = {}
): GithubClient {
    // biome-ignore lint/nursery/useMaxParams: one request helper, the headers are the only optional tail.
    async function send(
        url: string,
        auth: Auth,
        method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
        body?: unknown,
        extraHeaders: Record<string, string> = {},
        timeoutMs = REQUEST_TIMEOUT_MS
    ): Promise<Response> {
        let response: Response;
        try {
            response = await fetch(url, {
                method,
                headers: {
                    Accept: "application/vnd.github+json",
                    Authorization: `${auth.scheme} ${auth.credential}`,
                    "User-Agent": "agent-board",
                    "X-GitHub-Api-Version": GITHUB_API_VERSION,
                    ...(body === undefined
                        ? {}
                        : { "Content-Type": "application/json" }),
                    ...extraHeaders,
                },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
                signal: AbortSignal.timeout(timeoutMs),
            });
        } catch {
            throw new GithubApiError("unavailable");
        }
        return response;
    }

    async function readJson<T>(
        response: Response,
        schema: z.ZodType<T>
    ): Promise<T> {
        const parsed = schema.safeParse(
            await response.json().catch(() => null)
        );
        if (!parsed.success) {
            throw new GithubApiError("unavailable", response.status);
        }
        return parsed.data;
    }

    // A malformed key makes `sign` throw; it is the same failure as a key GitHub refuses.
    function appAuth(): Auth {
        try {
            return {
                scheme: "Bearer",
                credential: createAppJwt(
                    credentials,
                    Math.floor(now() / MS_PER_SECOND)
                ),
            };
        } catch {
            logEvent("github", "app-credentials-rejected");
            throw new GithubApiError("credentials_rejected");
        }
    }

    const tokens: InstallationTokenCache = createInstallationTokenCache(
        async (installationId) => {
            const response = await send(
                `${GITHUB_API_ORIGIN}/app/installations/${installationId}/access_tokens`,
                appAuth(),
                "POST"
            );
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, accessTokenSchema);
            return {
                token: body.token,
                expiresAt: Date.parse(body.expires_at),
            };
        },
        now
    );

    const installationAuth = async (installationId: number): Promise<Auth> => ({
        scheme: "token",
        credential: await tokens.get(installationId),
    });

    async function paginate<T>(
        firstUrl: string,
        auth: () => Auth | Promise<Auth>,
        readPage: (response: Response) => Promise<T[]>,
        maxPages = MAX_PAGES
    ): Promise<T[]> {
        const items: T[] = [];
        let url: string | null = firstUrl;
        for (let page = 0; url && page < maxPages; page++) {
            const response = await send(url, await auth());
            if (!response.ok) {
                throw classify(response);
            }
            items.push(...(await readPage(response)));
            url = nextPageUrl(response);
        }
        if (url) {
            logEvent("github", "pagination-truncated", {
                maxItems: maxPages * PAGE_SIZE,
            });
        }
        return items;
    }

    return {
        async listInstallationRepositories() {
            const installations = await paginate(
                `${GITHUB_API_ORIGIN}/app/installations?per_page=${PAGE_SIZE}`,
                appAuth,
                (response) => readJson(response, installationsSchema)
            );

            const repositories: GithubRepository[] = [];
            for (const { id: installationId } of installations) {
                const page = await paginate(
                    `${GITHUB_API_ORIGIN}/installation/repositories?per_page=${PAGE_SIZE}`,
                    () => installationAuth(installationId),
                    async (response) =>
                        (
                            await readJson(
                                response,
                                installationRepositoriesSchema
                            )
                        ).repositories
                );
                for (const repository of page) {
                    repositories.push({
                        installationId,
                        owner: repository.owner.login,
                        name: repository.name,
                        fullName: repository.full_name,
                        defaultBranch: repository.default_branch,
                        private: repository.private,
                    });
                }
            }
            return repositories;
        },

        async getTree(repo, branch) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
                await installationAuth(repo.installationId)
            );
            if (
                response.status === HTTP_STATUS.NOT_FOUND ||
                response.status === HTTP_STATUS.CONFLICT
            ) {
                return null;
            }
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, treeSchema);
            return {
                entries: body.tree.flatMap((entry) =>
                    entry.type === "blob" || entry.type === "tree"
                        ? [
                              {
                                  path: entry.path,
                                  type: entry.type,
                                  mode: entry.mode,
                                  sha: entry.sha,
                              },
                          ]
                        : []
                ),
                truncated: body.truncated,
            };
        },

        async getBranchHead(repo, branch) {
            const auth = await installationAuth(repo.installationId);
            const refResponse = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/ref/heads/${encodeFilePath(branch)}`,
                auth
            );
            if (!refResponse.ok) {
                throw classify(refResponse);
            }
            const head = await readJson(refResponse, branchHeadSchema);
            const commitResponse = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/commits/${head.object.sha}`,
                auth
            );
            if (!commitResponse.ok) {
                throw classify(commitResponse);
            }
            const commit = await readJson(commitResponse, commitTreeSchema);
            return { sha: head.object.sha, treeSha: commit.tree.sha };
        },

        async createBlob(repo, base64) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/blobs`,
                await installationAuth(repo.installationId),
                "POST",
                { content: base64, encoding: "base64" },
                {},
                GIT_WRITE_TIMEOUT_MS
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            return (await readJson(response, shaSchema)).sha;
        },

        async createTree(repo, baseTree, entries) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/trees`,
                await installationAuth(repo.installationId),
                "POST",
                {
                    base_tree: baseTree,
                    tree: entries.map((entry) => ({
                        path: entry.path,
                        mode: entry.mode,
                        type: "blob",
                        ...(entry.sha === undefined
                            ? { content: entry.content ?? "" }
                            : { sha: entry.sha }),
                    })),
                },
                {},
                GIT_WRITE_TIMEOUT_MS
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            return (await readJson(response, shaSchema)).sha;
        },

        async createCommit(repo, input) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/commits`,
                await installationAuth(repo.installationId),
                "POST",
                input
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            return (await readJson(response, shaSchema)).sha;
        },

        async createBranchRef(repo, branch, sha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/refs`,
                await installationAuth(repo.installationId),
                "POST",
                { ref: `refs/heads/${branch}`, sha }
            );
            if (response.status === HTTP_STATUS.UNPROCESSABLE_ENTITY) {
                return "exists";
            }
            if (!response.ok) {
                throw classifyWrite(response);
            }
            return "created";
        },

        async getRepositoryInstallation(owner, name) {
            const response = await send(
                `${GITHUB_API_ORIGIN}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/installation`,
                appAuth()
            );
            if (response.status === HTTP_STATUS.NOT_FOUND) {
                return null;
            }
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, installationSchema);
            return { installationId: body.id };
        },

        async getRepository(repo) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}`,
                await installationAuth(repo.installationId)
            );
            if (response.status === HTTP_STATUS.NOT_FOUND) {
                return null;
            }
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, repositoryDetailsSchema);
            return {
                id: body.id,
                ownerId: body.owner.id,
                defaultBranch: body.default_branch,
                private: body.private,
            };
        },

        async getPublicRepositoryIds(owner, name) {
            const response = await send(
                `${GITHUB_API_ORIGIN}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
                appAuth()
            );
            if (!response.ok) {
                return null;
            }
            const body = await readJson(response, repositoryDetailsSchema);
            return body.private
                ? null
                : { id: body.id, ownerId: body.owner.id };
        },

        async readFile(repo, path, ref): Promise<GithubFile | null> {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/contents/${encodeFilePath(path)}?ref=${encodeURIComponent(ref)}`,
                await installationAuth(repo.installationId)
            );
            if (response.status === HTTP_STATUS.NOT_FOUND) {
                return null;
            }
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, contentSchema);
            if (Array.isArray(body) || !("content" in body)) {
                return null;
            }
            return {
                content: Buffer.from(body.content, "base64").toString("utf8"),
                sha: body.sha,
            };
        },

        async readFileUpTo(repo, path, ref, maxBytes) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/contents/${encodeFilePath(path)}?ref=${encodeURIComponent(ref)}`,
                await installationAuth(repo.installationId)
            );
            if (response.status === HTTP_STATUS.NOT_FOUND) {
                return null;
            }
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, sizedContentSchema);
            if (Array.isArray(body) || !("sha" in body)) {
                return null;
            }
            // Between 1 and 100 MB the Contents API answers `encoding: "none"` with an empty body.
            if (body.size > maxBytes || body.encoding !== "base64") {
                return { sha: body.sha, size: body.size, content: null };
            }
            return {
                sha: body.sha,
                size: body.size,
                content: Buffer.from(body.content, "base64").toString("utf8"),
            };
        },

        async getCollaboratorRole(repo, username) {
            const fullName = `${repo.owner}/${repo.name}`;
            const cached = permissionCache.get(fullName, username);
            if (cached) {
                return cached;
            }

            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/collaborators/${encodeURIComponent(username)}/permission`,
                await installationAuth(repo.installationId)
            );
            let role: GithubRepoRole;
            if (response.status === HTTP_STATUS.NOT_FOUND) {
                role = "none";
            } else if (response.ok) {
                role = roleFromPermission(
                    await readJson(response, collaboratorPermissionSchema)
                );
            } else {
                throw classify(response);
            }

            permissionCache.set(fullName, username, role);
            return role;
        },

        async createPullRequest(repo, input) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls`,
                await installationAuth(repo.installationId),
                "POST",
                input
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            return toPullRequest(await readJson(response, pullRequestSchema));
        },

        async findOpenPullRequest(repo, head) {
            const query = new URLSearchParams({
                head: `${repo.owner}:${head}`,
                state: "open",
                per_page: "1",
            });
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls?${query.toString()}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const [first] = await readJson(
                response,
                z.array(pullRequestSchema)
            );
            return first === undefined ? null : toPullRequest(first);
        },

        async getPullRequest(repo, number) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls/${number}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            return toPullRequest(await readJson(response, pullRequestSchema));
        },

        async findLatestPullRequest(repo, head) {
            const query = new URLSearchParams({
                head: `${repo.owner}:${head}`,
                state: "all",
                per_page: "1",
            });
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls?${query.toString()}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const [first] = await readJson(
                response,
                z.array(pullRequestSchema)
            );
            return first === undefined ? null : toPullRequest(first);
        },

        async compareBehindBy(repo, base, headSha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/compare/${encodeURIComponent(base)}...${encodeURIComponent(headSha)}?per_page=1`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            return (await readJson(response, compareSchema)).behind_by;
        },

        async compareChanges(repo, base, head, etag) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/compare/${encodeFilePath(base)}...${encodeFilePath(head)}`,
                await installationAuth(repo.installationId),
                "GET",
                undefined,
                etag ? { "If-None-Match": etag } : {}
            );
            if (response.status === HTTP_STATUS.NOT_MODIFIED) {
                return { kind: "not_modified" };
            }
            if (response.status === HTTP_STATUS.NOT_FOUND) {
                return { kind: "missing" };
            }
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, compareChangesSchema);
            return {
                kind: "ok",
                etag: response.headers.get("etag"),
                headSha: body.commits.at(-1)?.sha ?? body.merge_base_commit.sha,
                files: (body.files ?? []).map(toChangedFile),
            };
        },

        async listPullRequestFiles(repo, number) {
            return await paginate(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls/${number}/files?per_page=${PAGE_SIZE}`,
                () => installationAuth(repo.installationId),
                async (response) =>
                    (await readJson(response, z.array(changedFileSchema))).map(
                        toChangedFile
                    ),
                MAX_PULL_REQUEST_FILE_PAGES
            );
        },

        async getPullRequestDiffStats(repo, number) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls/${number}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, pullRequestStatsSchema);
            return {
                additions: body.additions,
                deletions: body.deletions,
                changedFiles: body.changed_files,
            };
        },

        async listCheckSuites(repo, sha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/commits/${encodeURIComponent(sha)}/check-suites`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, checkSuitesSchema);
            return body.check_suites
                .filter((suite) => suite.latest_check_runs_count !== 0)
                .map((suite) => ({
                    id: suite.id,
                    app: suite.app.slug,
                    name: suite.app.name ?? suite.app.slug,
                    conclusion:
                        suite.status === "completed" && suite.conclusion
                            ? suite.conclusion
                            : "in_progress",
                    headSha: suite.head_sha,
                    at: suite.updated_at ?? new Date(now()).toISOString(),
                }));
        },

        async listCommitStatuses(repo, sha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/commits/${encodeURIComponent(sha)}/status`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, commitStatusSchema);
            return body.statuses.map((status) => ({
                context: status.context,
                state: status.state,
                description: status.description ?? null,
                url: status.target_url ?? null,
                headSha: body.sha,
                at: status.updated_at ?? new Date(now()).toISOString(),
            }));
        },

        async listCheckRuns(repo, sha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/commits/${encodeURIComponent(sha)}/check-runs?per_page=100`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, checkRunsSchema);
            return body.check_runs.map((run) => ({
                id: run.id,
                suiteId: run.check_suite?.id ?? null,
                conclusion: run.conclusion ?? null,
                url: run.html_url ?? null,
            }));
        },

        async markReadyForReview(repo, nodeId) {
            const response = await send(
                `${GITHUB_API_ORIGIN}/graphql`,
                await installationAuth(repo.installationId),
                "POST",
                { query: MARK_READY_MUTATION, variables: { id: nodeId } }
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            const body = await readJson(response, graphqlSchema);
            const failure = graphqlFailure(body.errors, response.status);
            if (failure !== null) {
                throw failure;
            }
        },

        async revertPullRequest(repo, input) {
            const response = await send(
                `${GITHUB_API_ORIGIN}/graphql`,
                await installationAuth(repo.installationId),
                "POST",
                {
                    query: REVERT_MUTATION,
                    variables: { id: input.nodeId, body: input.body },
                },
                {},
                GIT_WRITE_TIMEOUT_MS
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            const body = await readJson(response, revertSchema);
            const failure = graphqlFailure(body.errors, response.status);
            if (failure !== null) {
                throw failure;
            }
            const opened = body.data?.revertPullRequest?.revertPullRequest;
            if (!opened) {
                throw new GithubApiError("unavailable", response.status);
            }
            return {
                number: opened.number,
                url: opened.url,
                title: opened.title,
                draft: opened.isDraft,
                headRef: opened.headRefName,
                baseRef: opened.baseRefName,
                headSha: opened.headRefOid,
                commits: opened.commits.totalCount,
                nodeId: opened.id,
                state: "open",
                closedAt: null,
                closedByLogin: null,
                mergeable: null,
                mergeableState: null,
                mergeCommitSha: null,
            };
        },

        async updatePullRequestBranch(repo, number, expectedHeadSha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls/${number}/update-branch`,
                await installationAuth(repo.installationId),
                "PUT",
                { expected_head_sha: expectedHeadSha }
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
        },

        async mergePullRequest(repo, number, input) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls/${number}/merge`,
                await installationAuth(repo.installationId),
                "PUT",
                { sha: input.sha, merge_method: input.method }
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            const merged = mergeResponseSchema.safeParse(
                await response.json().catch(() => null)
            );
            return { sha: merged.success ? (merged.data.sha ?? null) : null };
        },

        async deleteBranchRef(repo, branch) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/refs/heads/${encodeFilePath(branch)}`,
                await installationAuth(repo.installationId),
                "DELETE"
            );
            const gone =
                response.status === HTTP_STATUS.NOT_FOUND ||
                response.status === HTTP_STATUS.UNPROCESSABLE_ENTITY;
            if (!(response.ok || gone)) {
                throw classifyWrite(response);
            }
        },

        async mergeBranch(repo, input) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/merges`,
                await installationAuth(repo.installationId),
                "POST",
                input
            );
            if (response.status === HTTP_STATUS.NO_CONTENT) {
                return "up_to_date";
            }
            if (response.ok) {
                return "merged";
            }
            if (response.status === HTTP_STATUS.CONFLICT) {
                return "conflict";
            }
            const failure = classifyWrite(response);
            if (
                failure.kind === "permission_denied" ||
                failure.kind === "unprocessable"
            ) {
                return "refused";
            }
            throw failure;
        },

        async updatePullRequest(repo, number, input) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/pulls/${number}`,
                await installationAuth(repo.installationId),
                "PATCH",
                input
            );
            if (!response.ok) {
                throw classifyWrite(response);
            }
            return toPullRequest(await readJson(response, pullRequestSchema));
        },

        async getMergeSettings(repo) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const body = await readJson(response, mergeSettingsSchema);
            // Hidden from an installation without enough access: assume the default and let the merge answer.
            return { allowMergeCommit: body.allow_merge_commit ?? true };
        },

        async getBranchRules(repo, branch) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/rules/branches/${encodeFilePath(branch)}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const rules = await readJson(response, branchRulesSchema);
            return rules.map((rule) => rule.type);
        },

        async getCommitParents(repo, sha) {
            const response = await send(
                `${GITHUB_API_ORIGIN}${repositoryPath(repo)}/git/commits/${encodeURIComponent(sha)}`,
                await installationAuth(repo.installationId)
            );
            if (!response.ok) {
                throw classify(response);
            }
            const commit = await readJson(response, commitParentsSchema);
            return commit.parents.map((parent) => parent.sha);
        },
    };
}
