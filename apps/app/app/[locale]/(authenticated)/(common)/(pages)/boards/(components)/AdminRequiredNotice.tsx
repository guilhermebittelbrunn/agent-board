"use client";

import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { RunnerCommandLine } from "./RunnerCommandLine";

type AdminRequiredNoticeProps = {
    boardsDictionary: BoardsDictionary;
    link: string;
};

export function AdminRequiredNotice({
    boardsDictionary,
    link,
}: AdminRequiredNoticeProps) {
    const copy = boardsDictionary.wizard.adminRequired;

    return (
        <div className="flex flex-col gap-4">
            <Alert>
                <AlertTitle>{copy.alertTitle}</AlertTitle>
                <AlertDescription>{copy.alertDescription}</AlertDescription>
            </Alert>
            <RunnerCommandLine
                boardsDictionary={boardsDictionary}
                command={link}
                labels={{
                    copy: copy.copy,
                    copied: copy.copied,
                    copyFailed: copy.copyFailed,
                    copyAria: copy.copyAria,
                }}
            />
        </div>
    );
}
