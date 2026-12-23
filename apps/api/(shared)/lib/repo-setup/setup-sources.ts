import type { SkillsLock } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { env } from "@/env";
import { resolveGithubClientMode } from "../github/github-app-config";
import { GithubApiError } from "../github/github-errors";
import {
    FIXTURE_FILES,
    FIXTURE_LOCKED_SKILL_FILES,
} from "./fixtures/preset-fixture";
import {
    fetchPresetText,
    PRESET_DIRECTORY,
    PRESET_REPOSITORY,
    PresetUnavailableError,
} from "./preset-source";

const REQUEST_TIMEOUT_MS = 15_000;
const DOWNLOAD_CONCURRENCY = 8;
const EXECUTABLE_FILE = /\.(sh|py)$/;
const NUL = 0;
const BINARY_SNIFF_BYTES = 8192;

export type SourceFile = {
    /** Destination path in the target repository. */
    path: string;
    bytes: Buffer;
    mode: "100644" | "100755";
};

export class SkillUnavailableError extends Error {
    readonly skill: string;

    constructor(skill: string) {
        super(`skill unavailable: ${skill}`);
        this.name = "SkillUnavailableError";
        this.skill = skill;
    }
}

const isFake = () => resolveGithubClientMode(env) === "fake";

export const fileMode = (path: string): SourceFile["mode"] =>
    EXECUTABLE_FILE.test(path) ? "100755" : "100644";

/** NUL in the first 8 KB or invalid UTF-8 means binary: it goes through `createBlob`. */
export function asText(bytes: Buffer): string | null {
    if (bytes.subarray(0, BINARY_SNIFF_BYTES).includes(NUL)) {
        return null;
    }
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        return null;
    }
}

export async function readPresetFile(
    ref: string,
    from: string
): Promise<string> {
    if (isFake()) {
        const text = FIXTURE_FILES[from];
        if (text === undefined) {
            throw new PresetUnavailableError();
        }
        return text;
    }
    return await fetchPresetText(ref, from);
}

// A tag or a commit does not move, and the unauthenticated tree API allows 60 requests per hour
// per IP: the preset's own skills share one tree, so it is listed once per instance.
const treeCache = new Map<string, string[]>();

async function listTree(repo: string, ref: string): Promise<string[]> {
    const key = `${repo}@${ref}`;
    const cached = treeCache.get(key);
    if (cached) {
        return cached;
    }
    const paths = await requestTree(repo, ref);
    if (paths.length > 0) {
        treeCache.set(key, paths);
    }
    return paths;
}

const isRateLimited = (response: Response) =>
    response.status === HTTP_STATUS.TOO_MANY_REQUESTS ||
    (response.status === HTTP_STATUS.FORBIDDEN &&
        response.headers.get("x-ratelimit-remaining") === "0");

async function requestTree(repo: string, ref: string): Promise<string[]> {
    let response: Response;
    try {
        response = await fetch(
            `https://api.github.com/repos/${repo}/git/trees/${ref}?recursive=1`,
            {
                headers: {
                    Accept: "application/vnd.github+json",
                    "User-Agent": "agent-board",
                },
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            }
        );
    } catch {
        return [];
    }
    if (isRateLimited(response)) {
        throw new GithubApiError("rate_limited", response.status);
    }
    if (!response.ok) {
        return [];
    }
    const body = (await response.json().catch(() => null)) as {
        tree?: { path: string; type: string }[];
    } | null;
    return (body?.tree ?? [])
        .filter((entry) => entry.type === "blob")
        .map((entry) => entry.path);
}

async function download(
    repo: string,
    ref: string,
    path: string
): Promise<Buffer> {
    const response = await fetch(
        `https://raw.githubusercontent.com/${repo}/${ref}/${path}`,
        {
            headers: { "User-Agent": "agent-board" },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }
    );
    if (!response.ok) {
        throw new Error(`download ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
}

async function downloadAll(
    repo: string,
    ref: string,
    pairs: { from: string; to: string }[]
): Promise<SourceFile[]> {
    const files: SourceFile[] = [];
    for (let index = 0; index < pairs.length; index += DOWNLOAD_CONCURRENCY) {
        const batch = pairs.slice(index, index + DOWNLOAD_CONCURRENCY);
        files.push(
            ...(await Promise.all(
                batch.map(async ({ from, to }) => ({
                    path: to,
                    bytes: await download(repo, ref, from),
                    mode: fileMode(to),
                }))
            ))
        );
    }
    return files;
}

const TRAILING_SLASH = /\/$/;
const under = (path: string, prefix: string) =>
    path.startsWith(`${prefix.replace(TRAILING_SLASH, "")}/`);

/** The preset's own skill: every file under `generic/skills/<name>/` at the tag. */
export async function fetchOwnSkillFiles(
    ref: string,
    name: string
): Promise<SourceFile[]> {
    if (isFake()) {
        return Object.entries(FIXTURE_FILES)
            .filter(([path]) => path.startsWith(`skills/${name}/`))
            .map(([path, text]) => ({
                path: `.claude/skills/${name}/${path.slice(`skills/${name}/`.length)}`,
                bytes: Buffer.from(text),
                mode: "100644" as const,
            }));
    }
    const prefix = `${PRESET_DIRECTORY}/skills/${name}`;
    const paths = (
        await listTree(PRESET_REPOSITORY, `refs/tags/${ref}`)
    ).filter((path) => under(path, prefix));
    if (!paths.some((path) => path.endsWith("/SKILL.md"))) {
        throw new SkillUnavailableError(name);
    }
    try {
        return await downloadAll(
            PRESET_REPOSITORY,
            `refs/tags/${ref}`,
            paths.map((path) => ({
                from: path,
                to: `.claude/skills/${name}/${path.slice(prefix.length + 1)}`,
            }))
        );
    } catch {
        throw new SkillUnavailableError(name);
    }
}

/** A locked skill: `path` plus `include`, the `extra` folders and the license, at the locked commit. */
export async function fetchLockedSkillFiles(
    name: string,
    entry: SkillsLock["skills"][string]
): Promise<SourceFile[]> {
    if (isFake()) {
        return Object.entries(FIXTURE_LOCKED_SKILL_FILES).map(
            ([path, text]) => ({
                path: `.claude/skills/${name}/${path}`,
                bytes: Buffer.from(text),
                mode: "100644" as const,
            })
        );
    }
    const tree = await listTree(entry.repo, entry.commit);
    const include = entry.include ?? [];
    const isRepositoryRoot = entry.path === ".";
    const pairs = tree
        .filter((path) => isRepositoryRoot || under(path, entry.path))
        .map((path) => ({
            from: path,
            rel: isRepositoryRoot ? path : path.slice(entry.path.length + 1),
        }))
        .filter(
            ({ rel }) =>
                include.length === 0 ||
                include.some((item) => rel === item || under(rel, item))
        )
        .map(({ from, rel }) => ({
            from,
            to: `.claude/skills/${name}/${rel}`,
        }));
    for (const [folder, source] of Object.entries(entry.extra ?? {})) {
        for (const path of tree.filter((item) => under(item, source))) {
            pairs.push({
                from: path,
                to: `.claude/skills/${name}/${folder}/${path.slice(source.length + 1)}`,
            });
        }
    }
    if (entry.license && tree.includes(entry.license)) {
        pairs.push({
            from: entry.license,
            to: `.claude/skills/${name}/${entry.license}`,
        });
    }
    if (!pairs.some(({ to }) => to.endsWith("/SKILL.md"))) {
        throw new SkillUnavailableError(name);
    }
    try {
        return await downloadAll(entry.repo, entry.commit, pairs);
    } catch {
        throw new SkillUnavailableError(name);
    }
}
