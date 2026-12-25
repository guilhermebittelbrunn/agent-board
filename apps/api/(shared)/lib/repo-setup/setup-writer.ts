import {
    appendTitledSection,
    extractBoardModeSection,
    insertBoardModeSection,
    mergeClaudeSettings,
    type PresetManifest,
    planSetupFiles,
    type RepoSetupFailureCode,
    type SetupPlanItem,
} from "@repo/kanban-contract";
import { buildSetupBoardYaml } from "@repo/kanban-contract/board-config-yaml";
import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { env } from "@/env";
import { resolveGithubClientMode } from "../github/github-app-config";
import {
    type GithubClient,
    type GithubNewTreeEntry,
    type GithubRepositoryRef,
    getGithubClient,
} from "../github/github-client";
import { GithubApiError } from "../github/github-errors";
import { loadPreset, type Preset } from "./preset-source";
import { enqueueAdaptation } from "./setup-adaptation";
import {
    asText,
    fetchLockedSkillFiles,
    fetchOwnSkillFiles,
    fileMode,
    readPresetFile,
    SkillUnavailableError,
    type SourceFile,
} from "./setup-sources";
import { checkSkillRefs } from "./skill-refs";

export const SETUP_LEASE_MS = 300_000;
const TIME_BUDGET_MS = 240_000;
const WRITE_SPACING_MS = 750;
const COMMIT_MESSAGE = (ref: string) =>
    `chore: set up agent-board pipeline (${ref})`;
const PULL_REQUEST_TITLE = "chore: set up agent-board pipeline";
const BOARD_CONFIG_PATH = ".kanban/board.yml";
const SETTINGS_PATH = ".claude/settings.json";
const CHECKED_PREFIXES = [
    ".claude/agents/",
    ".claude/commands/",
    ".claude/rules/",
];
const CHECKED_FILES = [".claude/cycle-policy.md", "CLAUDE.md"];
const SKILL_DIRECTORY = /^\.claude\/skills\/([^/]+)\/SKILL\.md$/;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class SetupFailure extends Error {
    readonly code: RepoSetupFailureCode;
    readonly detail: string | null;

    constructor(code: RepoSetupFailureCode, detail: string | null) {
        super(code);
        this.code = code;
        this.detail = detail;
    }
}

export function planFor(
    setup: Pick<RepoSetupRecord, "options" | "choices">,
    preset: Preset,
    facts: Parameters<typeof planSetupFiles>[0]["detection"]
) {
    return planSetupFiles({
        manifest: preset.manifest,
        lock: preset.lock,
        detection: facts,
        options: setup.options,
        choices: setup.choices,
    });
}

function refOf(setup: RepoSetupRecord): GithubRepositoryRef {
    const { installationId, owner, name } = setup.repository;
    return { installationId, owner, name };
}

async function existingText(
    client: GithubClient,
    setup: RepoSetupRecord,
    path: string
): Promise<string | null> {
    const file = await client.readFile(
        refOf(setup),
        path,
        setup.options.baseBranch
    );
    return file?.content ?? null;
}

async function mergedContent(
    client: GithubClient,
    setup: RepoSetupRecord,
    target: {
        manifest: PresetManifest;
        item: Extract<SetupPlanItem, { kind: "file" }>;
        presetText: string;
    }
): Promise<string | null> {
    const { manifest, item, presetText } = target;
    const file = manifest.files.find((entry) => entry.to === item.path);
    if (item.status !== "section" || !file) {
        return presetText;
    }
    const current = await existingText(client, setup, item.path);
    if (current === null) {
        return presetText;
    }
    if (item.path === SETTINGS_PATH) {
        const merged = mergeClaudeSettings(current, presetText);
        return merged.divergent ? null : merged.text;
    }
    if (file.mode === "adapt") {
        const section = extractBoardModeSection(presetText);
        return section === null
            ? null
            : insertBoardModeSection(current, section);
    }
    return appendTitledSection(current, presetText, file.title ?? "");
}

async function pipelineEntries(
    client: GithubClient,
    setup: RepoSetupRecord,
    preset: Preset,
    items: SetupPlanItem[]
): Promise<SourceFile[]> {
    const generated = buildSetupBoardYaml(
        preset.boardTemplate,
        setup.options,
        preset.ref
    );
    if (!generated.ok) {
        throw new SetupFailure("REPO_SETUP_ADAPTATION_FAILED", "board.yml");
    }
    const files: SourceFile[] = [];
    for (const item of items) {
        if (
            item.kind !== "file" ||
            item.status === "existing" ||
            item.status === "divergent"
        ) {
            continue;
        }
        const entry = preset.manifest.files.find(
            (file) => file.to === item.path
        );
        if (!entry) {
            continue;
        }
        const text =
            item.path === BOARD_CONFIG_PATH
                ? generated.text
                : await mergedContent(client, setup, {
                      manifest: preset.manifest,
                      item,
                      presetText: await readPresetFile(preset.ref, entry.from),
                  });
        if (text !== null) {
            files.push({
                path: item.path,
                bytes: Buffer.from(text),
                mode: fileMode(item.path),
            });
        }
    }
    return files;
}

async function toTreeEntries(
    client: GithubClient,
    ref: GithubRepositoryRef,
    files: SourceFile[],
    pace: () => Promise<void>
): Promise<GithubNewTreeEntry[]> {
    const entries: GithubNewTreeEntry[] = [];
    for (const file of files) {
        const text = asText(file.bytes);
        if (text === null) {
            await pace();
            entries.push({
                path: file.path,
                mode: file.mode,
                sha: await client.createBlob(
                    ref,
                    file.bytes.toString("base64")
                ),
            });
        } else {
            entries.push({ path: file.path, mode: file.mode, content: text });
        }
    }
    return entries;
}

async function runCheck(
    client: GithubClient,
    setup: RepoSetupRecord,
    preset: Preset
): Promise<string[]> {
    const ref = refOf(setup);
    const tree = await client.getTree(ref, setup.branch);
    const paths = tree?.entries.map((entry) => entry.path) ?? [];
    const installed = paths.flatMap(
        (path) => SKILL_DIRECTORY.exec(path)?.[1] ?? []
    );
    const wanted = new Set(preset.manifest.files.map((file) => file.to));
    const toRead = paths.filter(
        (path) =>
            CHECKED_FILES.includes(path) ||
            CHECKED_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
            (wanted.has(path) && path.startsWith("docs/"))
    );
    const files: { path: string; text: string }[] = [];
    for (const path of toRead.filter((item) => item.endsWith(".md"))) {
        const file = await client.readFile(ref, path, setup.branch);
        if (file) {
            files.push({ path, text: file.content });
        }
    }
    const lockNames = Object.keys(preset.lock.skills);
    return checkSkillRefs({
        pipelineSkills: new Set([
            ...preset.manifest.skills.own.map((skill) => skill.name),
            ...lockNames,
        ]),
        availableSkills: new Set([...installed, ...lockNames]),
        files,
    });
}

type WriteContext = {
    setup: RepoSetupRecord;
    preset: Preset;
    client: GithubClient;
    ref: GithubRepositoryRef;
    items: SetupPlanItem[];
    progress: RepoSetupRecord["progress"];
    pace: () => Promise<void>;
    save: (
        patch: Parameters<typeof repoSetupRepository.save>[1]
    ) => Promise<void>;
};

async function writePipelineTree(context: WriteContext): Promise<void> {
    const { setup, preset, client, ref, items, progress, pace, save } = context;
    if (setup.baseSha !== null && progress.treeSha !== null) {
        return;
    }
    const head = await client.getBranchHead(ref, setup.options.baseBranch);
    await pace();
    progress.treeSha = await client.createTree(
        ref,
        head.treeSha,
        await toTreeEntries(
            client,
            ref,
            await pipelineEntries(client, setup, preset, items),
            pace
        )
    );
    progress.step = "skills";
    progress.skillsTotal = items.filter(
        (item) => item.kind === "skill" && item.status === "new"
    ).length;
    setup.baseSha = head.sha;
    await save({ baseSha: head.sha, progress });
}

async function writeSkills(
    context: WriteContext,
    startedAt: number
): Promise<boolean> {
    const { preset, client, ref, items, progress, pace, save } = context;
    const pending = items.filter(
        (item): item is Extract<SetupPlanItem, { kind: "skill" }> =>
            item.kind === "skill" &&
            item.status === "new" &&
            !progress.skillsDone.includes(item.name)
    );
    for (const skill of pending) {
        if (Date.now() - startedAt > TIME_BUDGET_MS) {
            return false;
        }
        const files =
            skill.source === "own"
                ? await fetchOwnSkillFiles(preset.ref, skill.name)
                : await fetchLockedSkillFiles(
                      skill.name,
                      preset.lock.skills[skill.name]
                  );
        await pace();
        progress.treeSha = await client.createTree(
            ref,
            progress.treeSha ?? "",
            await toTreeEntries(client, ref, files, pace)
        );
        progress.skillsDone = [...progress.skillsDone, skill.name];
        await save({ progress });
    }
    return true;
}

async function writeCommitAndBranch(context: WriteContext): Promise<void> {
    const { setup, preset, client, ref, progress, pace, save } = context;
    if (progress.commitSha === null) {
        await pace();
        progress.commitSha = await client.createCommit(ref, {
            message: COMMIT_MESSAGE(preset.ref),
            tree: progress.treeSha ?? "",
            parents: [setup.baseSha ?? ""],
        });
        progress.step = "commit";
        await save({ progress });
    }
    if (progress.step === "commit" || progress.step === "skills") {
        await pace();
        const branch = await client.createBranchRef(
            ref,
            setup.branch,
            progress.commitSha
        );
        if (branch === "exists") {
            throw new SetupFailure("REPO_SETUP_BRANCH_EXISTS", setup.branch);
        }
        progress.step = "branch";
        await save({ progress });
    }
}

async function openPullRequest(context: WriteContext): Promise<void> {
    const { setup, preset, client, ref, progress, pace, save } = context;
    if (setup.pullRequest !== null) {
        return;
    }
    await pace();
    const pullRequest = await client.createPullRequest(ref, {
        head: setup.branch,
        base: setup.options.baseBranch,
        title: PULL_REQUEST_TITLE,
        body: `Prepares this repository for the agent-board with the preset ${preset.ref}.`,
        draft: true,
    });
    progress.step = "pullRequest";
    setup.pullRequest = {
        number: pullRequest.number,
        url: pullRequest.url,
        draft: true,
    };
    await save({
        progress,
        headSha: pullRequest.headSha,
        pullRequest: setup.pullRequest,
        status: "checking",
    });
}

/** `false` when the time budget ran out and the next execution has to continue. */
async function stepWrite(
    setup: RepoSetupRecord,
    preset: Preset,
    client: GithubClient,
    startedAt: number
): Promise<boolean> {
    const fake = resolveGithubClientMode(env) === "fake";
    const progress = { ...setup.progress };
    const context: WriteContext = {
        setup,
        preset,
        client,
        ref: refOf(setup),
        items: planFor(
            setup,
            preset,
            await detectionFor(client, setup, preset)
        ),
        progress,
        pace: async () => {
            if (!fake) {
                await sleep(WRITE_SPACING_MS);
            }
        },
        save: (patch) => repoSetupRepository.save(setup.id, patch, new Date()),
    };
    await writePipelineTree(context);
    if (!(await writeSkills(context, startedAt))) {
        return false;
    }
    await writeCommitAndBranch(context);
    await openPullRequest(context);
    return true;
}

async function detectionFor(
    client: GithubClient,
    setup: RepoSetupRecord,
    preset: Preset
) {
    const { detectRepository } = await import("./repo-detection");
    const { facts } = await detectRepository(
        client,
        {
            ...setup.repository,
            fullName: setup.repository.fullName,
            defaultBranch: setup.options.baseBranch,
        },
        preset.manifest
    );
    return facts;
}

/** Conferring the references and opening the pull request for review; runs after the files are written. */
export async function checkRepoSetup(
    client: GithubClient,
    setup: RepoSetupRecord,
    preset: Preset
): Promise<void> {
    const now = () => new Date();
    const problems = await runCheck(client, setup, preset);
    const pullRequest = setup.pullRequest;
    if (problems.length > 0 || pullRequest === null) {
        await repoSetupRepository.save(
            setup.id,
            { status: "check_failed", checkProblems: problems },
            now()
        );
        return;
    }
    const current = await client.getPullRequest(
        refOf(setup),
        pullRequest.number
    );
    if (current.nodeId) {
        await client.markReadyForReview(refOf(setup), current.nodeId);
    }
    await repoSetupRepository.save(
        setup.id,
        {
            status: "ready",
            checkProblems: [],
            headSha: current.headSha,
            pullRequest: { ...pullRequest, draft: false },
        },
        now()
    );
}

function failureOf(error: unknown): { code: string; detail: string | null } {
    if (error instanceof SetupFailure) {
        return { code: error.code, detail: error.detail };
    }
    if (error instanceof SkillUnavailableError) {
        return { code: "REPO_SETUP_SKILL_UNAVAILABLE", detail: error.skill };
    }
    if (error instanceof GithubApiError) {
        return {
            code:
                error.kind === "rate_limited"
                    ? "GITHUB_RATE_LIMITED"
                    : "GITHUB_UNAVAILABLE",
            detail: null,
        };
    }
    return { code: "GITHUB_UNAVAILABLE", detail: null };
}

/** Advances a preparation from its saved point; a second execution holding the lease makes this a no-op. */
export async function advanceRepoSetup(id: string): Promise<void> {
    const startedAt = Date.now();
    if (
        !(await repoSetupRepository.claimLease(id, new Date(), SETUP_LEASE_MS))
    ) {
        return;
    }
    const setup = await repoSetupRepository.findById(id);
    const client = getGithubClient();
    if (!(setup && client && env.BOARD_PRESET_REF)) {
        return;
    }
    try {
        const preset = await loadPreset(setup.presetRef);
        if (!(await stepWrite(setup, preset, client, startedAt))) {
            await repoSetupRepository.save(
                id,
                { leaseUntil: null },
                new Date()
            );
            return;
        }
        const written = await repoSetupRepository.findById(id);
        if (written?.options.adapt && written.runId === null) {
            await enqueueAdaptation(written, new Date());
        } else if (written) {
            await checkRepoSetup(client, written, preset);
        }
        await repoSetupRepository.save(id, { leaseUntil: null }, new Date());
    } catch (error) {
        await repoSetupRepository.save(
            id,
            { status: "failed", failure: failureOf(error), leaseUntil: null },
            new Date()
        );
    }
}
