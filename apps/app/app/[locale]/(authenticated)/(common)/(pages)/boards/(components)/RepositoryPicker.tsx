import { Badge } from "@repo/design-system/components/ui/badge";
import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import type { ImportableRepositoryDTO } from "@repo/sdk/src/types";
import { ArrowRightIcon, GithubIcon } from "lucide-react";
import Link from "next/link";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

const SKELETON_ROWS = ["first", "second", "third"];

const LIST_CLASS = "flex flex-col divide-y rounded-lg border bg-card";

type RepositoryPickerProps = {
    repositories: ImportableRepositoryDTO[];
    isLoading: boolean;
    loadError: string | null;
    onChoose: (fullName: string) => void;
    boardUrl: (boardId: string) => string;
    boardsDictionary: BoardsDictionary;
};

export function RepositoryPicker({
    repositories,
    isLoading,
    loadError,
    onChoose,
    boardUrl,
    boardsDictionary,
}: RepositoryPickerProps) {
    const repositoryCopy = boardsDictionary.wizard.repository;

    if (isLoading) {
        return (
            <div aria-hidden className={LIST_CLASS}>
                {SKELETON_ROWS.map((row) => (
                    <div
                        className="flex items-center gap-3 px-4 py-3"
                        key={row}
                    >
                        <Skeleton className="size-4 rounded-full" />
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="ml-auto h-7 w-20" />
                    </div>
                ))}
            </div>
        );
    }
    if (loadError) {
        return <LoadErrorState message={loadError} />;
    }
    if (repositories.length === 0) {
        return <LoadErrorState message={repositoryCopy.empty} />;
    }

    return (
        <ul className={LIST_CLASS}>
            {repositories.map((repository) => {
                const { board } = repository;
                return (
                    <li
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
                        key={repository.fullName}
                    >
                        <GithubIcon
                            aria-hidden
                            className="size-4 shrink-0 text-muted-foreground"
                        />
                        <span className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                            <span
                                className="break-all font-medium font-mono text-[13px]"
                                translate="no"
                            >
                                {repository.fullName}
                            </span>
                            {repository.private ? (
                                <Badge variant="neutral">
                                    {repositoryCopy.private}
                                </Badge>
                            ) : null}
                        </span>
                        <span className="ml-7 flex shrink-0 items-center gap-2 sm:ml-0">
                            {board === "taken" ? (
                                <Badge variant="outline">
                                    {repositoryCopy.taken}
                                </Badge>
                            ) : null}
                            {board !== null && board !== "taken" ? (
                                <Link
                                    className={buttonVariants({
                                        variant: "ghost",
                                        size: "sm",
                                    })}
                                    href={boardUrl(board.boardId)}
                                >
                                    {repositoryCopy.openBoard}
                                    <ArrowRightIcon aria-hidden />
                                </Link>
                            ) : null}
                            {board === null ? (
                                <Button
                                    onClick={() =>
                                        onChoose(repository.fullName)
                                    }
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                >
                                    {repositoryCopy.choose}
                                </Button>
                            ) : null}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
