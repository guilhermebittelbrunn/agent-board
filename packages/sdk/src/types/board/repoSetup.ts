import type {
    GithubRepoRole,
    PresetManifest,
    RepoDetectionFacts,
    RepoSetupOptions,
    RepoSetupStatus,
    RepoSetupStep,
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
    /** A preparation already opened for this repository and not merged: the wizard resumes it. */
    setupId: string | null;
};

export type RepoSetupChoices = Record<string, "keep" | "preset">;

export type OpenRepoSetupRequest = {
    repository: string;
    options: RepoSetupOptions;
    choices: RepoSetupChoices;
};

export type RepoSetupDTO = {
    id: string;
    repository: BoardRepositoryDTO;
    presetRef: string;
    status: RepoSetupStatus;
    progress: {
        step: RepoSetupStep;
        skillsDone: number;
        skillsTotal: number;
    };
    branch: string;
    baseBranch: string;
    commitSha: string | null;
    pullRequest: { number: number; url: string; draft: boolean } | null;
    checkProblems: string[];
    failure: { code: string; detail: string | null } | null;
    counts: { created: number; sections: number; kept: number; skills: number };
    /** The adaptation run the runner picks up; both are empty outside `adapting`. */
    adaptation: { queuedAt: string | null; claimed: boolean };
    createdAt: string;
    updatedAt: string;
};
