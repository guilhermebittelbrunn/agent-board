import { type BoardConfig, parseBoardConfig } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { describe, expect, it } from "vitest";
import {
    BACKLOG_SYNC_MAX_FILES,
    readBacklog,
    SPEC_READ_VERSION,
} from "@/(shared)/lib/backlog-read";
import { planBacklogSync } from "@/(shared)/lib/card-sync";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { type CardRecord, cardMapper } from "@/(shared)/mappers/card.mapper";

const BOARD_ID = "agent-board-demo--sample-app";
const INDEX = "specs/BACKLOG.md";
const OVER_LIMIT = 2;
const SLUG_DIGITS = 3;
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data as BoardConfig;
const board = {
    id: BOARD_ID,
    repository: { installationId: 1, owner: "o", name: "r" },
    config,
} as unknown as BoardDTO;

const open = (id: string) => `specs/features/${id}.md`;
const archived = (id: string) => `docs/features/${id}/spec.md`;
const file = (id: string, status = "approved", extra = "") =>
    `---\nid: ${id}\nstatus: ${status}\n${extra}---\n\n# ${id}\n`;
const index = (...paths: string[]) =>
    paths.map((path) => `- [x](../${path})`).join("\n");
// Content identifies a blob, which is all the reader assumes about a sha.
const shaOf = (content: string) => `sha:${content}`;

function repository(
    files: Record<string, string>,
    tree: "complete" | "truncated" | "absent" = "complete",
    modes: Record<string, string> = {}
) {
    const reads: string[] = [];
    const client = {
        readFile: (_repo: unknown, path: string) => {
            if (path !== INDEX) {
                reads.push(path);
            }
            const content = files[path];
            return Promise.resolve(
                content === undefined ? null : { sha: shaOf(content), content }
            );
        },
        getTree: () =>
            Promise.resolve(
                tree === "absent"
                    ? null
                    : {
                          entries: Object.entries(files).map(
                              ([path, content]) => ({
                                  path,
                                  type: "blob",
                                  mode: modes[path] ?? "100644",
                                  sha: shaOf(content),
                              })
                          ),
                          truncated: tree === "truncated",
                      }
            ),
    } as unknown as GithubClient;
    return { client, reads };
}

const card = (
    slug: string,
    path: string,
    content: string,
    {
        spec,
        ...overrides
    }: { spec?: Record<string, unknown>; [key: string]: unknown } = {}
): CardRecord =>
    cardMapper.toDTO({
        id: `${BOARD_ID}__${slug}`,
        boardId: BOARD_ID,
        slug,
        title: slug,
        spec: {
            path,
            sha: shaOf(content),
            status: "approved",
            ...spec,
        },
        lane: "tasks",
        specReadVersion: SPEC_READ_VERSION,
        ...overrides,
    });

async function read(
    repo: ReturnType<typeof repository>,
    existing: CardRecord[] = [],
    target: BoardDTO = board
) {
    const result = await readBacklog(repo.client, target, existing);
    if (!result.ok) {
        throw new Error("refused");
    }
    const ids = result.specs.map((spec) => spec.id);
    const plan = planBacklogSync({
        boardId: BOARD_ID,
        existing,
        specs: result.specs,
        config,
        now: new Date("2026-12-01T00:00:00.000Z"),
    });
    return {
        ...result,
        ids,
        plan,
        skipped: [...result.skipped, ...plan.skipped],
        reads: repo.reads,
    };
}

describe("readBacklog with the whole tree", () => {
    it("adds specs the index does not list after the listed ones, delivered first", async () => {
        const result = await read(
            repository({
                [INDEX]: index(open("z")),
                [open("z")]: file("z"),
                [open("b")]: file("b"),
                [archived("c")]: file("c", "done"),
                "specs/features/README.md": "# Specs",
            })
        );

        expect(result.ids).toEqual(["z", "c", "b"]);
        expect(result.skipped).toEqual([]);
    });

    it("ignores the stale link of a delivered spec, whatever its feature folder", async () => {
        const result = await read(
            repository({
                [INDEX]: index(open("a"), open("b"), open("gone")),
                [archived("a")]: file("a", "done"),
                [archived("another-folder")]: file("b", "done"),
            })
        );

        expect(result.ids).toEqual(["a", "b"]);
        expect(result.skipped).toEqual([
            { path: open("gone"), reason: "not_found" },
        ]);
    });

    it("reads a link that points outside both folders", async () => {
        const result = await read(
            repository({
                [INDEX]: index("docs/other.md"),
                "docs/other.md": file("other"),
            })
        );

        expect(result.ids).toEqual(["other"]);
    });

    it("takes an unchanged file from its card, even moved", async () => {
        const moved = file("moved", "done");
        const kept = file("kept", "approved", "depends_on: [moved]\n");
        const result = await read(
            repository({
                [INDEX]: index(open("kept")),
                [open("kept")]: kept,
                [archived("moved")]: moved,
            }),
            [
                card("kept", open("kept"), kept, {
                    spec: { dependsOn: ["moved"] },
                }),
                card("moved", open("moved"), moved, {
                    spec: { status: "done" },
                }),
            ]
        );

        expect(result.reads).toEqual([]);
        expect(result.specs.map((spec) => [spec.id, spec.path])).toEqual([
            ["kept", open("kept")],
            ["moved", archived("moved")],
        ]);
    });

    it.each([
        ["a spec still on its branch", {}, { ref: "feat/a" }],
        ["a draft", { lane: "drafts", stageKey: "spec" }, {}],
        ["a broken frontmatter", {}, { status: "" }],
        ["an older reader", { specReadVersion: null }, {}],
    ])("reads the file again for a card with %s", async (_name, over, spec) => {
        const content = file("a");
        const result = await read(
            repository({ [INDEX]: index(), [open("a")]: content }),
            [card("a", open("a"), content, { ...over, spec })]
        );

        expect(result.reads).toEqual([open("a")]);
        expect(result.specs[0]?.readVersion).toBe(SPEC_READ_VERSION);
    });

    it("counts only reads against the limit and keeps what the card knew beyond it", async () => {
        const slugs = Array.from(
            { length: BACKLOG_SYNC_MAX_FILES + OVER_LIMIT },
            (_, position) => `s-${String(position).padStart(SLUG_DIGITS, "0")}`
        );
        const files: Record<string, string> = {
            [INDEX]: index(),
            [open("same")]: file("same"),
        };
        for (const slug of slugs) {
            files[open(slug)] = file(slug);
        }
        const last = slugs.at(-1) as string;

        const result = await read(repository(files), [
            card("same", open("same"), files[open("same")] as string),
            card(last, open(last), "before the edit"),
        ]);

        expect(result.reads).toHaveLength(BACKLOG_SYNC_MAX_FILES);
        expect(result.skipped.map((skip) => skip.reason)).toEqual([
            "limit",
            "limit",
        ]);
        expect(result.specs.find((spec) => spec.id === last)?.sha).toBe(
            shaOf("before the edit")
        );
        expect(result.plan.summary.orphaned).toBe(0);
    });

    it("gives a duplicated id outside the index to the delivered file", async () => {
        const result = await read(
            repository({
                [INDEX]: index(),
                [open("a")]: file("a"),
                [archived("a")]: file("a", "done"),
            })
        );

        expect(result.specs[0]?.path).toBe(archived("a"));
        expect(result.skipped).toEqual([
            { path: open("a"), reason: "slug_duplicated" },
        ]);
    });

    it("satisfies a dependency delivered and absent from the index", async () => {
        const result = await read(
            repository({
                [INDEX]: index(open("a")),
                [open("a")]: file("a", "approved", "depends_on: [b]\n"),
                [archived("b")]: file("b", "done"),
            })
        );

        expect(result.plan.writes[0]).toMatchObject({
            kind: "create",
            document: { slug: "a", blockers: [], ready: true },
        });
    });

    it("discovers a symlink only when the index links it", async () => {
        const files = { [INDEX]: index(), [open("link")]: file("link") };
        const modes = { [open("link")]: "120000" };

        const unlisted = await read(repository(files, "complete", modes));
        const listed = await read(
            repository(
                { ...files, [INDEX]: index(open("link")) },
                "complete",
                modes
            )
        );

        expect(unlisted.ids).toEqual([]);
        expect(unlisted.reads).toEqual([]);
        expect(listed.ids).toEqual(["link"]);
    });

    it("lets the index order decide a duplicated id it lists", async () => {
        const result = await read(
            repository({
                [INDEX]: index(open("a")),
                [open("a")]: file("a"),
                [archived("a")]: file("a", "done"),
            })
        );

        expect(result.specs[0]?.path).toBe(open("a"));
        expect(result.skipped).toEqual([
            { path: archived("a"), reason: "slug_duplicated" },
        ]);
    });

    it("names a broken spec after its folder when the template has one", async () => {
        const custom = {
            ...board,
            config: {
                ...config,
                specAuthoring: {
                    ...config.specAuthoring,
                    path: "specs/{slug}/spec.md",
                },
            },
        } as BoardDTO;

        const result = await read(
            repository({
                [INDEX]: index(),
                "specs/one/spec.md": "---\nid: [\n---\n",
                "specs/two/spec.md": "---\nid: [\n---\n",
            }),
            [],
            custom
        );

        expect(result.ids).toEqual(["one", "two"]);
        expect(result.skipped).toEqual([]);
    });

    it("does not swallow an error that is not from GitHub", async () => {
        const client = {
            readFile: () => Promise.reject(new TypeError("boom")),
            getTree: () => Promise.resolve(null),
        } as unknown as GithubClient;

        await expect(readBacklog(client, board, [])).rejects.toThrow("boom");
    });

    it("refuses a repository without the index, even with specs in the folders", async () => {
        const result = await readBacklog(
            repository({ [open("a")]: file("a") }).client,
            board,
            []
        );

        expect(result.ok === false && result.response.status).toBe(
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    });
});

describe.each(["truncated", "absent"] as const)(
    "readBacklog with a %s tree",
    (tree) => {
        it("reads the index, follows a stale link and keeps what only the folders showed", async () => {
            const folderOnly = file("folder-only");
            const result = await read(
                repository(
                    {
                        [INDEX]: index(open("a"), open("b"), archived("b")),
                        [archived("a")]: file("a", "done"),
                        [archived("b")]: file("b", "done"),
                        [open("folder-only")]: folderOnly,
                        [open("unlisted")]: file("unlisted"),
                    },
                    tree
                ),
                [
                    card("folder-only", open("folder-only"), folderOnly),
                    card("deleted", open("deleted"), "x"),
                ]
            );

            expect(result.ids).toEqual(["a", "b", "folder-only", "deleted"]);
            expect(result.skipped).toEqual([]);
            expect(result.reads).not.toContain(open("unlisted"));
        });

        it("reports the links past the limit and keeps their cards", async () => {
            const paths = Array.from(
                { length: BACKLOG_SYNC_MAX_FILES + OVER_LIMIT },
                (_, position) => open(`s-${position}`)
            );
            const last = paths.at(-1) as string;
            const slug = `s-${paths.length - 1}`;

            const result = await read(
                repository(
                    {
                        [INDEX]: index(...paths),
                        ...Object.fromEntries(
                            paths.map((path, position) => [
                                path,
                                file(`s-${position}`),
                            ])
                        ),
                    },
                    tree
                ),
                [card(slug, last, "before the edit")]
            );

            expect(result.reads).toHaveLength(BACKLOG_SYNC_MAX_FILES);
            expect(result.skipped.map((skip) => skip.reason)).toEqual([
                "limit",
                "limit",
            ]);
            expect(result.ids).toContain(slug);
            expect(result.plan.summary.orphaned).toBe(0);
        });

        it("orphans a card whose file was looked for and is gone", async () => {
            const result = await read(
                repository({ [INDEX]: index(open("gone")) }, tree),
                [card("gone", open("gone"), "x")]
            );

            expect(result.ids).toEqual([]);
            expect(result.plan.summary.orphaned).toBe(1);
            expect(result.skipped).toEqual([
                { path: open("gone"), reason: "not_found" },
            ]);
        });
    }
);
