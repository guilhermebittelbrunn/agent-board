"use client";

import { buttonVariants } from "@repo/design-system/components/ui/button";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { RunnerCommandLine } from "./RunnerCommandLine";

type BoardsFirstAccessProps = {
    newBoardUrl: string;
    boardsDictionary: BoardsDictionary;
};

function FirstAccessStep({
    value,
    title,
    body,
    action,
    children,
}: {
    value: number;
    title: string;
    body: string;
    action?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <li className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
            <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-full border bg-background font-medium font-mono text-muted-foreground text-xs tabular-nums"
            >
                {value}
            </span>
            <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1.5">
                <h2 className="font-semibold text-sm">{title}</h2>
                <p className="text-pretty text-muted-foreground text-sm">
                    {body}
                </p>
                {children ? <div className="pt-1.5">{children}</div> : null}
            </div>
            {action ? (
                <div className="ml-10 shrink-0 sm:ml-0">{action}</div>
            ) : null}
        </li>
    );
}

export function BoardsFirstAccess({
    newBoardUrl,
    boardsDictionary,
}: BoardsFirstAccessProps) {
    const firstAccessCopy = boardsDictionary.firstAccess;
    const applyKitCopy = firstAccessCopy.applyKit;

    return (
        <ol className="flex max-w-3xl flex-col divide-y rounded-lg border bg-card">
            <FirstAccessStep
                body={firstAccessCopy.installApp.body}
                title={firstAccessCopy.installApp.title}
                value={1}
            />
            <FirstAccessStep
                body={applyKitCopy.body}
                title={applyKitCopy.title}
                value={2}
            >
                <RunnerCommandLine
                    boardsDictionary={boardsDictionary}
                    command={applyKitCopy.command}
                    labels={{
                        copy: applyKitCopy.copy,
                        copied: applyKitCopy.copied,
                        copyFailed: applyKitCopy.copyFailed,
                        copyAria: applyKitCopy.copyAria,
                    }}
                />
            </FirstAccessStep>
            <FirstAccessStep
                action={
                    <Link className={buttonVariants()} href={newBoardUrl}>
                        <PlusIcon aria-hidden />
                        {firstAccessCopy.createBoard.action}
                    </Link>
                }
                body={firstAccessCopy.createBoard.body}
                title={firstAccessCopy.createBoard.title}
                value={3}
            />
        </ol>
    );
}
