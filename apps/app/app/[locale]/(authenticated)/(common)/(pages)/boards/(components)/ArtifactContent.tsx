"use client";

import {
    Empty,
    EmptyHeader,
    EmptyTitle,
} from "@repo/design-system/components/ui/empty";
import {
    ARTIFACT_CSV_PREVIEW_MAX_ROWS,
    type ArtifactPreviewKind,
} from "@repo/kanban-contract";
import { useMemo } from "react";
import { parseCsvPreview } from "./artifactCsv";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { type SpecLinkBase, SpecMarkdown } from "./SpecMarkdown";

type ArtifactContentProps = {
    kind: ArtifactPreviewKind;
    content: string;
    links: SpecLinkBase;
    boardsDictionary: BoardsDictionary;
    onOpenRepoFile: (path: string) => void;
};

function CsvTable({
    content,
    boardsDictionary,
}: Pick<ArtifactContentProps, "content" | "boardsDictionary">) {
    const previewCopy = boardsDictionary.cardDetail.artifacts.preview;
    const { header, rows, totalRows } = useMemo(
        () => parseCsvPreview(content, ARTIFACT_CSV_PREVIEW_MAX_ROWS),
        [content]
    );

    return (
        <div className="flex min-w-0 flex-col gap-2">
            <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full border-collapse text-sm">
                    <thead>
                        <tr>
                            {header.map((cell, index) => (
                                <th
                                    className="whitespace-nowrap border-border border-b bg-muted/60 px-3 py-1.5 text-left font-medium text-muted-foreground text-xs"
                                    // biome-ignore lint/suspicious/noArrayIndexKey: cells have no id and never reorder
                                    key={index}
                                >
                                    {cell}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, rowIndex) => (
                            <tr
                                className="border-border border-b last:border-b-0"
                                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id and never reorder
                                key={rowIndex}
                            >
                                {row.map((cell, index) => (
                                    <td
                                        className="px-3 py-1.5 align-top"
                                        // biome-ignore lint/suspicious/noArrayIndexKey: cells have no id and never reorder
                                        key={index}
                                    >
                                        {cell}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {totalRows > rows.length ? (
                <p className="text-muted-foreground text-xs">
                    {fillMessage(previewCopy.csvTruncated, {
                        shown: String(rows.length),
                        total: String(totalRows),
                    })}
                </p>
            ) : null}
        </div>
    );
}

/** A committed file drawn by its kind: text and tables as text nodes, HTML in a script-less sandboxed frame. */
export function ArtifactContent({
    kind,
    content,
    links,
    boardsDictionary,
    onOpenRepoFile,
}: ArtifactContentProps) {
    if (content.trim() === "") {
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyTitle>
                        {boardsDictionary.cardDetail.artifacts.preview.empty}
                    </EmptyTitle>
                </EmptyHeader>
            </Empty>
        );
    }
    if (kind === "markdown") {
        return (
            <SpecMarkdown
                content={content}
                links={links}
                onOpenRepoFile={onOpenRepoFile}
            />
        );
    }
    if (kind === "html") {
        return (
            <iframe
                className="h-[70dvh] w-full rounded-md border border-border"
                referrerPolicy="no-referrer"
                sandbox=""
                // A page with no background of its own is drawn on white, not on the board theme.
                srcDoc={content}
                style={{ backgroundColor: "white" }}
                title={fillMessage(
                    boardsDictionary.cardDetail.artifacts.preview.htmlFrame,
                    { path: links.documentPath }
                )}
            />
        );
    }
    if (kind === "csv") {
        return (
            <CsvTable boardsDictionary={boardsDictionary} content={content} />
        );
    }
    return (
        <pre
            className="max-w-full overflow-x-auto rounded-md bg-muted px-3 py-2.5 font-mono text-[13px] leading-5"
            translate="no"
        >
            <code>{content}</code>
        </pre>
    );
}
