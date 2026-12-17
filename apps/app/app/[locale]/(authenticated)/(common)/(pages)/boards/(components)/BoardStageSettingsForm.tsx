"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { HookFormSelect } from "@repo/design-system/components/form/hookform/hookformSelect";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import { COLUMN_COLORS } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { SlidersHorizontalIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import {
    buildStageSettingsSchema,
    MAX_WIP_LIMIT,
    MIN_WIP_LIMIT,
    type StageSettingsFormValues,
    stageSettingsFormValues,
    toStageSettingsRequest,
} from "../(validations)/stageSettingsSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { columnColorClass } from "./columnColor";
import { SettingsHelp } from "./SettingsHelp";

type BoardStageSettingsFormProps = {
    board: BoardViewDTO;
    /** Only the owner edits; everyone else sees the values disabled. */
    canEdit: boolean;
    isSaving: boolean;
    onSave: (
        body: ReturnType<typeof toStageSettingsRequest>
    ) => Promise<unknown>;
    boardsDictionary: BoardsDictionary;
};

/** The board's own choices per stage: how many cards run at once and where it asks first. */
export function BoardStageSettingsForm({
    board,
    canEdit,
    isSaving,
    onSave,
    boardsDictionary,
}: BoardStageSettingsFormProps) {
    const { dictionary } = getDictionary();
    const settingsCopy = boardsDictionary.settings.stageSettings;
    const schema = useMemo(
        () => buildStageSettingsSchema(dictionary),
        [dictionary]
    );
    const initialValues = useMemo(
        () =>
            stageSettingsFormValues(
                board.config,
                board.stageSettings,
                board.columnColors
            ),
        [board.config, board.stageSettings, board.columnColors]
    );
    const colorOptions = useMemo(
        () =>
            COLUMN_COLORS.map((color) => ({
                value: color,
                label: boardsDictionary.board.columnColors.names[color],
                icon: (
                    <span
                        aria-hidden
                        className={`size-3.5 rounded-full border ${columnColorClass(color)}`}
                    />
                ),
            })),
        [boardsDictionary.board.columnColors.names]
    );
    const columnLabels = useMemo(() => {
        const columnsCopy = boardsDictionary.board.columns;
        return [
            { id: "drafts", label: columnsCopy.drafts },
            { id: "tasks", label: columnsCopy.tasks },
            ...board.config.stages.map((stage) => ({
                id: `stage:${stage.key}`,
                label: stage.column,
            })),
            { id: "done", label: columnsCopy.done },
        ];
    }, [board.config.stages, boardsDictionary.board.columns]);
    const form = useForm<StageSettingsFormValues>({
        resolver: zodResolver(schema),
        defaultValues: initialValues,
    });

    useEffect(() => {
        form.reset(initialValues);
    }, [form, initialValues]);

    const onSubmit = async (values: StageSettingsFormValues) => {
        try {
            await onSave(
                toStageSettingsRequest(values, board.config, board.columnColors)
            );
        } catch {
            // The mutation already showed the error; the values stay for a retry.
        }
    };

    return (
        <SettingsSection
            description={
                canEdit ? settingsCopy.description : settingsCopy.readOnly
            }
            icon={<SlidersHorizontalIcon aria-hidden />}
            title={settingsCopy.title}
        >
            <SettingsHelp
                summary={boardsDictionary.settings.help.stageSettings.short}
            >
                {boardsDictionary.settings.help.stageSettings.full}
            </SettingsHelp>
            <Form {...form}>
                <form
                    className="flex flex-col gap-4"
                    noValidate
                    onSubmit={form.handleSubmit(onSubmit)}
                >
                    <fieldset className="flex flex-col gap-3">
                        <legend className="font-medium text-sm">
                            {settingsCopy.colors.title}
                        </legend>
                        <p className="text-muted-foreground text-sm">
                            {settingsCopy.colors.description}
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                            {columnLabels.map(({ id, label }) => (
                                <HookFormSelect<StageSettingsFormValues>
                                    disabled={!canEdit}
                                    key={id}
                                    label={label}
                                    name={`colors.${id}`}
                                    options={colorOptions}
                                    searchable={false}
                                />
                            ))}
                        </div>
                    </fieldset>
                    <ul className="flex flex-col divide-y">
                        {board.config.stages.map((stage, index) => (
                            <li
                                className="grid grid-cols-1 gap-3 py-3 sm:grid-cols-[minmax(8rem,1fr)_10rem_minmax(12rem,1.5fr)] sm:items-start"
                                key={stage.key}
                            >
                                <span className="pt-1 font-medium text-sm">
                                    {stage.column}
                                </span>
                                <HookFormInput<StageSettingsFormValues>
                                    aria-label={fillMessage(
                                        settingsCopy.wipLimitLabel,
                                        { column: stage.column }
                                    )}
                                    disabled={!canEdit}
                                    inputMode="numeric"
                                    label={settingsCopy.wipLimit}
                                    max={MAX_WIP_LIMIT}
                                    min={MIN_WIP_LIMIT}
                                    name={`stages.${index}.wipLimit`}
                                    placeholder={settingsCopy.wipLimitHint}
                                    type="number"
                                />
                                {stage.approval === "optional" ? (
                                    <HookFormSwitch<StageSettingsFormValues>
                                        aria-label={fillMessage(
                                            settingsCopy.approvalGateLabel,
                                            { column: stage.column }
                                        )}
                                        disabled={!canEdit}
                                        label={settingsCopy.approvalGate}
                                        name={`stages.${index}.approvalGate`}
                                    />
                                ) : (
                                    <span className="pt-1 text-muted-foreground text-sm">
                                        {settingsCopy.approval}:{" "}
                                        {stage.approval === "required"
                                            ? settingsCopy.approvalAlways
                                            : settingsCopy.approvalNever}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                    {canEdit ? (
                        <Footer
                            confirmLabel={settingsCopy.save}
                            isLoading={isSaving}
                            showBack={false}
                            sticky={false}
                        />
                    ) : null}
                </form>
            </Form>
        </SettingsSection>
    );
}
