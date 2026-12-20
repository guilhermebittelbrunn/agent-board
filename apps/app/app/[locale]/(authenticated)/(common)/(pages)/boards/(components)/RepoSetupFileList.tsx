"use client";

import { HookFormRadioGroup } from "@repo/design-system/components/form/hookform/hookformRadioGroup";
import { Badge } from "@repo/design-system/components/ui/badge";
import type { SetupFileStatus, SetupPlanItem } from "@repo/kanban-contract";
import { useFormContext, useWatch } from "react-hook-form";
import type { RepoSetupFormValues } from "../(validations)/repoSetupFormSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type RepoSetupFileListProps = {
    plan: SetupPlanItem[];
    boardsDictionary: BoardsDictionary;
};

const STATUS_VARIANT = {
    new: "success",
    section: "info",
    adapted: "warning",
    existing: "neutral",
    replaced: "warning",
    divergent: "warning",
} as const satisfies Record<SetupFileStatus, string>;

export function RepoSetupFileList({
    plan,
    boardsDictionary,
}: RepoSetupFileListProps) {
    const previewCopy = boardsDictionary.wizard.prepare.preview;
    const filesCopy = boardsDictionary.wizard.prepare.files;
    const { control } = useFormContext<RepoSetupFormValues>();
    const fileChoices = useWatch({ control, name: "fileChoices" });
    const files = plan.filter((item) => item.kind === "file");

    return (
        <div className="flex flex-col">
            <ul className="flex flex-col divide-y">
                {files.map((item) => {
                    const choiceIndex = fileChoices.findIndex(
                        (entry) => entry.path === item.path
                    );
                    return (
                        <li
                            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2"
                            key={item.path}
                        >
                            <span
                                className="min-w-0 flex-1 break-all font-mono text-[13px]"
                                translate="no"
                            >
                                {item.path}
                            </span>
                            <Badge variant={STATUS_VARIANT[item.status]}>
                                {filesCopy[item.status]}
                            </Badge>
                            {item.choosable && choiceIndex >= 0 ? (
                                <HookFormRadioGroup<RepoSetupFormValues>
                                    aria-label={fillMessage(
                                        previewCopy.choiceLabel,
                                        { path: item.path }
                                    )}
                                    name={`fileChoices.${choiceIndex}.choice`}
                                    options={[
                                        {
                                            value: "keep",
                                            label: filesCopy.keepMine,
                                        },
                                        {
                                            value: "preset",
                                            label: filesCopy.usePreset,
                                        },
                                    ]}
                                    orientation="horizontal"
                                />
                            ) : null}
                        </li>
                    );
                })}
            </ul>
            <p className="px-4 py-3 text-muted-foreground text-xs">
                {previewCopy.filesNote}
            </p>
        </div>
    );
}
