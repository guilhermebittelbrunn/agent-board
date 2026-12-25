import {
    extractBacklogLinks,
    resolveRepoPath,
    type SpecLocation,
    specLocator,
    specSlugFromPath,
} from "@repo/kanban-contract";
import {
    firstHeading,
    parseSpecFrontmatter,
    type SpecFrontmatterError,
} from "@repo/kanban-contract/spec-frontmatter";
import type { BoardDTO, CardSyncSkipDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { GithubClient, GithubTreeEntry } from "./github/github-client";
import { githubErrorResponse } from "./github/github-errors";
import { mapWithConcurrency } from "./map-with-concurrency";

/** Spec files one sync reads from GitHub; a file unchanged since the last sync does not count. */
export const BACKLOG_SYNC_MAX_FILES = 200;
const SPEC_READ_CONCURRENCY = 8;
/** Bump it when what is extracted from a spec file changes, so stored cards are read again. */
export const SPEC_READ_VERSION = 1;
// Symlinks and submodules are not spec files.
const FILE_MODES: ReadonlySet<string> = new Set(["100644", "100755"]);

/** A spec of the backlog, before the slug checks of the plan. */
export type BacklogSpec = {
    path: string;
    sha: string;
    /** The frontmatter `id`, or the slug from the path when the frontmatter does not open. */
    id: string;
    title: string;
    /** `""` when the frontmatter does not open. */
    status: string;
    dependsOn: string[];
    contendsOn: string[];
    frontmatterError: SpecFrontmatterError | null;
    readVersion: number | null;
};

export type BacklogRead =
    | { ok: false; response: Response }
    | {
          ok: true;
          specs: BacklogSpec[];
          skipped: CardSyncSkipDTO[];
          index: { path: string; sha: string; ref: string };
      };

const refuse = (code: string, status: number) => ({
    ok: false as const,
    response: Response.json({ error: { code } }, { status }),
});

type FileOutcome =
    | { kind: "spec"; spec: BacklogSpec }
    | { kind: "skipped"; skip: CardSyncSkipDTO }
    | { kind: "ignored" };

type Locate = (path: string) => SpecLocation | null;

type ReadInput = {
    client: GithubClient;
    board: BoardDTO;
    existing: CardRecord[];
    links: string[];
    locate: Locate;
};

type Backlog = { specs: BacklogSpec[]; skipped: CardSyncSkipDTO[] };

async function readSpecFile(
    { client, board, locate }: ReadInput,
    path: string
): Promise<FileOutcome> {
    const file = await client.readFile(
        board.repository,
        path,
        board.config.baseBranch
    );
    if (!file) {
        return { kind: "skipped", skip: { path, reason: "not_found" } };
    }
    const parsed = parseSpecFrontmatter(file.content);
    if (parsed === null) {
        return { kind: "ignored" };
    }
    const read = { path, sha: file.sha, readVersion: SPEC_READ_VERSION };
    if (!parsed.ok) {
        const slug =
            locate(path)?.slug ??
            specSlugFromPath(path, board.config.featuresDir);
        return {
            kind: "spec",
            spec: {
                ...read,
                id: slug,
                title: firstHeading(file.content) ?? slug,
                status: "",
                dependsOn: [],
                contendsOn: [],
                frontmatterError: parsed.error,
            },
        };
    }
    const { id, title, status, dependsOn, contendsOn } = parsed.spec;
    return {
        kind: "spec",
        spec: {
            ...read,
            id,
            title: title ?? firstHeading(file.content) ?? id,
            status,
            dependsOn,
            contendsOn,
            frontmatterError: null,
        },
    };
}

/**
 * The spec as the board last saw it. A draft, or a card whose spec still lives on its own
 * branch, says nothing about the file on the base branch.
 */
function specFromCard(card: CardRecord, path: string): BacklogSpec | null {
    if (card.lane === "drafts" || card.spec.ref !== null) {
        return null;
    }
    const [blocker] = card.blockers;
    return {
        path,
        sha: card.spec.sha,
        id: card.slug,
        title: card.title,
        status: card.spec.status,
        dependsOn: card.spec.dependsOn,
        contendsOn: card.spec.contendsOn,
        frontmatterError:
            blocker?.reason === "frontmatter_invalid" ? blocker.error : null,
        readVersion: card.specReadVersion ?? null,
    };
}

/** The specs that need no read, by blob sha: the same content gives the same spec. */
function reusableSpecs(existing: CardRecord[]): Map<string, BacklogSpec> {
    const bySha = new Map<string, BacklogSpec>();
    for (const card of existing) {
        const spec = specFromCard(card, card.spec.path);
        if (
            spec?.sha &&
            spec.status &&
            spec.readVersion === SPEC_READ_VERSION
        ) {
            bySha.set(spec.sha, spec);
        }
    }
    return bySha;
}

function cardSpecFor(
    { existing, locate }: ReadInput,
    path: string
): BacklogSpec | null {
    const slug = locate(path)?.slug;
    const card =
        existing.find((candidate) => candidate.spec.path === path) ??
        existing.find((candidate) => candidate.slug === slug);
    return card ? specFromCard(card, path) : null;
}

function collect(outcomes: FileOutcome[]): Backlog {
    const backlog: Backlog = { specs: [], skipped: [] };
    for (const outcome of outcomes) {
        if (outcome.kind === "spec") {
            backlog.specs.push(outcome.spec);
        } else if (outcome.kind === "skipped") {
            backlog.skipped.push(outcome.skip);
        }
    }
    return backlog;
}

/** The files of the two spec folders: delivered first, then open, each group by path. */
function folderFilesOf(
    entries: GithubTreeEntry[],
    indexPath: string,
    locate: Locate
) {
    return entries
        .flatMap(({ path, type, mode, sha }) => {
            if (
                type !== "blob" ||
                !FILE_MODES.has(mode) ||
                path === indexPath
            ) {
                return [];
            }
            const location = locate(path);
            return location ? [{ path, sha, ...location }] : [];
        })
        .sort(
            (a, b) =>
                Number(b.delivered) - Number(a.delivered) ||
                a.path.localeCompare(b.path)
        );
}

/** Ids the backlog has a file for, read or only seen in a spec folder. */
function foundIds(
    folderFiles: { slug: string }[],
    outcomes: Iterable<FileOutcome>
): Set<string> {
    const found = new Set(folderFiles.map((file) => file.slug));
    for (const outcome of outcomes) {
        if (outcome.kind === "spec") {
            found.add(outcome.spec.id);
        }
    }
    return found;
}

/** The index gives the order; the folders say which specs exist. */
async function readFromFolders(
    input: ReadInput,
    indexPath: string,
    entries: GithubTreeEntry[]
): Promise<Backlog> {
    const folderFiles = folderFilesOf(entries, indexPath, input.locate);
    const folderByPath = new Map(folderFiles.map((file) => [file.path, file]));
    const inTree = new Set(entries.map((entry) => entry.path));
    const reusable = reusableSpecs(input.existing);
    const queue = [...new Set([...input.links, ...folderByPath.keys()])];

    const outcomes = new Map<string, FileOutcome>();
    const missing = new Set<string>();
    const toRead: string[] = [];
    for (const path of queue) {
        const sha = folderByPath.get(path)?.sha;
        const known = sha === undefined ? undefined : reusable.get(sha);
        if (known) {
            outcomes.set(path, { kind: "spec", spec: { ...known, path } });
        } else if (input.locate(path) && !inTree.has(path)) {
            missing.add(path);
        } else {
            toRead.push(path);
        }
    }

    const read = await mapWithConcurrency(
        toRead.slice(0, BACKLOG_SYNC_MAX_FILES),
        SPEC_READ_CONCURRENCY,
        async (path) => ({ path, outcome: await readSpecFile(input, path) })
    );
    for (const { path, outcome } of read) {
        outcomes.set(path, outcome);
    }
    const overLimit = new Set(toRead.slice(BACKLOG_SYNC_MAX_FILES));
    for (const path of overLimit) {
        const spec = cardSpecFor(input, path);
        if (spec) {
            outcomes.set(path, { kind: "spec", spec });
        }
    }

    const found = foundIds(folderFiles, outcomes.values());
    const ordered = queue.flatMap((path): FileOutcome[] => {
        const outcome = outcomes.get(path);
        // A link left behind by a spec that moved to its feature folder is not a broken link.
        if (missing.has(path) && !found.has(input.locate(path)?.slug ?? "")) {
            return [{ kind: "skipped", skip: { path, reason: "not_found" } }];
        }
        return outcome ? [outcome] : [];
    });
    const backlog = collect(ordered);
    for (const path of overLimit) {
        backlog.skipped.push({ path, reason: "limit" });
    }
    return backlog;
}

/**
 * Without a complete tree nothing is decided by what is absent from it: the index is read as
 * is, and a card it does not reach stays as the board knew it.
 */
async function readFromIndex(input: ReadInput): Promise<Backlog> {
    const { board, existing, links, locate } = input;
    const featuresDir = resolveRepoPath("", board.config.featuresDir);
    const linked = new Set(links);
    const checked = new Set<string>();

    const readLink = async (path: string): Promise<FileOutcome> => {
        checked.add(path);
        const outcome = await readSpecFile(input, path);
        const location = locate(path);
        const isStaleOpenLink =
            outcome.kind === "skipped" &&
            location !== null &&
            !location.delivered &&
            featuresDir !== null;
        if (!isStaleOpenLink) {
            return outcome;
        }
        const archived = `${featuresDir}/${location.slug}/spec.md`;
        if (linked.has(archived)) {
            return { kind: "ignored" };
        }
        checked.add(archived);
        const moved = await readSpecFile(input, archived);
        return moved.kind === "spec" ? moved : outcome;
    };

    const backlog = collect(
        await mapWithConcurrency(
            links.slice(0, BACKLOG_SYNC_MAX_FILES),
            SPEC_READ_CONCURRENCY,
            readLink
        )
    );
    for (const path of links.slice(BACKLOG_SYNC_MAX_FILES)) {
        backlog.skipped.push({ path, reason: "limit" });
    }

    const found = new Set(backlog.specs.map((spec) => spec.id));
    for (const card of existing) {
        const { path } = card.spec;
        if (
            card.orphan ||
            found.has(card.slug) ||
            checked.has(path) ||
            !locate(path)
        ) {
            continue;
        }
        const spec = specFromCard(card, path);
        if (spec) {
            backlog.specs.push(spec);
        }
    }
    return backlog;
}

/**
 * Reads the backlog on the base branch: the spec folders of `board.yml` and every `.md` the
 * index links to. Files without a frontmatter (READMEs, docs) are not specs and are left out
 * silently. `existing` are the board's cards, which spare the read of an unchanged file.
 */
export async function readBacklog(
    client: GithubClient,
    board: BoardDTO,
    existing: CardRecord[]
): Promise<BacklogRead> {
    const { backlog, baseBranch } = board.config;
    if (backlog.source === "manual") {
        return refuse("BOARD_BACKLOG_SOURCE_MANUAL", HTTP_STATUS.CONFLICT);
    }

    try {
        const [index, tree] = await Promise.all([
            client.readFile(board.repository, backlog.index, baseBranch),
            client.getTree(board.repository, baseBranch),
        ]);
        if (!index) {
            return refuse(
                "BOARD_BACKLOG_INDEX_NOT_FOUND",
                HTTP_STATUS.UNPROCESSABLE_ENTITY
            );
        }

        const input: ReadInput = {
            client,
            board,
            existing,
            links: extractBacklogLinks(index.content, backlog.index),
            locate: specLocator(board.config),
        };
        const read =
            tree === null || tree.truncated
                ? await readFromIndex(input)
                : await readFromFolders(input, backlog.index, tree.entries);

        return {
            ok: true,
            ...read,
            index: { path: backlog.index, sha: index.sha, ref: baseBranch },
        };
    } catch (error) {
        const response = githubErrorResponse(error);
        if (!response) {
            throw error;
        }
        return { ok: false, response };
    }
}
