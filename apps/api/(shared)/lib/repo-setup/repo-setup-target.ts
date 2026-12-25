import type { UserDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import type { GithubClient } from "../github/github-client";
import { resolveRepoSetupAccess } from "./repo-setup-access";

export type RepoSetupTarget =
    | { ok: false; response: Response }
    | { ok: true; setup: RepoSetupRecord; client: GithubClient };

/** A preparation by id, for whoever still holds maintain on its repository. */
export async function resolveRepoSetupTarget(
    profile: UserDTO,
    id: string
): Promise<RepoSetupTarget> {
    const notFound = {
        ok: false as const,
        response: Response.json(
            { error: { code: "REPO_SETUP_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        ),
    };
    const setup = await repoSetupRepository.findById(id);
    if (!setup) {
        return notFound;
    }
    const access = await resolveRepoSetupAccess(
        profile,
        setup.repository.fullName
    );
    if (!access.ok) {
        return access;
    }
    return access.installed
        ? { ok: true, setup, client: access.client }
        : notFound;
}
