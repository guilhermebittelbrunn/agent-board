"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import { planSetupFiles } from "@repo/kanban-contract";
import { buildSetupBoardYaml } from "@repo/kanban-contract/board-config-yaml";
import type { RepoSetupDetectionDTO } from "@repo/sdk/src/types";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { STICKY_ACTION_BAR_CLASS } from "@/shared/components/ui/pageLayout";
import {
    useFindRepoSetupById,
    useRepoSetupCrud,
} from "../(hooks)/useRepoSetupCrud";
import {
    buildRepoSetupFormSchema,
    type RepoSetupFormValues,
    toFileChoices,
    toSetupOptions,
} from "../(validations)/repoSetupFormSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { RepoSetupDetectionList } from "./RepoSetupDetectionList";
import { RepoSetupForm } from "./RepoSetupForm";
import { RepoSetupPreview } from "./RepoSetupPreview";
import { RepoSetupProgress } from "./RepoSetupProgress";
import { detectionRows, initialFormValues, planCounts } from "./repoSetupModel";

type RepoSetupStepProps = {
    detection: RepoSetupDetectionDTO;
    onBack: () => void;
    onMerged: () => void;
    boardsDictionary: BoardsDictionary;
};

type WorkspaceProps = RepoSetupStepProps & {
    initialValues: RepoSetupFormValues;
    stageLabels: Map<string, string>;
};

function RepoSetupWorkspace({
    detection,
    onBack,
    onMerged,
    boardsDictionary,
    initialValues,
    stageLabels,
}: WorkspaceProps) {
    const { dictionary } = getDictionary();
    const prepareCopy = boardsDictionary.wizard.prepare;
    const schema = useMemo(
        () => buildRepoSetupFormSchema(dictionary),
        [dictionary]
    );
    const form = useForm<RepoSetupFormValues>({
        resolver: zodResolver(schema),
        defaultValues: initialValues,
        mode: "onChange",
    });
    const values = useWatch({ control: form.control }) as RepoSetupFormValues;

    const options = useMemo(() => toSetupOptions(values), [values]);
    const result = useMemo(
        () =>
            buildSetupBoardYaml(
                detection.boardTemplate,
                options,
                detection.presetRef
            ),
        [detection.boardTemplate, detection.presetRef, options]
    );
    const plan = useMemo(
        () =>
            planSetupFiles({
                manifest: detection.manifest,
                lock: detection.lock,
                detection: detection.facts,
                options,
                choices: toFileChoices(values),
            }),
        [detection, options, values]
    );
    const rows = useMemo(() => detectionRows(detection), [detection]);
    const [setupId, setSetupId] = useState<string | null>(detection.setupId);
    const { openMutation } = useRepoSetupCrud();
    const { data: setup, isLoading: setupLoading } =
        useFindRepoSetupById(setupId);

    const openSetup = () =>
        openMutation.mutate(
            {
                repository: detection.repository.fullName,
                options,
                choices: toFileChoices(values),
            },
            { onSuccess: (opened) => setSetupId(opened.id) }
        );

    if (setupLoading) {
        return null;
    }
    if (setup) {
        return (
            <RepoSetupProgress
                boardsDictionary={boardsDictionary}
                onBack={() => setSetupId(null)}
                onContinue={onMerged}
                setup={setup}
            />
        );
    }

    return (
        <Form {...form}>
            <form
                className="flex flex-col gap-6"
                noValidate
                onSubmit={(event) => event.preventDefault()}
            >
                <RepoSetupDetectionList
                    baseBranch={detection.repository.defaultBranch}
                    boardsDictionary={boardsDictionary}
                    rows={rows}
                />
                <div>
                    <Badge variant="info">
                        {fillMessage(prepareCopy.preset, {
                            ref: detection.presetRef,
                        })}
                    </Badge>
                </div>
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <RepoSetupForm
                        boardsDictionary={boardsDictionary}
                        installDetected={detection.suggestedInstall !== null}
                        stageLabels={stageLabels}
                    />
                    <RepoSetupPreview
                        boardsDictionary={boardsDictionary}
                        plan={plan}
                        result={result}
                    />
                </div>
                <div
                    className={STICKY_ACTION_BAR_CLASS}
                    data-sticky-action-bar=""
                >
                    <span className="mr-auto text-muted-foreground text-xs">
                        {fillMessage(
                            prepareCopy.footer.summary,
                            planCounts(plan)
                        )}
                    </span>
                    <Button onClick={onBack} type="button" variant="outline">
                        {prepareCopy.footer.back}
                    </Button>
                    <Button
                        disabled={!result.ok || openMutation.isPending}
                        onClick={openSetup}
                        type="button"
                    >
                        {openMutation.isPending
                            ? prepareCopy.footer.opening
                            : prepareCopy.footer.open}
                    </Button>
                </div>
            </form>
        </Form>
    );
}

export function RepoSetupStep(props: RepoSetupStepProps) {
    const initial = useMemo(
        () => initialFormValues(props.detection),
        [props.detection]
    );

    if (!initial) {
        return (
            <LoadErrorState
                message={props.boardsDictionary.wizard.prepare.unavailable}
            />
        );
    }
    return (
        <RepoSetupWorkspace
            {...props}
            initialValues={initial.values}
            stageLabels={initial.stageLabels}
        />
    );
}
