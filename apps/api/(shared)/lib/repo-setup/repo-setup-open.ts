import { planSetupFiles, REPO_SETUP_BRANCH } from "@repo/kanban-contract";
import { buildSetupBoardYaml } from "@repo/kanban-contract/board-config-yaml";
import type { OpenRepoSetupRequest, UserDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NewRepoSetup } from "@/(shared)/repositories/repo-setup.repository";
import { env } from "@/env";
import { toBoardRepository } from "../board-import";
import { githubErrorResponse } from "../github/github-errors";
import { loadPreset, PresetUnavailableError } from "./preset-source";
import { detectRepository } from "./repo-detection";
import { resolveRepoSetupAccess } from "./repo-setup-access";
import { countSetupPlan } from "./setup-plan";

const failure = (code: string, status: number) => ({
    ok: false as const,
    response: Response.json({ error: { code } }, { status }),
});

export type PreparedRepoSetup =
    | { ok: false; response: Response }
    | { ok: true; document: NewRepoSetup; repositoryId: string };

/** Rereads the preset and the repository on the server and validates the board.yml the form would produce. */
export async function prepareRepoSetup(
    profile: UserDTO,
    input: OpenRepoSetupRequest
): Promise<PreparedRepoSetup> {
    if (!env.BOARD_PRESET_REF) {
        return failure(
            "REPO_SETUP_PRESET_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    const access = await resolveRepoSetupAccess(profile, input.repository);
    if (!access.ok) {
        return access;
    }
    if (!access.installed) {
        return failure(
            "GITHUB_REPOSITORY_NOT_ACCESSIBLE",
            HTTP_STATUS.NOT_FOUND
        );
    }

    let preset: Awaited<ReturnType<typeof loadPreset>>;
    try {
        preset = await loadPreset(env.BOARD_PRESET_REF);
    } catch (error) {
        if (error instanceof PresetUnavailableError) {
            return failure(
                "REPO_SETUP_PRESET_UNAVAILABLE",
                HTTP_STATUS.BAD_GATEWAY
            );
        }
        throw error;
    }

    try {
        const detection = await detectRepository(
            access.client,
            access.repository,
            preset.manifest
        );
        if (detection.hasBoardConfig) {
            return failure(
                "REPO_SETUP_ALREADY_CONFIGURED",
                HTTP_STATUS.CONFLICT
            );
        }
        const generated = buildSetupBoardYaml(
            preset.boardTemplate,
            input.options,
            preset.ref
        );
        if (!generated.ok) {
            return failure(
                "REPO_SETUP_CONFIG_INVALID",
                HTTP_STATUS.UNPROCESSABLE_ENTITY
            );
        }
        const items = planSetupFiles({
            manifest: preset.manifest,
            lock: preset.lock,
            detection: detection.facts,
            options: input.options,
            choices: input.choices,
        });
        return {
            ok: true,
            repositoryId: access.repository.fullName,
            document: {
                repository: toBoardRepository(access.repository),
                userId: profile.id,
                presetRef: preset.ref,
                options: input.options,
                choices: input.choices,
                counts: countSetupPlan(items),
                status: "writing",
                progress: {
                    step: "base",
                    skillsDone: [],
                    skillsTotal: 0,
                    treeSha: null,
                    commitSha: null,
                },
                branch: REPO_SETUP_BRANCH,
                baseSha: null,
                headSha: null,
                runId: null,
                pullRequest: null,
                checkProblems: [],
                failure: null,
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
