export const MAX_BRANCH_CHANGED_FILES = 300;

export const BRANCH_FILE_STATUSES = [
    "added",
    "modified",
    "removed",
    "renamed",
] as const;
export type BranchFileStatus = (typeof BRANCH_FILE_STATUSES)[number];

export type BranchChangedFile = {
    path: string;
    /** Set only for a rename. */
    previousPath: string | null;
    status: BranchFileStatus;
    additions: number;
    deletions: number;
};

/** What a card branch changed against the base, read from GitHub at one head. */
export type BranchChangesSummary = {
    base: string;
    headSha: string;
    additions: number;
    deletions: number;
    changedFiles: number;
    /** `false` when GitHub cut the list and no pull request gave the totals: they count only the listed files. */
    totalsExact: boolean;
    /** The list holds fewer files than the branch changed. */
    truncated: boolean;
    files: BranchChangedFile[];
};
