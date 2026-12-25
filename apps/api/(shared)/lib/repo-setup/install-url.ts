import type { GithubClient } from "../github/github-client";

/**
 * The link is built here, never by the caller. A public repository is pre-selected on the
 * GitHub install page; a private one cannot be read before the App is installed, so it
 * gets the plain link.
 */
export async function buildInstallUrl(
    client: GithubClient,
    slug: string | undefined,
    owner: string,
    name: string
): Promise<string | null> {
    if (!slug) {
        return null;
    }
    const state = encodeURIComponent(`${owner}/${name}`);
    const ids = await client.getPublicRepositoryIds(owner, name);
    if (!ids) {
        return `https://github.com/apps/${slug}/installations/new?state=${state}`;
    }
    return `https://github.com/apps/${slug}/installations/new/permissions?suggested_target_id=${ids.ownerId}&repository_ids[]=${ids.id}&state=${state}`;
}
