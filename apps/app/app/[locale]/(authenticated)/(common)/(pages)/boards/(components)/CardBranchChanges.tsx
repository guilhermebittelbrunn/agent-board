"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { Card } from "@repo/design-system/components/ui/card";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { getDictionary } from "@repo/internationalization/client";
import type { BranchFileStatus } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardBranchChangedFileDTO,
    CardBranchChangesDTO,
    CardDTO,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { ChevronDownIcon } from "lucide-react";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useFindCardBranchChanges } from "../(hooks)/useFindCardBranchChanges";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { shortSha } from "./shortSha";

type CardBranchChangesProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

type ChangesCopy = BoardsDictionary["cardDetail"]["changes"];
type ReadyChanges = Extract<CardBranchChangesDTO, { status: "ready" }>;

const LOADING_ROWS = ["first", "second", "third"];
const MUTED = "text-muted-foreground text-sm";

const STATUS_VARIANT: Record<BranchFileStatus, "success" | "neutral" | "info"> =
    {
        added: "success",
        modified: "neutral",
        removed: "neutral",
        renamed: "info",
    };

function Lines({
    additions,
    deletions,
    copy,
}: {
    additions: number;
    deletions: number;
    copy: ChangesCopy;
}) {
    return (
        <span
            aria-label={fillMessage(copy.linesLabel, { additions, deletions })}
            className="shrink-0 font-mono text-xs tabular-nums"
            role="img"
        >
            <span aria-hidden className="text-success">
                +{additions}
            </span>{" "}
            <span aria-hidden className="text-destructive">
                −{deletions}
            </span>
        </span>
    );
}

function FileRow({
    file,
    copy,
}: {
    file: CardBranchChangedFileDTO;
    copy: ChangesCopy;
}) {
    const label =
        file.status === "renamed" && file.previousPath
            ? fillMessage(copy.renamedFrom, {
                  from: file.previousPath,
                  to: file.path,
              })
            : file.path;
    return (
        <li className="flex items-start justify-between gap-3 py-1.5">
            <div className="flex min-w-0 items-start gap-2">
                <Badge
                    className="shrink-0"
                    variant={STATUS_VARIANT[file.status]}
                >
                    {copy.statuses[file.status]}
                </Badge>
                <a
                    className="min-w-0 break-all rounded-sm font-mono text-xs underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    href={file.url}
                    rel="noreferrer noopener"
                    target="_blank"
                    translate="no"
                >
                    {label}
                </a>
            </div>
            <Lines
                additions={file.additions}
                copy={copy}
                deletions={file.deletions}
            />
        </li>
    );
}

function ReadyContent({
    data,
    copy,
}: {
    data: ReadyChanges;
    copy: ChangesCopy;
}) {
    if (data.files.length === 0) {
        return (
            <p className={MUTED}>
                {fillMessage(copy.empty, { base: data.base })}
            </p>
        );
    }
    const summary = fillMessage(
        data.changedFiles === 1 ? copy.summaryOne : copy.summary,
        { files: data.changedFiles, sha: shortSha(data.headSha) }
    );
    const warning = data.totalsExact
        ? fillMessage(copy.truncatedExact, {
              shown: data.files.length,
              total: data.changedFiles,
          })
        : fillMessage(copy.truncatedPartial, { shown: data.files.length });
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <Lines
                    additions={data.additions}
                    copy={copy}
                    deletions={data.deletions}
                />
                <span className="text-muted-foreground">{summary}</span>
            </div>
            {data.truncated ? (
                <p className="text-muted-foreground text-xs">{warning}</p>
            ) : null}
            <ul className="flex flex-col divide-y">
                {data.files.map((file) => (
                    <FileRow copy={copy} file={file} key={file.path} />
                ))}
            </ul>
            <a
                className="w-fit rounded-sm text-sm underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                href={data.url}
                rel="noreferrer noopener"
                target="_blank"
            >
                {copy.openOnGithub}
            </a>
        </div>
    );
}

function BranchChangesContent({
    boardId,
    slug,
    copy,
}: {
    boardId: string;
    slug: string;
    copy: ChangesCopy;
}) {
    const { locale } = getDictionary();
    const { data, isLoading, error, refetch, isFetching } =
        useFindCardBranchChanges(boardId, slug);

    if (isLoading) {
        return (
            <div className="flex flex-col gap-2">
                {LOADING_ROWS.map((row) => (
                    <Skeleton className="h-5 w-full" key={row} />
                ))}
            </div>
        );
    }
    if (error) {
        return (
            <div className="flex flex-col items-center gap-3">
                <LoadErrorState
                    className="w-full py-6"
                    message={handleClientError(
                        new FormattedError(error, locale)
                    )}
                />
                <Button
                    disabled={isFetching}
                    onClick={() => refetch()}
                    size="sm"
                    variant="outline"
                >
                    {copy.retry}
                </Button>
            </div>
        );
    }
    if (data?.status === "ready") {
        return <ReadyContent copy={copy} data={data} />;
    }
    return <p className={MUTED}>{copy.missing}</p>;
}

/** Collapsed until opened: the read goes to GitHub, so nothing loads with the page. */
export function CardBranchChanges({
    board,
    card,
    boardsDictionary,
}: CardBranchChangesProps) {
    const copy = boardsDictionary.cardDetail.changes;
    if (card.branch === null || card.lane === "tasks") {
        return null;
    }
    return (
        <Card className="gap-4 p-4">
            <Collapsible className="flex flex-col gap-4">
                <h2>
                    <CollapsibleTrigger className="group flex min-h-6 w-full items-center justify-between gap-2 rounded-sm text-left font-semibold text-sm tracking-tight focus-visible:outline-2 focus-visible:outline-ring [&[data-state=open]>svg]:rotate-180">
                        {copy.title}
                        <ChevronDownIcon
                            aria-hidden
                            className="size-4 transition-transform duration-150 ease-(--ease-out)"
                        />
                    </CollapsibleTrigger>
                </h2>
                <CollapsibleContent>
                    <BranchChangesContent
                        boardId={board.id}
                        copy={copy}
                        slug={card.slug}
                    />
                </CollapsibleContent>
            </Collapsible>
        </Card>
    );
}
