import { GITHUB_REPO_ROLES, type GithubRepoRole } from "@repo/kanban-contract";
import type {
    RepositoryBoardLink,
    RepositoryVerificationDTO,
    UserDTO,
} from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { env } from "@/env";
import { boardIdForRepository, toBoardRepository } from "../board-import";
import {
    type GithubClient,
    type GithubRepository,
    getGithubClient,
} from "../github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "../github/github-errors";
import { buildInstallUrl } from "./install-url";

type Refusal = { ok: false; response: Response };

export type RepoSetupAccess =
    | Refusal
    | {
          ok: true;
          installed: false;
          verification: RepositoryVerificationDTO;
      }
    | {
          ok: true;
          installed: true;
          client: GithubClient;
          repository: GithubRepository;
          githubRole: GithubRepoRole;
          verification: RepositoryVerificationDTO;
      };

const refuse = (code: string, status: number): Refusal => ({
    ok: false,
    response: Response.json({ error: { code } }, { status }),
});

const roleRank = (role: GithubRepoRole) => GITHUB_REPO_ROLES.indexOf(role);

export const canPrepareRepository = (role: GithubRepoRole) =>
    roleRank(role) >= roleRank("maintain");

const canCreateBoard = (role: GithubRepoRole) => role === "admin";

/**
 * Resolves who the caller is on the repository without a board and without their GitHub
 * token: the installation comes from the App's own JWT, the role from the login on the
 * caller's profile. A missing installation is not an error: the wizard offers to install.
 */
export async function resolveRepoSetupAccess(
    profile: UserDTO,
    fullName: string
): Promise<RepoSetupAccess> {
    const client = getGithubClient();
    if (!client) {
        return { ok: false, response: githubAppNotConfiguredResponse() };
    }
    const login = profile.github?.login;
    if (!login) {
        return refuse("BOARD_GITHUB_ACCOUNT_REQUIRED", HTTP_STATUS.FORBIDDEN);
    }
    const [owner = "", name = ""] = fullName.split("/");
    const repositoryRef = { owner, name, fullName };

    try {
        const installation = await client.getRepositoryInstallation(
            owner,
            name
        );
        if (!installation) {
            return {
                ok: true,
                installed: false,
                verification: {
                    repository: repositoryRef,
                    installation: "missing",
                    installUrl: await buildInstallUrl(
                        client,
                        env.GITHUB_APP_SLUG,
                        owner,
                        name
                    ),
                    access: null,
                },
            };
        }

        const ref = {
            installationId: installation.installationId,
            owner,
            name,
        };
        const details = await client.getRepository(ref);
        if (!details) {
            return refuse(
                "GITHUB_REPOSITORY_NOT_ACCESSIBLE",
                HTTP_STATUS.NOT_FOUND
            );
        }
        const githubRole = await client.getCollaboratorRole(ref, login);
        if (githubRole === "none") {
            return refuse(
                "GITHUB_REPOSITORY_NOT_ACCESSIBLE",
                HTTP_STATUS.NOT_FOUND
            );
        }
        if (!canPrepareRepository(githubRole)) {
            return refuse("REPO_SETUP_ROLE_TOO_LOW", HTTP_STATUS.FORBIDDEN);
        }

        const repository: GithubRepository = {
            ...ref,
            fullName,
            defaultBranch: details.defaultBranch,
            private: details.private,
        };
        const id = boardIdForRepository(fullName);
        const board: RepositoryBoardLink =
            (await boardRepository.linksFor([id], profile.id)).get(id) ?? null;

        return {
            ok: true,
            installed: true,
            client,
            repository,
            githubRole,
            verification: {
                repository: repositoryRef,
                installation: "installed",
                installUrl: null,
                access: {
                    repository: toBoardRepository(repository),
                    githubRole,
                    board,
                    canCreateBoard: canCreateBoard(githubRole),
                },
            },
        };
    } catch (error) {
        const response = githubErrorResponse(error);
        if (!response) {
            throw error;
        }
        return { ok: false, response };
    }
}
