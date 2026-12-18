"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import type { RepoSetupDTO } from "@repo/sdk/src/types";
import { useRepoSetupCrud } from "../(hooks)/useRepoSetupCrud";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type RepoSetupProgressProps = {
    setup: RepoSetupDTO;
    boardsDictionary: BoardsDictionary;
    onContinue: () => void;
    onBack: () => void;
};

const STATUS_COPY_KEY = {
    writing: "writing",
    adapting: "adapting",
    checking: "checking",
    ready: "ready",
    merged: "merged",
    check_failed: "checkFailed",
    failed: "failed",
    closed: "closed",
} as const;

export function RepoSetupProgress({
    setup,
    boardsDictionary,
    onContinue,
    onBack,
}: RepoSetupProgressProps) {
    const { dictionary } = getDictionary();
    const apiErrors = dictionary.packages.utils.apiErrors as Record<
        string,
        string
    >;
    const copy = boardsDictionary.wizard.prepare.progress;
    const { retryMutation, mergeMutation } = useRepoSetupCrud();
    const failureMessage = setup.failure
        ? (apiErrors[setup.failure.code] ??
          dictionary.packages.utils.error.unexpected)
        : null;

    return (
        <section aria-live="polite" className="flex flex-col gap-4">
            <h2 className="font-semibold text-lg">{copy.title}</h2>
            <div className="flex flex-col gap-4">
                <p className="font-medium text-sm">
                    {copy.status[STATUS_COPY_KEY[setup.status]]}
                </p>
                {setup.status === "writing" &&
                    setup.progress.skillsTotal > 0 && (
                        <p className="text-muted-foreground text-sm">
                            {fillMessage(copy.skills, {
                                done: setup.progress.skillsDone,
                                total: setup.progress.skillsTotal,
                            })}
                        </p>
                    )}
                {failureMessage && (
                    <p className="text-destructive text-sm" role="alert">
                        {failureMessage}
                        {setup.failure?.detail
                            ? ` ${fillMessage(copy.failureDetail, { detail: setup.failure.detail })}`
                            : ""}
                    </p>
                )}
                {setup.checkProblems.length > 0 && (
                    <ul className="list-disc pl-5 text-sm">
                        {setup.checkProblems.map((problem) => (
                            <li key={problem}>{problem}</li>
                        ))}
                    </ul>
                )}
                <div className="flex flex-wrap gap-2">
                    {setup.pullRequest && (
                        <Button
                            onClick={() =>
                                window.open(
                                    setup.pullRequest?.url,
                                    "_blank",
                                    "noopener,noreferrer"
                                )
                            }
                            type="button"
                            variant="outline"
                        >
                            {copy.viewPr}
                        </Button>
                    )}
                    {setup.status === "ready" && (
                        <Button
                            disabled={mergeMutation.isPending}
                            onClick={() => mergeMutation.mutate(setup.id)}
                            type="button"
                        >
                            {mergeMutation.isPending
                                ? copy.merging
                                : copy.merge}
                        </Button>
                    )}
                    {(setup.status === "failed" ||
                        setup.status === "check_failed") && (
                        <Button
                            disabled={retryMutation.isPending}
                            onClick={() => retryMutation.mutate(setup.id)}
                            type="button"
                        >
                            {copy.retry}
                        </Button>
                    )}
                    {setup.status === "merged" && (
                        <Button onClick={onContinue} type="button">
                            {copy.continue}
                        </Button>
                    )}
                    {(setup.status === "closed" ||
                        setup.status === "failed") && (
                        <Button
                            onClick={onBack}
                            type="button"
                            variant="outline"
                        >
                            {copy.backToPrepare}
                        </Button>
                    )}
                </div>
            </div>
        </section>
    );
}
