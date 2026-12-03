"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Button } from "@repo/design-system/components/ui/button";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import { type FlowSettingView, MAX_STAGE_RETRIES } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    UpdateBoardFlowSettingsRequest,
} from "@repo/sdk/src/types";
import { WorkflowIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import {
    buildFlowSettingsSchema,
    type FlowSettingsFormValues,
    flowSettingsFormValues,
    toFlowSettingsRequest,
} from "../(validations)/flowSettingsSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { SettingsHelp } from "./SettingsHelp";

type BoardFlowSettingsFormProps = {
    board: BoardViewDTO;
    /** Only the owner edits; everyone else sees the values disabled. */
    canEdit: boolean;
    isSaving: boolean;
    onSave: (body: UpdateBoardFlowSettingsRequest) => Promise<unknown>;
    boardsDictionary: BoardsDictionary;
};

type FlowKey = keyof UpdateBoardFlowSettingsRequest;

function SettingOrigin<T>({
    setting,
    label,
    format,
    canEdit,
    isSaving,
    onUseYml,
    boardsDictionary,
}: {
    setting: FlowSettingView<T>;
    label: string;
    format: (value: T) => string;
    canEdit: boolean;
    isSaving: boolean;
    onUseYml: () => void;
    boardsDictionary: BoardsDictionary;
}) {
    const flowCopy = boardsDictionary.settings.flow;
    if (setting.source === "yml") {
        return (
            <p className="text-muted-foreground text-xs" data-flow-source="yml">
                {flowCopy.sourceYml}
            </p>
        );
    }
    return (
        <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1"
            data-flow-source="board"
        >
            <p className="text-muted-foreground text-xs">
                {fillMessage(flowCopy.sourceBoard, {
                    value: format(setting.yml),
                })}
            </p>
            {canEdit ? (
                <Button
                    aria-label={fillMessage(flowCopy.useYmlAria, {
                        setting: label,
                    })}
                    disabled={isSaving}
                    onClick={onUseYml}
                    size="xs"
                    type="button"
                    variant="ghost"
                >
                    {flowCopy.useYml}
                </Button>
            ) : null}
        </div>
    );
}

function ReadOnlyLimits({
    board,
    boardsDictionary,
}: {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const flowCopy = boardsDictionary.settings.flow;
    const limitsCopy = flowCopy.limits;
    const { limits } = board.config;
    const rows = [
        {
            label: limitsCopy.maxReworkLoops,
            value: fillMessage(limitsCopy.maxReworkLoopsValue, {
                count: limits.maxReworkLoops,
            }),
        },
        {
            label: limitsCopy.maxTurnsPerStage,
            value: fillMessage(limitsCopy.maxTurnsPerStageValue, {
                count: limits.maxTurnsPerStage,
            }),
        },
        {
            label: limitsCopy.stageTimeoutMinutes,
            value: fillMessage(limitsCopy.stageTimeoutMinutesValue, {
                count: limits.stageTimeoutMinutes,
            }),
        },
        {
            label: limitsCopy.maxPrCommentRunsPerHour,
            value: fillMessage(limitsCopy.maxPrCommentRunsPerHourValue, {
                count: limits.maxPrCommentRunsPerHour,
            }),
        },
    ];

    return (
        <div className="flex flex-col gap-2 border-t pt-4">
            <div className="flex flex-col gap-0.5">
                <h3 className="font-medium text-sm">{flowCopy.limitsTitle}</h3>
                <p className="text-muted-foreground text-xs">
                    {flowCopy.limitsHint}
                </p>
            </div>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(10rem,auto)_1fr]">
                {rows.map((row) => (
                    <div className="contents" key={row.label}>
                        <dt className="text-muted-foreground">{row.label}</dt>
                        <dd className="tabular-nums max-sm:mb-1">
                            {row.value}
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

/** Retries and conflict resolution the board sets for itself, on top of `board.yml`. */
export function BoardFlowSettingsForm({
    board,
    canEdit,
    isSaving,
    onSave,
    boardsDictionary,
}: BoardFlowSettingsFormProps) {
    const { dictionary } = getDictionary();
    const flowCopy = boardsDictionary.settings.flow;
    const { flowSettings } = board;
    const schema = useMemo(
        () => buildFlowSettingsSchema(dictionary),
        [dictionary]
    );
    const initialValues = useMemo(
        () => flowSettingsFormValues(flowSettings),
        [flowSettings]
    );
    const form = useForm<FlowSettingsFormValues>({
        resolver: zodResolver(schema),
        defaultValues: initialValues,
    });
    const { isDirty } = form.formState;

    useEffect(() => {
        form.reset(initialValues);
    }, [form, initialValues]);

    const save = async (body: UpdateBoardFlowSettingsRequest) => {
        try {
            await onSave(body);
        } catch {
            // The mutation already showed the error; the values stay for a retry.
        }
    };

    const onSubmit = async (values: FlowSettingsFormValues) => {
        const body = toFlowSettingsRequest(values, {
            maxStageRetries:
                values.maxStageRetries.trim() !== initialValues.maxStageRetries,
            autoResolveConflicts:
                values.autoResolveConflicts !==
                initialValues.autoResolveConflicts,
        });
        if (Object.keys(body).length > 0) {
            await save(body);
        }
    };

    const restoreYml = (key: FlowKey) => save({ [key]: null });
    const onOff = (value: boolean) => (value ? flowCopy.on : flowCopy.off);

    return (
        <SettingsSection
            description={
                canEdit
                    ? flowCopy.description
                    : `${flowCopy.description} ${flowCopy.readOnly}`
            }
            icon={<WorkflowIcon aria-hidden />}
            title={flowCopy.title}
        >
            <SettingsHelp summary={boardsDictionary.settings.help.flow.short}>
                {boardsDictionary.settings.help.flow.full}
            </SettingsHelp>
            <Form {...form}>
                <form
                    className="flex flex-col gap-5"
                    noValidate
                    onSubmit={form.handleSubmit(onSubmit)}
                >
                    <div className="flex flex-col gap-1.5 sm:max-w-xs">
                        <HookFormInput<FlowSettingsFormValues>
                            disabled={!canEdit}
                            inputMode="numeric"
                            label={flowCopy.maxStageRetries}
                            max={MAX_STAGE_RETRIES}
                            min={0}
                            name="maxStageRetries"
                            type="number"
                        />
                        <p className="text-muted-foreground text-xs">
                            {fillMessage(flowCopy.maxStageRetriesHint, {
                                max: MAX_STAGE_RETRIES,
                            })}
                        </p>
                        <SettingOrigin
                            boardsDictionary={boardsDictionary}
                            canEdit={canEdit}
                            format={String}
                            isSaving={isSaving}
                            label={flowCopy.maxStageRetries}
                            onUseYml={() => restoreYml("maxStageRetries")}
                            setting={flowSettings.maxStageRetries}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <HookFormSwitch<FlowSettingsFormValues>
                            disabled={!canEdit}
                            label={flowCopy.autoResolveConflicts}
                            name="autoResolveConflicts"
                        />
                        <p className="text-muted-foreground text-xs">
                            {flowCopy.autoResolveConflictsHint}
                        </p>
                        <SettingOrigin
                            boardsDictionary={boardsDictionary}
                            canEdit={canEdit}
                            format={onOff}
                            isSaving={isSaving}
                            label={flowCopy.autoResolveConflicts}
                            onUseYml={() => restoreYml("autoResolveConflicts")}
                            setting={flowSettings.autoResolveConflicts}
                        />
                    </div>
                    {canEdit ? (
                        <Footer
                            className="mt-0"
                            confirmLabel={flowCopy.save}
                            disabled={!isDirty}
                            isLoading={isSaving}
                            showBack={false}
                            sticky={false}
                        />
                    ) : null}
                </form>
            </Form>
            <ReadOnlyLimits board={board} boardsDictionary={boardsDictionary} />
        </SettingsSection>
    );
}
