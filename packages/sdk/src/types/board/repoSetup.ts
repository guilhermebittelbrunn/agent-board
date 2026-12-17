import type { GithubRepoRole } from "@repo/kanban-contract";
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
