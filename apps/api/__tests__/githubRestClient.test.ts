import { generateKeyPairSync } from "node:crypto";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGithubPermissionCache } from "@/(shared)/lib/github/github-permission-cache";
import { createGithubRestClient } from "@/(shared)/lib/github/github-rest-client";

const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
});

const CREDENTIALS = { appId: "12345", privateKey };
const API = "https://api.github.com";
const START = Date.parse("2026-11-25T12:00:00Z");
const HOUR = 3_600_000;
const MINUTE = 60_000;
const SECOND = 1000;
const APP_JWT_AUTHORIZATION = /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/;
const MAX_FILE_PAGES = 3;
const TOTAL_FILES = 412;
const PULL_REQUEST_NUMBER = 5;
const REPO = { installationId: 7, owner: "octo", name: "repo" };

type Route = (url: URL, init: RequestInit) => Response | undefined;

let now = START;
let tokenCount = 0;
let routes: Route[] = [];
const fetchMock = vi.fn((input: string, init: RequestInit) => {
    const url = new URL(input);
    for (const route of routes) {
        try {
            const response = route(url, init);
            if (response) {
                return Promise.resolve(response);
            }
        } catch (error) {
            return Promise.reject(error);
        }
    }
    return Promise.reject(
        new Error(`unexpected request ${init.method} ${input}`)
    );
});

const json = (body: unknown, init: ResponseInit = {}) =>
    Response.json(body, init);

const tokenRoute: Route = (url, init) => {
    if (
        init.method === "POST" &&
        url.pathname ===
            `/app/installations/${REPO.installationId}/access_tokens`
    ) {
        tokenCount++;
        return json(
            {
                token: `token-${tokenCount}`,
                expires_at: new Date(now + HOUR).toISOString(),
            },
            { status: HTTP_STATUS.CREATED }
        );
    }
};

const on =
    (path: string, respond: () => Response): Route =>
    (url) =>
        url.pathname === path ? respond() : undefined;

const authorizationOf = (call: number) =>
    (fetchMock.mock.calls[call][1].headers as Record<string, string>)
        .Authorization;

function client() {
    return createGithubRestClient(CREDENTIALS, {
        permissionCache: createGithubPermissionCache(() => now),
        now: () => now,
    });
}

beforeEach(() => {
    now = START;
    tokenCount = 0;
    routes = [tokenRoute];
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {
        // log lines are asserted where they matter
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("installation token", () => {
    const FILE_PATH = `/repos/${REPO.owner}/${REPO.name}/contents/a.txt`;

    beforeEach(() => {
        routes.push(
            on(FILE_PATH, () =>
                json(
                    { message: "Not Found" },
                    { status: HTTP_STATUS.NOT_FOUND }
                )
            )
        );
    });

    it("is minted with the App JWT and sent as a token", async () => {
        await client().readFile(REPO, "a.txt", "main");

        expect(authorizationOf(0)).toMatch(APP_JWT_AUTHORIZATION);
        expect(authorizationOf(1)).toBe("token token-1");
    });

    it("is reused until a minute before it expires, then renewed", async () => {
        const github = client();

        await github.readFile(REPO, "a.txt", "main");
        now = START + HOUR - MINUTE - SECOND;
        await github.readFile(REPO, "a.txt", "main");
        expect(tokenCount).toBe(1);

        now = START + HOUR - MINUTE;
        await github.readFile(REPO, "a.txt", "main");
        expect(tokenCount).toBe(2);
    });

    it("is minted once for concurrent calls", async () => {
        const github = client();

        await Promise.all([
            github.readFile(REPO, "a.txt", "main"),
            github.readFile(REPO, "a.txt", "main"),
        ]);

        expect(tokenCount).toBe(1);
    });

    it("turns a malformed private key into credentials_rejected", async () => {
        const github = createGithubRestClient(
            { appId: "1", privateKey: "not a key" },
            { now: () => now }
        );

        await expect(
            github.readFile(REPO, "a.txt", "main")
        ).rejects.toMatchObject({ kind: "credentials_rejected" });
        expect(console.warn).toHaveBeenCalledWith(
            "[github] app-credentials-rejected"
        );
    });
});

describe("listInstallationRepositories", () => {
    const repository = (name: string) => ({
        name,
        full_name: `octo/${name}`,
        owner: { login: "octo" },
        default_branch: "main",
        private: false,
    });

    it("walks every installation and follows the next page link", async () => {
        routes.push(
            on("/app/installations", () => json([{ id: REPO.installationId }])),
            (url) => {
                if (url.pathname !== "/installation/repositories") {
                    return;
                }
                if (url.searchParams.get("page") === "2") {
                    return json({ repositories: [repository("two")] });
                }
                return json(
                    { repositories: [repository("one")] },
                    {
                        headers: {
                            link: `<${API}/installation/repositories?per_page=100&page=2>; rel="next", <${API}/installation/repositories?per_page=100&page=2>; rel="last"`,
                        },
                    }
                );
            }
        );

        const repositories = await client().listInstallationRepositories();

        expect(repositories).toEqual([
            {
                installationId: 7,
                owner: "octo",
                name: "one",
                fullName: "octo/one",
                defaultBranch: "main",
                private: false,
            },
            {
                installationId: 7,
                owner: "octo",
                name: "two",
                fullName: "octo/two",
                defaultBranch: "main",
                private: false,
            },
        ]);
        expect(authorizationOf(0)).toMatch(APP_JWT_AUTHORIZATION);
    });

    it("never follows a next link to another host", async () => {
        routes.push(
            on("/app/installations", () => json([{ id: REPO.installationId }])),
            on("/installation/repositories", () =>
                json(
                    { repositories: [repository("one")] },
                    {
                        headers: {
                            link: '<https://evil.example/steal?page=2>; rel="next"',
                        },
                    }
                )
            )
        );

        const repositories = await client().listInstallationRepositories();

        expect(repositories).toHaveLength(1);
        expect(fetchMock.mock.calls.every(([url]) => url.startsWith(API))).toBe(
            true
        );
    });

    it("stops after ten pages and logs the truncation", async () => {
        routes.push((url) => {
            if (url.pathname !== "/app/installations") {
                return;
            }
            const page = Number(url.searchParams.get("page") ?? "1");
            return json([], {
                headers: {
                    link: `<${API}/app/installations?per_page=100&page=${page + 1}>; rel="next"`,
                },
            });
        });

        const repositories = await client().listInstallationRepositories();

        expect(repositories).toEqual([]);
        expect(fetchMock).toHaveBeenCalledTimes(10);
        expect(console.warn).toHaveBeenCalledWith(
            "[github] pagination-truncated maxItems=1000"
        );
    });
});

describe("readFile", () => {
    const path = `/repos/${REPO.owner}/${REPO.name}/contents/.kanban/board.yml`;

    it("decodes the base64 content and keeps the sha", async () => {
        routes.push(
            on(path, () =>
                json({
                    type: "file",
                    encoding: "base64",
                    content: Buffer.from("version: 1\nname: é\n").toString(
                        "base64"
                    ),
                    sha: "abc123",
                })
            )
        );

        expect(
            await client().readFile(REPO, ".kanban/board.yml", "main")
        ).toEqual({ content: "version: 1\nname: é\n", sha: "abc123" });
        expect(fetchMock.mock.calls[1][0]).toBe(`${API}${path}?ref=main`);
    });

    it("answers null for a missing file and for a directory", async () => {
        routes.push(
            on(path, () =>
                json(
                    { message: "Not Found" },
                    { status: HTTP_STATUS.NOT_FOUND }
                )
            )
        );
        expect(
            await client().readFile(REPO, ".kanban/board.yml", "main")
        ).toBeNull();

        routes.unshift(on(path, () => json([{ type: "file", name: "x" }])));
        expect(
            await client().readFile(REPO, ".kanban/board.yml", "main")
        ).toBeNull();
    });
});

describe("getTree", () => {
    const path = `/repos/${REPO.owner}/${REPO.name}/git/trees/main`;

    it("keeps the sha of each entry and says when GitHub cut the tree", async () => {
        const blob = {
            path: "specs/a.md",
            type: "blob",
            mode: "100644",
            sha: "abc123",
        };
        routes.push(
            on(path, () =>
                json({
                    tree: [blob, { ...blob, type: "commit" }],
                    truncated: true,
                })
            )
        );

        expect(await client().getTree(REPO, "main")).toEqual({
            entries: [blob],
            truncated: true,
        });
    });

    it("answers null for a branch that does not exist", async () => {
        routes.push(
            on(path, () =>
                json(
                    { message: "Not Found" },
                    { status: HTTP_STATUS.NOT_FOUND }
                )
            )
        );

        expect(await client().getTree(REPO, "main")).toBeNull();
    });
});

describe("readFileUpTo", () => {
    const path = `/repos/${REPO.owner}/${REPO.name}/contents/docs/a.md`;
    const CAP = 100;
    const HUGE_CAP = 10_000_000;

    it("decodes a body under the cap and reports its size", async () => {
        routes.push(
            on(path, () =>
                json({
                    type: "file",
                    sha: "abc",
                    size: 3,
                    encoding: "base64",
                    content: Buffer.from("olá").toString("base64"),
                })
            )
        );

        expect(
            await client().readFileUpTo(REPO, "docs/a.md", "c0ffee", CAP)
        ).toEqual({
            sha: "abc",
            size: 3,
            content: "olá",
        });
        expect(fetchMock.mock.calls[1][0]).toBe(`${API}${path}?ref=c0ffee`);
    });

    it("withholds the content over the cap", async () => {
        routes.push(
            on(path, () =>
                json({
                    type: "file",
                    sha: "abc",
                    size: CAP + 1,
                    encoding: "base64",
                    content: "eA==",
                })
            )
        );

        expect(
            await client().readFileUpTo(REPO, "docs/a.md", "c0ffee", CAP)
        ).toEqual({ sha: "abc", size: CAP + 1, content: null });
    });

    it("withholds the content when GitHub sends no body", async () => {
        routes.push(
            on(path, () =>
                json({
                    type: "file",
                    sha: "abc",
                    size: 5_000_000,
                    encoding: "none",
                    content: "",
                })
            )
        );

        expect(
            await client().readFileUpTo(REPO, "docs/a.md", "c0ffee", HUGE_CAP)
        ).toMatchObject({ content: null });
    });

    it("answers null for a missing file and for a directory", async () => {
        routes.push(
            on(path, () =>
                json(
                    { message: "Not Found" },
                    { status: HTTP_STATUS.NOT_FOUND }
                )
            )
        );
        expect(
            await client().readFileUpTo(REPO, "docs/a.md", "c0ffee", CAP)
        ).toBeNull();

        routes.unshift(on(path, () => json([{ type: "file", name: "x" }])));
        expect(
            await client().readFileUpTo(REPO, "docs/a.md", "c0ffee", CAP)
        ).toBeNull();
    });
});

describe("getCollaboratorRole", () => {
    const path = `/repos/${REPO.owner}/${REPO.name}/collaborators/octocat/permission`;

    it.each([
        [{ permission: "write", role_name: "maintain" }, "maintain"],
        [{ permission: "read", role_name: "triage" }, "triage"],
        [{ permission: "admin", role_name: "admin" }, "admin"],
        [{ permission: "write", role_name: "custom-deployer" }, "write"],
        [{ permission: "read" }, "read"],
    ])("maps %o to %s", async (body, role) => {
        routes.push(on(path, () => json(body)));

        expect(await client().getCollaboratorRole(REPO, "octocat")).toBe(role);
    });

    it("answers none for someone who is not a collaborator", async () => {
        routes.push(
            on(path, () =>
                json(
                    { message: "Not Found" },
                    { status: HTTP_STATUS.NOT_FOUND }
                )
            )
        );

        expect(await client().getCollaboratorRole(REPO, "octocat")).toBe(
            "none"
        );
    });

    it("serves a repeated question from the cache", async () => {
        routes.push(
            on(path, () => json({ permission: "write", role_name: "write" }))
        );
        const github = client();

        await github.getCollaboratorRole(REPO, "octocat");
        await github.getCollaboratorRole(REPO, "OctoCat");

        expect(
            fetchMock.mock.calls.filter(([url]) => url.endsWith("/permission"))
        ).toHaveLength(1);
    });
});

describe("errors", () => {
    const path = `/repos/${REPO.owner}/${REPO.name}/collaborators/octocat/permission`;

    it.each([
        [
            HTTP_STATUS.FORBIDDEN,
            { "x-ratelimit-remaining": "0" },
            "rate_limited",
        ],
        [
            HTTP_STATUS.TOO_MANY_REQUESTS,
            { "retry-after": "60" },
            "rate_limited",
        ],
        [HTTP_STATUS.FORBIDDEN, {}, "not_found"],
        [HTTP_STATUS.UNAUTHORIZED, {}, "credentials_rejected"],
        [HTTP_STATUS.INTERNAL_SERVER_ERROR, {}, "unavailable"],
        [HTTP_STATUS.BAD_GATEWAY, {}, "unavailable"],
    ])("classifies %i %o as %s", async (status, headers, kind) => {
        routes.push(
            on(path, () => json({ message: "x" }, { status, headers }))
        );

        await expect(
            client().getCollaboratorRole(REPO, "octocat")
        ).rejects.toMatchObject({ kind });
    });

    it("logs a rejected App credential without the key", async () => {
        routes.unshift(
            on(`/app/installations/${REPO.installationId}/access_tokens`, () =>
                json(
                    { message: "Bad credentials" },
                    { status: HTTP_STATUS.UNAUTHORIZED }
                )
            )
        );

        await expect(
            client().readFile(REPO, "a.txt", "main")
        ).rejects.toMatchObject({ kind: "credentials_rejected" });
        expect(console.warn).toHaveBeenCalledWith(
            "[github] app-credentials-rejected"
        );
        expect(
            JSON.stringify(vi.mocked(console.warn).mock.calls)
        ).not.toContain("PRIVATE KEY");
    });

    it("turns a network failure into unavailable", async () => {
        routes.push(
            on(path, () => {
                throw new TypeError("fetch failed");
            })
        );

        await expect(
            client().getCollaboratorRole(REPO, "octocat")
        ).rejects.toMatchObject({ kind: "unavailable" });
    });

    it("turns an unexpected body into unavailable", async () => {
        routes.push(on(path, () => json({ permission: "owner" })));

        await expect(
            client().getCollaboratorRole(REPO, "octocat")
        ).rejects.toMatchObject({ kind: "unavailable" });
    });
});

describe("pull requests", () => {
    const PULLS = `/repos/${REPO.owner}/${REPO.name}/pulls`;
    const INPUT = {
        head: "feat/login",
        base: "main",
        title: "Login",
        body: "Summary",
        draft: true,
    };
    const PULL = {
        number: 12,
        html_url: "https://github.com/octo/repo/pull/12",
        title: "Login",
        draft: true,
        head: { ref: "feat/login", sha: "abc" },
        base: { ref: "main" },
        commits: 3,
    };

    it("creates with a JSON body and reads the answer", async () => {
        routes.push(
            on(PULLS, () => json(PULL, { status: HTTP_STATUS.CREATED }))
        );

        const created = await client().createPullRequest(REPO, INPUT);

        const [, init] = fetchMock.mock.calls[1];
        expect(init.method).toBe("POST");
        expect(JSON.parse(String(init.body))).toEqual(INPUT);
        expect((init.headers as Record<string, string>)["Content-Type"]).toBe(
            "application/json"
        );
        expect(created).toEqual({
            number: 12,
            url: PULL.html_url,
            title: "Login",
            draft: true,
            headRef: "feat/login",
            baseRef: "main",
            headSha: "abc",
            commits: 3,
            nodeId: null,
            state: "open",
            closedAt: null,
            closedByLogin: null,
            mergeable: null,
            mergeableState: null,
            mergeCommitSha: null,
        });
    });

    it.each([
        [{ status: HTTP_STATUS.FORBIDDEN }, "permission_denied"],
        [{ status: HTTP_STATUS.UNPROCESSABLE_ENTITY }, "unprocessable"],
        [
            {
                status: HTTP_STATUS.FORBIDDEN,
                headers: { "x-ratelimit-remaining": "0" },
            },
            "rate_limited",
        ],
    ])("turns a refused creation %o into %s", async (init, kind) => {
        routes.push(on(PULLS, () => json({ message: "no" }, init)));

        await expect(
            client().createPullRequest(REPO, INPUT)
        ).rejects.toMatchObject({ kind });
    });

    it("looks up the open pull request of owner:branch", async () => {
        routes.push(on(PULLS, () => json([PULL])));

        const found = await client().findOpenPullRequest(REPO, "feat/login");

        const url = new URL(fetchMock.mock.calls[1][0]);
        expect(url.searchParams.get("head")).toBe("octo:feat/login");
        expect(url.searchParams.get("state")).toBe("open");
        expect(found?.number).toBe(PULL.number);
    });

    it("answers null without an open pull request", async () => {
        routes.push(on(PULLS, () => json([])));

        expect(
            await client().findOpenPullRequest(REPO, "feat/none")
        ).toBeNull();
    });
});

describe("pull request reads and actions", () => {
    const REPO_PATH = `/repos/${REPO.owner}/${REPO.name}`;
    const PR_NUMBER = 12;
    const SHA_LENGTH = 40;
    const CI_SUITE_ID = 11;
    const LINT_SUITE_ID = 13;
    const SHA = "a".repeat(SHA_LENGTH);
    const FULL = {
        number: 12,
        html_url: "https://github.com/octo/repo/pull/12",
        title: "Login",
        draft: false,
        head: { ref: "feat/login", sha: SHA },
        base: { ref: "main" },
        commits: 3,
        node_id: "PR_node",
        state: "closed",
        merged: true,
        merged_at: "2026-11-29T10:00:00Z",
        merged_by: { login: "octocat" },
        closed_at: "2026-11-29T10:00:00Z",
        mergeable: false,
        mergeable_state: "dirty",
        merge_commit_sha: "merge-sha",
    };
    const lastCall = () => fetchMock.mock.calls.at(-1) as [string, RequestInit];

    it("reads a pull request by number with the merge fields", async () => {
        routes.push(on(`${REPO_PATH}/pulls/12`, () => json(FULL)));

        const found = await client().getPullRequest(REPO, PR_NUMBER);

        expect(found).toMatchObject({
            nodeId: "PR_node",
            state: "merged",
            closedByLogin: "octocat",
            mergeable: false,
            mergeableState: "dirty",
            mergeCommitSha: "merge-sha",
        });
    });

    it("looks up the latest pull request of the branch in any state", async () => {
        routes.push(on(`${REPO_PATH}/pulls`, () => json([FULL])));

        const found = await client().findLatestPullRequest(REPO, "feat/login");

        const url = new URL(lastCall()[0]);
        expect(url.searchParams.get("state")).toBe("all");
        expect(url.searchParams.get("per_page")).toBe("1");
        expect(found?.state).toBe("merged");
    });

    it("counts the commits the base has and the branch does not", async () => {
        routes.push(
            on(`${REPO_PATH}/compare/main...${SHA}`, () =>
                json({ behind_by: 2 })
            )
        );

        expect(await client().compareBehindBy(REPO, "main", SHA)).toBe(2);
    });

    describe("changed files", () => {
        const FILE = {
            filename: "a.ts",
            status: "renamed",
            previous_filename: "b.ts",
            additions: 3,
            deletions: 1,
            patch: "@@ secret diff",
        };
        const comparePath = `${REPO_PATH}/compare/main...feat/login`;
        const compare = (init: ResponseInit = {}, commits = [{ sha: SHA }]) =>
            json(
                {
                    merge_base_commit: { sha: "base-sha" },
                    commits,
                    files: [FILE],
                },
                init
            );

        it("compares by name without pagination, keeping the head and dropping the patch", async () => {
            routes.push(
                on(comparePath, () =>
                    compare({ headers: { etag: 'W/"abc"' } }, [
                        { sha: "older" },
                        { sha: SHA },
                    ])
                )
            );

            const result = await client().compareChanges(
                REPO,
                "main",
                "feat/login",
                null
            );

            expect(new URL(lastCall()[0]).search).toBe("");
            expect(result).toEqual({
                kind: "ok",
                etag: 'W/"abc"',
                headSha: SHA,
                files: [
                    {
                        filename: "a.ts",
                        previousFilename: "b.ts",
                        status: "renamed",
                        additions: 3,
                        deletions: 1,
                    },
                ],
            });
        });

        it("falls back to the merge base when the branch has no commits", async () => {
            routes.push(on(comparePath, () => compare({}, [])));

            const result = await client().compareChanges(
                REPO,
                "main",
                "feat/login",
                null
            );

            expect(result).toMatchObject({ kind: "ok", headSha: "base-sha" });
        });

        it("sends the stored ETag and reads a 304 as not modified", async () => {
            routes.push(
                on(
                    comparePath,
                    () =>
                        new Response(null, { status: HTTP_STATUS.NOT_MODIFIED })
                )
            );

            const result = await client().compareChanges(
                REPO,
                "main",
                "feat/login",
                'W/"abc"'
            );

            expect(result).toEqual({ kind: "not_modified" });
            expect(
                (lastCall()[1].headers as Record<string, string>)[
                    "If-None-Match"
                ]
            ).toBe('W/"abc"');
        });

        it("reads a 404 as a branch that is not there", async () => {
            routes.push(
                on(
                    comparePath,
                    () => new Response(null, { status: HTTP_STATUS.NOT_FOUND })
                )
            );

            expect(
                await client().compareChanges(REPO, "main", "feat/login", null)
            ).toEqual({ kind: "missing" });
        });

        it("reads at most three pages of pull request files", async () => {
            let pages = 0;
            routes.push(
                on(`${REPO_PATH}/pulls/${PULL_REQUEST_NUMBER}/files`, () => {
                    pages++;
                    return json([FILE], {
                        headers: {
                            link: `<${API}${REPO_PATH}/pulls/${PULL_REQUEST_NUMBER}/files?page=${pages + 1}>; rel="next"`,
                        },
                    });
                })
            );

            const files = await client().listPullRequestFiles(
                REPO,
                PULL_REQUEST_NUMBER
            );

            expect(pages).toBe(MAX_FILE_PAGES);
            expect(files).toHaveLength(MAX_FILE_PAGES);
        });

        it("reads the diff totals of a pull request", async () => {
            routes.push(
                on(`${REPO_PATH}/pulls/${PULL_REQUEST_NUMBER}`, () =>
                    json({
                        additions: 10,
                        deletions: 4,
                        changed_files: TOTAL_FILES,
                    })
                )
            );

            expect(
                await client().getPullRequestDiffStats(
                    REPO,
                    PULL_REQUEST_NUMBER
                )
            ).toEqual({
                additions: 10,
                deletions: 4,
                changedFiles: TOTAL_FILES,
            });
        });
    });

    it("reads the check suites, skipping the ones without runs and marking the unfinished", async () => {
        routes.push(
            on(`${REPO_PATH}/commits/${SHA}/check-suites`, () =>
                json({
                    check_suites: [
                        {
                            id: CI_SUITE_ID,
                            head_sha: SHA,
                            status: "completed",
                            conclusion: "success",
                            updated_at: "2026-11-29T10:00:00Z",
                            latest_check_runs_count: 2,
                            app: { slug: "ci", name: "CI" },
                        },
                        {
                            id: 12,
                            head_sha: SHA,
                            status: "queued",
                            conclusion: null,
                            latest_check_runs_count: 0,
                            app: { slug: "idle", name: "Idle" },
                        },
                        {
                            id: LINT_SUITE_ID,
                            head_sha: SHA,
                            status: "in_progress",
                            conclusion: null,
                            updated_at: "2026-11-29T10:01:00Z",
                            latest_check_runs_count: 1,
                            app: { slug: "lint", name: "Lint" },
                        },
                    ],
                })
            )
        );

        const suites = await client().listCheckSuites(REPO, SHA);

        expect(
            suites.map((suite) => [suite.id, suite.app, suite.conclusion])
        ).toEqual([
            [CI_SUITE_ID, "ci", "success"],
            [LINT_SUITE_ID, "lint", "in_progress"],
        ]);
    });

    it("reads the check runs of a head with the suite and page link of each", async () => {
        routes.push(
            on(`${REPO_PATH}/commits/${SHA}/check-runs`, () =>
                json({
                    total_count: 2,
                    check_runs: [
                        {
                            id: 456,
                            conclusion: "failure",
                            html_url: "https://github.com/acme/app/runs/456",
                            check_suite: { id: 99 },
                        },
                        { id: 457, conclusion: null },
                    ],
                })
            )
        );

        expect(await client().listCheckRuns(REPO, SHA)).toEqual([
            {
                id: 456,
                suiteId: 99,
                conclusion: "failure",
                url: "https://github.com/acme/app/runs/456",
            },
            { id: 457, suiteId: null, conclusion: null, url: null },
        ]);
        expect(lastCall()[0]).toContain("per_page=100");
    });

    it("reads the combined commit status and returns nothing for a commit without one", async () => {
        routes.push(
            on(`${REPO_PATH}/commits/${SHA}/status`, () =>
                json({
                    state: "success",
                    sha: SHA,
                    total_count: 1,
                    statuses: [
                        {
                            context: "Vercel – app",
                            state: "failure",
                            description: "Rate limited",
                            target_url: "https://vercel.com/acme/app/9xYz",
                            updated_at: "2026-11-29T10:00:00Z",
                        },
                        {
                            context: "codecov/patch",
                            state: "success",
                            updated_at: "2026-11-29T10:00:00Z",
                        },
                    ],
                })
            ),
            on(`${REPO_PATH}/commits/other/status`, () =>
                json({
                    state: "pending",
                    sha: "other",
                    total_count: 0,
                    statuses: [],
                })
            )
        );

        expect(await client().listCommitStatuses(REPO, SHA)).toEqual([
            {
                context: "Vercel – app",
                state: "failure",
                description: "Rate limited",
                url: "https://vercel.com/acme/app/9xYz",
                headSha: SHA,
                at: "2026-11-29T10:00:00Z",
            },
            {
                context: "codecov/patch",
                state: "success",
                description: null,
                url: null,
                headSha: SHA,
                at: "2026-11-29T10:00:00Z",
            },
        ]);
        expect(await client().listCommitStatuses(REPO, "other")).toEqual([]);
    });

    it("marks ready for review through GraphQL", async () => {
        routes.push(on("/graphql", () => json({ data: {} })));

        await client().markReadyForReview(REPO, "PR_node");

        const [url, init] = lastCall();
        expect(url).toBe(`${API}/graphql`);
        expect(init.method).toBe("POST");
        expect(JSON.parse(String(init.body)).variables).toEqual({
            id: "PR_node",
        });
    });

    it("turns a GraphQL FORBIDDEN into permission_denied and other errors into unprocessable", async () => {
        routes.push(
            on("/graphql", () => json({ errors: [{ type: "FORBIDDEN" }] }))
        );
        await expect(
            client().markReadyForReview(REPO, "PR_node")
        ).rejects.toMatchObject({ kind: "permission_denied" });

        routes.length = 1;
        routes.push(
            on("/graphql", () => json({ errors: [{ type: "UNPROCESSABLE" }] }))
        );
        await expect(
            client().markReadyForReview(REPO, "PR_node")
        ).rejects.toMatchObject({ kind: "unprocessable" });
    });

    it("opens the revert pull request through GraphQL", async () => {
        routes.push(
            on("/graphql", () =>
                json({
                    data: {
                        revertPullRequest: {
                            revertPullRequest: {
                                id: "PR_revert",
                                number: 15,
                                url: "https://github.com/acme/app/pull/15",
                                title: 'Revert "Busca"',
                                isDraft: false,
                                headRefName: "revert-12-feat/search",
                                headRefOid: SHA,
                                baseRefName: "main",
                                commits: { totalCount: 1 },
                            },
                        },
                    },
                })
            )
        );

        const opened = await client().revertPullRequest(REPO, {
            nodeId: "PR_node",
            body: "Reverte.",
        });

        const sent = JSON.parse(String(lastCall()[1].body));
        expect(sent.variables).toEqual({ id: "PR_node", body: "Reverte." });
        expect(sent.query).toContain("revertPullRequest(input:");
        expect(opened).toMatchObject({
            number: 15,
            nodeId: "PR_revert",
            headRef: "revert-12-feat/search",
            headSha: SHA,
            baseRef: "main",
            draft: false,
            state: "open",
        });
    });

    it.each([
        [{ type: "FORBIDDEN" }, "permission_denied"],
        [{ type: "RATE_LIMITED" }, "rate_limited"],
        [{}, "unprocessable"],
    ])("maps the GraphQL error %j of a revert", async (error, kind) => {
        routes.push(on("/graphql", () => json({ errors: [error] })));

        await expect(
            client().revertPullRequest(REPO, { nodeId: "PR_node", body: "" })
        ).rejects.toMatchObject({ kind });
    });

    it("updates the branch with the expected head", async () => {
        routes.push(
            on(`${REPO_PATH}/pulls/12/update-branch`, () =>
                json({}, { status: HTTP_STATUS.ACCEPTED })
            )
        );

        await client().updatePullRequestBranch(REPO, PR_NUMBER, SHA);

        const [, init] = lastCall();
        expect(init.method).toBe("PUT");
        expect(JSON.parse(String(init.body))).toEqual({
            expected_head_sha: SHA,
        });
    });

    it("merges with the sha and the method", async () => {
        routes.push(
            on(`${REPO_PATH}/pulls/12/merge`, () =>
                json({ merged: true, sha: "merge-sha" })
            )
        );

        const merged = await client().mergePullRequest(REPO, PR_NUMBER, {
            sha: SHA,
            method: "squash",
        });

        expect(merged).toEqual({ sha: "merge-sha" });

        const [, init] = lastCall();
        expect(init.method).toBe("PUT");
        expect(JSON.parse(String(init.body))).toEqual({
            sha: SHA,
            merge_method: "squash",
        });
    });

    it.each([
        [HTTP_STATUS.METHOD_NOT_ALLOWED, "not_mergeable"],
        [HTTP_STATUS.CONFLICT, "head_changed"],
        [HTTP_STATUS.UNPROCESSABLE_ENTITY, "unprocessable"],
        [HTTP_STATUS.FORBIDDEN, "permission_denied"],
    ])("classifies a %s on the merge as %s", async (status, kind) => {
        routes.push(
            on(`${REPO_PATH}/pulls/12/merge`, () =>
                json({ message: "no" }, { status })
            )
        );

        await expect(
            client().mergePullRequest(REPO, PR_NUMBER, {
                sha: SHA,
                method: "merge",
            })
        ).rejects.toMatchObject({ kind });
    });
});

describe("branch and pull request writes", () => {
    const answer = (status: number) => {
        routes = [tokenRoute, () => new Response(null, { status })];
    };
    const merge = () =>
        client().mergeBranch(REPO, { base: "cycle/x", head: "main" });

    it.each([
        [HTTP_STATUS.CREATED, "merged"],
        [HTTP_STATUS.NO_CONTENT, "up_to_date"],
        [HTTP_STATUS.CONFLICT, "conflict"],
        [HTTP_STATUS.FORBIDDEN, "refused"],
        [HTTP_STATUS.UNPROCESSABLE_ENTITY, "refused"],
    ])("reads a %i merge as %s", async (status, expected) => {
        answer(status);
        await expect(merge()).resolves.toBe(expected);
    });

    it.each([
        HTTP_STATUS.NO_CONTENT,
        HTTP_STATUS.NOT_FOUND,
        HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ])("counts a %i delete as a branch that is gone", async (status) => {
        answer(status);
        await expect(
            client().deleteBranchRef(REPO, "cycle/x")
        ).resolves.toBeUndefined();
    });

    it("refuses a delete the installation may not do", async () => {
        answer(HTTP_STATUS.FORBIDDEN);
        await expect(
            client().deleteBranchRef(REPO, "cycle/x")
        ).rejects.toMatchObject({ kind: "permission_denied" });
    });

    it("reads rule types, parents and the merge commit setting", async () => {
        routes = [
            tokenRoute,
            (url) => {
                if (url.pathname.includes("/rules/branches/")) {
                    return json([{ type: "pull_request" }]);
                }
                if (url.pathname.includes("/git/commits/")) {
                    return json({ parents: [{ sha: "a" }, { sha: "b" }] });
                }
                return json({ allow_merge_commit: false });
            },
        ];
        const github = client();
        await expect(github.getBranchRules(REPO, "cycle/x")).resolves.toEqual([
            "pull_request",
        ]);
        await expect(github.getCommitParents(REPO, "c")).resolves.toEqual([
            "a",
            "b",
        ]);
        await expect(github.getMergeSettings(REPO)).resolves.toEqual({
            allowMergeCommit: false,
        });
    });
});
