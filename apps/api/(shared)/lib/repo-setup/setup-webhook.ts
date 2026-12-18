import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { boardIdForRepository } from "../board-import";

type SetupWebhookInput = {
    repositoryFullName: string;
    installationId: number | null;
    numbers?: number[];
    kind?: string;
    event?: { kind: string; merged?: boolean };
};

/** A pull request of a preparation that closed: merged moves it to `merged`, otherwise to `closed`. */
export async function applyToRepoSetup(
    parsed: SetupWebhookInput,
    now: Date
): Promise<boolean> {
    if (parsed.kind !== undefined || parsed.event?.kind !== "closed") {
        return false;
    }
    const setup = await repoSetupRepository.findById(
        boardIdForRepository(parsed.repositoryFullName)
    );
    if (
        setup === null ||
        parsed.installationId === null ||
        setup.repository.installationId !== parsed.installationId ||
        setup.pullRequest === null ||
        !parsed.numbers?.includes(setup.pullRequest.number)
    ) {
        return false;
    }
    await repoSetupRepository.save(
        setup.id,
        { status: parsed.event.merged === true ? "merged" : "closed" },
        now
    );
    return true;
}
