import type {
    GithubRepoRole,
    PresetManifest,
    RepoDetectionFacts,
    SkillsLock,
} from "@repo/kanban-contract";
import type { BoardRepositoryDTO, RepositoryBoardLink } from "./board";

export type RepositoryVerificationDTO = {
    repository: { owner: string; name: string; fullName: string };
    installation: "installed" | "missing";
    /** `null` when the App slug is not configured on the API. */
    installUrl: string | null;
    access: null | {
        repository: BoardRepositoryDTO;
        githubRole: GithubRepoRole;
        board: RepositoryBoardLink;
        /** Creating a board takes admin on the repository; maintain only prepares it. */
        canCreateBoard: boolean;
    };
};

export type RepoSetupDetectionDTO = {
    repository: BoardRepositoryDTO;
    /** `ready`: the repository already has a `.kanban/board.yml`. */
    status: "ready" | "needs_setup";
    presetRef: string;
    manifest: PresetManifest;
    lock: SkillsLock;
    /** The preset's `.kanban/board.yml`, the model the form fills in. */
    boardTemplate: string;
    facts: RepoDetectionFacts;
    suggestedInstall: string | null;
    stackMatchesAgentBoard: boolean;
};
