import { ARTIFACT_PREVIEW_MAX_BYTES } from "@repo/kanban-contract";
import type {
    GithubClient,
    GithubFileReadout,
    GithubRepositoryRef,
} from "./github/github-client";
import { createTtlCache } from "./guard-cache";

const ARTIFACT_CONTENT_TTL_MS = 300_000;
/** Each entry can hold up to 1 MiB of text, and any member can ask for any file of the commit. */
const ARTIFACT_CONTENT_MAX_ENTRIES = 64;

export const artifactContentCache = createTtlCache<GithubFileReadout>(
    ARTIFACT_CONTENT_TTL_MS,
    undefined,
    ARTIFACT_CONTENT_MAX_ENTRIES
);

const cacheKey = (repo: GithubRepositoryRef, commitSha: string, path: string) =>
    `${repo.owner.toLowerCase()}/${repo.name.toLowerCase()}@${commitSha}:${path}`;

/** What a commit holds never changes, so a hit is never stale; the TTL only bounds memory. */
export async function readArtifactFile(
    client: GithubClient,
    repo: GithubRepositoryRef,
    commitSha: string,
    path: string
): Promise<GithubFileReadout | null> {
    const key = cacheKey(repo, commitSha, path);
    const cached = artifactContentCache.get(key);
    if (cached) {
        return cached;
    }
    const file = await client.readFileUpTo(
        repo,
        path,
        commitSha,
        ARTIFACT_PREVIEW_MAX_BYTES
    );
    if (file) {
        artifactContentCache.set(key, file);
    }
    return file;
}
