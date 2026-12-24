"use client";

import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import { Button } from "@repo/design-system/components/ui/button";
import { Card } from "@repo/design-system/components/ui/card";
import { Checkbox } from "@repo/design-system/components/ui/checkbox";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import { Label } from "@repo/design-system/components/ui/label";
import { unselectedDependencies } from "@repo/kanban-contract";
import type { CardSplitDTO } from "@repo/sdk/src/types";
import { useId, useState } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type SplitPartsPanelProps = {
    split: CardSplitDTO;
    canCreate: boolean;
    isCreating: boolean;
    boardsDictionary: BoardsDictionary;
    onCreate: (slugs: string[]) => void;
};

/**
 * The parts an agent proposed for a large request, each one kept or left out before the
 * drafts are created. Titles and texts come from the agent, so they render as plain text.
 */
export function SplitPartsPanel({
    split,
    canCreate,
    isCreating,
    boardsDictionary,
    onCreate,
}: SplitPartsPanelProps) {
    const splitCopy = boardsDictionary.drafts.split;
    const idPrefix = useId();
    const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
    const selected = split.parts
        .filter((part) => !skipped.has(part.slug))
        .map((part) => part.slug);
    const warnings = unselectedDependencies(split.parts, new Set(selected));
    const titleOf = (slug: string) =>
        split.parts.find((part) => part.slug === slug)?.title ?? slug;
    const count = selected.length;

    const toggle = (slug: string, checked: boolean) => {
        const next = new Set(skipped);
        if (checked) {
            next.delete(slug);
        } else {
            next.add(slug);
        }
        setSkipped(next);
    };

    let cost = fillMessage(splitCopy.runs, { count });
    if (count === 1) {
        cost = splitCopy.runsOne;
    } else if (count === 0) {
        cost = splitCopy.noneSelected;
    }

    return (
        <Card className="gap-5 p-4 sm:p-5">
            <div className="flex flex-col gap-1">
                <h2 className="font-semibold text-sm tracking-tight">
                    {splitCopy.title}
                </h2>
                <p className="max-w-[70ch] text-muted-foreground text-sm">
                    {fillMessage(
                        canCreate
                            ? splitCopy.description
                            : splitCopy.readOnlyDescription,
                        { count: split.parts.length }
                    )}
                </p>
            </div>
            <ol className="flex flex-col divide-y divide-border">
                {split.parts.map((part, index) => {
                    const id = `${idPrefix}-${part.slug}`;
                    return (
                        <li
                            className="flex min-w-0 gap-3 py-3 first:pt-0 last:pb-0"
                            key={part.slug}
                        >
                            <span
                                aria-hidden
                                className="w-4 shrink-0 font-mono text-muted-foreground text-xs leading-5"
                            >
                                {index + 1}
                            </span>
                            {canCreate ? (
                                <Checkbox
                                    checked={!skipped.has(part.slug)}
                                    className="mt-0.5"
                                    disabled={isCreating}
                                    id={id}
                                    onCheckedChange={(checked) =>
                                        toggle(part.slug, checked === true)
                                    }
                                />
                            ) : null}
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                {canCreate ? (
                                    <Label
                                        className="mb-0 break-words leading-5"
                                        htmlFor={id}
                                    >
                                        {part.title}
                                    </Label>
                                ) : (
                                    <span className="break-words font-medium text-sm leading-5">
                                        {part.title}
                                    </span>
                                )}
                                <p className="whitespace-pre-wrap break-words text-muted-foreground text-sm">
                                    {part.summary}
                                </p>
                                {part.dependsOn.length > 0 ? (
                                    <p className="break-words text-muted-foreground text-xs">
                                        {fillMessage(splitCopy.dependsOn, {
                                            titles: part.dependsOn
                                                .map(titleOf)
                                                .join(", "),
                                        })}
                                    </p>
                                ) : null}
                                {part.request === null ? null : (
                                    <Collapsible className="w-full min-w-0">
                                        <CollapsibleTrigger
                                            aria-label={`${splitCopy.showRequest}: ${part.title}`}
                                            className="rounded-xs text-signal text-xs underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                            {splitCopy.showRequest}
                                        </CollapsibleTrigger>
                                        <CollapsibleContent className="motion-reduce:animate-none">
                                            <p className="whitespace-pre-wrap break-words pt-2 text-sm">
                                                {part.request}
                                            </p>
                                        </CollapsibleContent>
                                    </Collapsible>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
            {canCreate ? (
                <div className="flex flex-col items-start">
                    <div aria-live="polite" className="w-full">
                        {warnings.length > 0 ? (
                            <Alert className="mb-5" role="note">
                                <AlertTitle>
                                    {splitCopy.warningTitle}
                                </AlertTitle>
                                <AlertDescription>
                                    <ul className="flex flex-col gap-1">
                                        {warnings.map((warning) => (
                                            <li
                                                key={`${warning.slug}-${warning.dependency}`}
                                            >
                                                {fillMessage(
                                                    splitCopy.warning,
                                                    {
                                                        part: titleOf(
                                                            warning.slug
                                                        ),
                                                        dependency: titleOf(
                                                            warning.dependency
                                                        ),
                                                    }
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                </AlertDescription>
                            </Alert>
                        ) : null}
                    </div>
                    <Button
                        disabled={count === 0}
                        loading={isCreating}
                        onClick={() => onCreate(selected)}
                        type="button"
                    >
                        {count === 1
                            ? splitCopy.createOne
                            : fillMessage(splitCopy.create, { count })}
                    </Button>
                    <p className="mt-2 text-muted-foreground text-xs">{cost}</p>
                </div>
            ) : null}
        </Card>
    );
}
