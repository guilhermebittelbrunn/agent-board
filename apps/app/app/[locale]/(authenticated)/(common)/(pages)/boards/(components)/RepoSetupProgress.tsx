"use client";

import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import type { RepoSetupDTO } from "@repo/sdk/src/types";
import { useEffect, useState } from "react";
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

const NO_RUNNER_AFTER_MS = 120_000;

function useWaitsForRunner(setup: RepoSetupDTO): boolean {
    const { queuedAt, claimed } = setup.adaptation;
    const waiting =
        setup.status === "adapting" && !claimed && queuedAt !== null;
    const deadline = waiting ? Date.parse(queuedAt) + NO_RUNNER_AFTER_MS : null;
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (deadline === null) {
            return;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        const schedule = () => {
            const remaining = deadline - Date.now();
            if (!(remaining > 0)) {
                setNow(Date.now());
                return;
            }
            // Timers run on the monotonic clock and the deadline on the wall clock, so one can fire a few ms early.
            timer = setTimeout(schedule, remaining);
        };
        schedule();
        return () => clearTimeout(timer);
    }, [deadline]);

    return deadline !== null && now >= deadline;
}

type RepoSetupActionsProps = Pick<
    RepoSetupProgressProps,
    "setup" | "onContinue" | "onBack"
> & {
    copy: BoardsDictionary["wizard"]["prepare"]["progress"];
    canSkipAdaptation: boolean;
};

function RepoSetupActions({
    setup,
    copy,
    canSkipAdaptation,
    onContinue,
    onBack,
}: RepoSetupActionsProps) {
    const { retryMutation, mergeMutation, skipAdaptationMutation } =
        useRepoSetupCrud();

    return (
        <div className="flex flex-wrap gap-2">
            {setup.pullRequest && (
                <a
                    className={buttonVariants({ variant: "outline" })}
                    href={setup.pullRequest.url}
                    rel="noopener noreferrer"
                    target="_blank"
                >
                    {copy.viewPr}
                </a>
            )}
            {canSkipAdaptation && (
                <Button
                    disabled={skipAdaptationMutation.isPending}
                    onClick={() => skipAdaptationMutation.mutate(setup.id)}
                    type="button"
                    variant="outline"
                >
                    {skipAdaptationMutation.isPending
                        ? copy.skipping
                        : copy.skipAdaptation}
                </Button>
            )}
            {setup.status === "ready" && (
                <Button
                    disabled={mergeMutation.isPending}
                    onClick={() => mergeMutation.mutate(setup.id)}
                    type="button"
                >
                    {mergeMutation.isPending ? copy.merging : copy.merge}
                </Button>
            )}
            {(setup.status === "failed" || setup.status === "check_failed") && (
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
            {(setup.status === "closed" || setup.status === "failed") && (
                <Button onClick={onBack} type="button" variant="outline">
                    {copy.backToPrepare}
                </Button>
            )}
        </div>
    );
}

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
    const noRunner = useWaitsForRunner(setup);
    const canSkipAdaptation =
        noRunner ||
        (setup.status === "failed" &&
            setup.failure?.code === "REPO_SETUP_ADAPTATION_FAILED");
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
                {noRunner && (
                    <p className="text-muted-foreground text-sm">
                        {copy.noRunner}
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
                <RepoSetupActions
                    canSkipAdaptation={canSkipAdaptation}
                    copy={copy}
                    onBack={onBack}
                    onContinue={onContinue}
                    setup={setup}
                />
            </div>
        </section>
    );
}
