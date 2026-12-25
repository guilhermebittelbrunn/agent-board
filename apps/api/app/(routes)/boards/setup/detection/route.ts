import type { RepoSetupDetectionDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import {
    boardIdForRepository,
    toBoardRepository,
} from "@/(shared)/lib/board-import";
import {
    loadPreset,
    PresetUnavailableError,
} from "@/(shared)/lib/repo-setup/preset-source";
import { detectRepository } from "@/(shared)/lib/repo-setup/repo-detection";
import { resolveRepoSetupAccess } from "@/(shared)/lib/repo-setup/repo-setup-access";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { parseBoardPreviewQuery } from "@/(shared)/validation/board.schema";
import { requireSessionApi } from "@/app/(guards)/session";
import { env } from "@/env";

const failure = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

export const GET = requireSessionApi(async (req, ctx) => {
    const query = parseBoardPreviewQuery(req);
    if (!query.ok) {
        return query.response;
    }
    if (!env.BOARD_PRESET_REF) {
        return failure(
            "REPO_SETUP_PRESET_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }

    const access = await resolveRepoSetupAccess(
        ctx.profile,
        query.value.repository
    );
    if (!access.ok) {
        return access.response;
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

    const [detection, setup] = await Promise.all([
        detectRepository(access.client, access.repository, preset.manifest),
        repoSetupRepository.findById(
            boardIdForRepository(access.repository.fullName)
        ),
    ]);
    const data: RepoSetupDetectionDTO = {
        repository: toBoardRepository(access.repository),
        status: detection.hasBoardConfig ? "ready" : "needs_setup",
        presetRef: preset.ref,
        manifest: preset.manifest,
        lock: preset.lock,
        boardTemplate: preset.boardTemplate,
        facts: detection.facts,
        suggestedInstall: detection.suggestedInstall,
        stackMatchesAgentBoard: detection.stackMatchesAgentBoard,
        setupId: setup && setup.status !== "merged" ? setup.id : null,
    };
    return Response.json({ data });
});
