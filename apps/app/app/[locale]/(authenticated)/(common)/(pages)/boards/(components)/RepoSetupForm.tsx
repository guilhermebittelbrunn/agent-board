"use client";

import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { HookFormRadioGroup } from "@repo/design-system/components/form/hookform/hookformRadioGroup";
import { HookFormSelect } from "@repo/design-system/components/form/hookform/hookformSelect";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Card } from "@repo/design-system/components/ui/card";
import {
    effortSchema,
    MAX_SETUP_REWORK_LOOPS,
    modelAliasSchema,
} from "@repo/kanban-contract";
import { useFormContext, useWatch } from "react-hook-form";
import { FormContainer } from "@/shared/components/ui/FormContainer";
import type { RepoSetupFormValues } from "../(validations)/repoSetupFormSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type RepoSetupFormProps = {
    stageLabels: Map<string, string>;
    installDetected: boolean;
    boardsDictionary: BoardsDictionary;
};

const modelOptions = modelAliasSchema.options.map((value) => ({
    value,
    label: value,
}));
const reworkOptions = Array.from(
    { length: MAX_SETUP_REWORK_LOOPS + 1 },
    (_, count) => ({ value: String(count), label: String(count) })
);

function FieldHelp({ children }: { children: string }) {
    return <p className="text-muted-foreground text-xs">{children}</p>;
}

export function RepoSetupForm({
    stageLabels,
    installDetected,
    boardsDictionary,
}: RepoSetupFormProps) {
    const copy = boardsDictionary.wizard.prepare.form;
    const { control, formState } = useFormContext<RepoSetupFormValues>();
    const backlogSource = useWatch({ control, name: "backlogSource" });
    const stages = useWatch({ control, name: "stages" });
    const stagesError = formState.errors.stages;
    const effortOptions = effortSchema.options.map((value) => ({
        value,
        label: boardsDictionary.effort[value],
    }));

    return (
        <div className="flex flex-col gap-6">
            <Card className="gap-4 p-4">
                <h2 className="font-semibold text-sm">{copy.boardCard}</h2>
                <HookFormInput<RepoSetupFormValues>
                    autoComplete="off"
                    label={copy.name}
                    name="name"
                    required
                />
                <FormContainer>
                    <div className="flex flex-col gap-1">
                        <HookFormInput<RepoSetupFormValues>
                            autoCapitalize="none"
                            autoComplete="off"
                            className="font-mono"
                            label={copy.baseBranch}
                            name="baseBranch"
                            required
                            spellCheck={false}
                        />
                        <FieldHelp>{copy.baseBranchHelp}</FieldHelp>
                    </div>
                    <div className="flex flex-col gap-1">
                        <HookFormInput<RepoSetupFormValues>
                            autoCapitalize="none"
                            autoComplete="off"
                            className="font-mono"
                            label={copy.branchPattern}
                            name="branchPattern"
                            required
                            spellCheck={false}
                        />
                        <FieldHelp>{copy.branchPatternHelp}</FieldHelp>
                    </div>
                </FormContainer>
                <HookFormRadioGroup<RepoSetupFormValues>
                    label={copy.backlogSource}
                    name="backlogSource"
                    options={[
                        { value: "specs", label: copy.backlogSpecs },
                        { value: "manual", label: copy.backlogManual },
                    ]}
                />
                <HookFormSwitch<RepoSetupFormValues>
                    disabled={backlogSource !== "specs"}
                    label={copy.specAuthoring}
                    name="specAuthoring"
                />
                <div className="flex flex-col gap-1">
                    <HookFormSwitch<RepoSetupFormValues>
                        label={copy.adapt}
                        name="adapt"
                    />
                    <FieldHelp>{copy.adaptHelp}</FieldHelp>
                </div>
                <div className="flex flex-col gap-1">
                    <HookFormInput<RepoSetupFormValues>
                        autoCapitalize="none"
                        autoComplete="off"
                        className="font-mono"
                        label={copy.install}
                        name="install"
                        placeholder={copy.installPlaceholder}
                        spellCheck={false}
                    />
                    <FieldHelp>
                        {installDetected
                            ? copy.installDetected
                            : copy.installMissing}
                    </FieldHelp>
                </div>
            </Card>

            <Card className="gap-4 p-4">
                <h2 className="font-semibold text-sm">{copy.stagesCard}</h2>
                <ul className="flex flex-col divide-y">
                    {stages.map((stage, index) => {
                        const label = stageLabels.get(stage.key) ?? stage.key;
                        return (
                            <li
                                className="grid grid-cols-1 gap-3 py-3 first:pt-0 sm:grid-cols-[minmax(0,1fr)_7rem_7rem] sm:items-start"
                                key={stage.key}
                            >
                                <HookFormSwitch<RepoSetupFormValues>
                                    aria-label={fillMessage(copy.stageEnabled, {
                                        column: label,
                                    })}
                                    label={label}
                                    name={`stages.${index}.enabled`}
                                />
                                <HookFormSelect<RepoSetupFormValues>
                                    disabled={!stage.enabled}
                                    label={copy.model}
                                    name={`stages.${index}.model`}
                                    options={modelOptions}
                                    searchable={false}
                                />
                                <HookFormSelect<RepoSetupFormValues>
                                    disabled={!stage.enabled}
                                    label={copy.effort}
                                    name={`stages.${index}.effort`}
                                    options={effortOptions}
                                    searchable={false}
                                />
                            </li>
                        );
                    })}
                </ul>
                {stagesError?.message ? (
                    <p className="text-destructive text-sm" role="alert">
                        {stagesError.message}
                    </p>
                ) : null}
                <FormContainer>
                    <HookFormSelect<RepoSetupFormValues>
                        label={copy.planApproval}
                        name="planApproval"
                        options={[
                            { value: "none", label: copy.approvalNone },
                            {
                                value: "optional",
                                label: copy.approvalOptional,
                            },
                            {
                                value: "required",
                                label: copy.approvalRequired,
                            },
                        ]}
                        searchable={false}
                    />
                    <HookFormSelect<RepoSetupFormValues>
                        label={copy.reworkLoops}
                        name="maxReworkLoops"
                        options={reworkOptions}
                        searchable={false}
                    />
                </FormContainer>
            </Card>
        </div>
    );
}
