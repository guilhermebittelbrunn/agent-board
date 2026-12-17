import type { GithubRepoRole } from "@repo/kanban-contract";
import type { UserDTO } from "@repo/sdk/src/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";

const { getGithubClientMock, envMock, linksForMock } = vi.hoisted(() => ({
    getGithubClientMock: vi.fn(),
    envMock: { GITHUB_APP_SLUG: "agent-board" as string | undefined },
    linksForMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => getGithubClientMock(),
}));
vi.mock("@/env", () => ({ env: envMock }));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        linksFor: (...args: unknown[]) => linksForMock(...args),
    },
}));

const { resolveRepoSetupAccess } = await import(
    "@/(shared)/lib/repo-setup/repo-setup-access"
);

const PERSON = { id: "p1", github: { login: "octo" } } as UserDTO;

function clientWith(overrides: Partial<GithubClient>): GithubClient {
    return {
        getRepositoryInstallation: () => Promise.resolve({ installationId: 7 }),
        getRepository: () =>
            Promise.resolve({
                id: 10,
                ownerId: 5,
                defaultBranch: "main",
                private: true,
            }),
        getPublicRepositoryIds: () => Promise.resolve(null),
        getCollaboratorRole: () => Promise.resolve("admin"),
        ...overrides,
    } as GithubClient;
}

const withRole = (role: GithubRepoRole) =>
    clientWith({ getCollaboratorRole: () => Promise.resolve(role) });

async function codeOf(response: Response) {
    return { status: response.status, body: await response.json() };
}

describe("resolveRepoSetupAccess", () => {
    beforeEach(() => {
        envMock.GITHUB_APP_SLUG = "agent-board";
        linksForMock.mockResolvedValue(new Map());
    });

    it("answers missing with a plain install link when the repository is private or unknown", async () => {
        getGithubClientMock.mockReturnValue(
            clientWith({
                getRepositoryInstallation: () => Promise.resolve(null),
            })
        );

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(result).toMatchObject({
            ok: true,
            installed: false,
            verification: {
                installation: "missing",
                installUrl:
                    "https://github.com/apps/agent-board/installations/new?state=acme%2Floja",
                access: null,
            },
        });
    });

    it("pre-selects a public repository on the install page", async () => {
        getGithubClientMock.mockReturnValue(
            clientWith({
                getRepositoryInstallation: () => Promise.resolve(null),
                getPublicRepositoryIds: () =>
                    Promise.resolve({ id: 10, ownerId: 5 }),
            })
        );

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(result.ok && result.verification.installUrl).toBe(
            "https://github.com/apps/agent-board/installations/new/permissions?suggested_target_id=5&repository_ids[]=10&state=acme%2Floja"
        );
    });

    it("has no install link without GITHUB_APP_SLUG", async () => {
        envMock.GITHUB_APP_SLUG = undefined;
        getGithubClientMock.mockReturnValue(
            clientWith({
                getRepositoryInstallation: () => Promise.resolve(null),
            })
        );

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(result.ok && result.verification.installUrl).toBeNull();
    });

    it("refuses a role below maintain", async () => {
        getGithubClientMock.mockReturnValue(withRole("write"));

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(!result.ok && (await codeOf(result.response))).toEqual({
            status: 403,
            body: { error: { code: "REPO_SETUP_ROLE_TOO_LOW" } },
        });
    });

    it("refuses someone with no access to the repository", async () => {
        getGithubClientMock.mockReturnValue(withRole("none"));

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(!result.ok && (await codeOf(result.response))).toEqual({
            status: 404,
            body: { error: { code: "GITHUB_REPOSITORY_NOT_ACCESSIBLE" } },
        });
    });

    it("lets maintain through without the right to create the board", async () => {
        getGithubClientMock.mockReturnValue(withRole("maintain"));

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(result.ok && result.verification.access).toMatchObject({
            githubRole: "maintain",
            canCreateBoard: false,
            repository: { fullName: "acme/loja", defaultBranch: "main" },
        });
    });

    it("lets admin create the board", async () => {
        getGithubClientMock.mockReturnValue(withRole("admin"));

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(result.ok && result.verification.access?.canCreateBoard).toBe(
            true
        );
    });

    it("requires a GitHub account on the profile", async () => {
        getGithubClientMock.mockReturnValue(withRole("admin"));

        const result = await resolveRepoSetupAccess(
            { id: "p2" } as UserDTO,
            "acme/loja"
        );

        expect(!result.ok && (await codeOf(result.response)).body).toEqual({
            error: { code: "BOARD_GITHUB_ACCOUNT_REQUIRED" },
        });
    });

    it("answers GITHUB_APP_NOT_CONFIGURED without a client", async () => {
        getGithubClientMock.mockReturnValue(null);

        const result = await resolveRepoSetupAccess(PERSON, "acme/loja");

        expect(!result.ok && (await codeOf(result.response)).body).toEqual({
            error: { code: "GITHUB_APP_NOT_CONFIGURED" },
        });
    });
});
