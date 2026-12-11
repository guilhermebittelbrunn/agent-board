"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { HookFormRadioGroup } from "@repo/design-system/components/form/hookform/hookformRadioGroup";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@repo/design-system/components/ui/form";
import type { RadioOption } from "@repo/design-system/components/ui/radio-group-input";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import { getDictionary } from "@repo/internationalization/client";
import { CYCLE_SCHEDULE_DAYS, MAX_CYCLE_SPECS } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    UpdateBoardCycleScheduleRequest,
} from "@repo/sdk/src/types";
import { CalendarClockIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";
import { Footer } from "@/shared/components/ui/Footer";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useDisplayTimeZone } from "@/shared/providers/DisplayTimeZoneProvider";
import {
    buildCycleScheduleSchema,
    type CycleScheduleFormValues,
    cycleScheduleFormValues,
    toCycleScheduleRequest,
} from "../(validations)/cycleScheduleSchema";
import { CYCLE_CONCURRENCY_VALUES } from "../(validations)/newCycleSchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { lastRunText } from "./cycleScheduleStatus";
import { SettingsHelp } from "./SettingsHelp";

type BoardCycleScheduleFormProps = {
    board: BoardViewDTO;
    /** Maintainer or owner edits; everyone else sees the values disabled. */
    canEdit: boolean;
    /** The reader's profile id, to warn that saving takes over the schedule. */
    currentUserId: string | undefined;
    isSaving: boolean;
    onSave: (body: UpdateBoardCycleScheduleRequest) => Promise<unknown>;
    boardsDictionary: BoardsDictionary;
};

const optionsOf = <Key extends string>(
    values: readonly Key[],
    labels: Record<Key, string>
): RadioOption[] => values.map((value) => ({ value, label: labels[value] }));

function ScheduleStatus({
    board,
    boardsDictionary,
}: Pick<BoardCycleScheduleFormProps, "board" | "boardsDictionary">) {
    const { dictionary, locale } = getDictionary();
    const formatDateTime = useFormatDisplayDateTime();
    const routes = COMMON_ROUTES(dictionary, locale);
    const cycleCopy = boardsDictionary.settings.cycle;
    const { cycleSchedule: schedule } = board;
    if (schedule === null || schedule.ownerLogin === null) {
        return null;
    }
    const { lastRun } = schedule;

    return (
        <div className="flex flex-col gap-1.5 border-t pt-4 text-sm">
            {schedule.enabled ? (
                <p>
                    {fillMessage(cycleCopy.owner, {
                        login: schedule.ownerLogin,
                    })}
                </p>
            ) : null}
            {schedule.enabled && schedule.nextRunAt !== null ? (
                <p className="tabular-nums">
                    {fillMessage(cycleCopy.next, {
                        date: formatDateTime(schedule.nextRunAt),
                    })}{" "}
                    <span className="text-muted-foreground">
                        {cycleCopy.late}
                    </span>
                </p>
            ) : null}
            {schedule.disabledReason === "owner_lost" ? (
                <p className="text-warning">
                    {fillMessage(cycleCopy.ownerLost, {
                        login: schedule.ownerLogin,
                    })}
                </p>
            ) : null}
            {lastRun === null ? null : (
                <p className="text-muted-foreground tabular-nums">
                    {lastRunText(
                        lastRun,
                        boardsDictionary,
                        dictionary.packages.utils.apiErrors as Record<
                            string,
                            string
                        >,
                        formatDateTime
                    )}{" "}
                    {lastRun.cycleId === null ? null : (
                        <Link
                            className="text-foreground underline underline-offset-2"
                            href={
                                routes.boards.cycle(board.id, lastRun.cycleId)
                                    .url
                            }
                        >
                            {cycleCopy.viewCycle}
                        </Link>
                    )}
                </p>
            )}
        </div>
    );
}

/** The schedule that starts a cycle by itself, on the credential of whoever saved it on. */
export function BoardCycleScheduleForm({
    board,
    canEdit,
    currentUserId,
    isSaving,
    onSave,
    boardsDictionary,
}: BoardCycleScheduleFormProps) {
    const { dictionary } = getDictionary();
    const displayTimeZone = useDisplayTimeZone();
    const cycleCopy = boardsDictionary.settings.cycle;
    const newCopy = boardsDictionary.cycles.new;
    const { cycleSchedule: schedule } = board;
    const schema = useMemo(
        () => buildCycleScheduleSchema(dictionary),
        [dictionary]
    );
    const initialValues = useMemo(
        () => cycleScheduleFormValues(schedule),
        [schedule]
    );
    const form = useForm<CycleScheduleFormValues>({
        resolver: zodResolver(schema),
        defaultValues: initialValues,
    });
    const { isDirty } = form.formState;
    const enabled = useWatch({ control: form.control, name: "enabled" });

    useEffect(() => {
        form.reset(initialValues);
    }, [form, initialValues]);

    const timeZone = canEdit
        ? (displayTimeZone ?? schedule?.timeZone)
        : (schedule?.timeZone ?? displayTimeZone);
    const takesOver =
        schedule?.enabled === true &&
        schedule.ownerUserId !== null &&
        schedule.ownerUserId !== currentUserId;

    const onSubmit = async (values: CycleScheduleFormValues) => {
        const zone =
            displayTimeZone ??
            schedule?.timeZone ??
            Intl.DateTimeFormat().resolvedOptions().timeZone;
        try {
            await onSave(toCycleScheduleRequest(values, zone));
        } catch {
            // The mutation already showed the error; the values stay for a retry.
        }
    };

    return (
        <SettingsSection
            description={
                canEdit
                    ? cycleCopy.description
                    : `${cycleCopy.description} ${cycleCopy.readOnly}`
            }
            icon={<CalendarClockIcon aria-hidden />}
            title={cycleCopy.title}
        >
            <SettingsHelp summary={boardsDictionary.settings.help.cycle.short}>
                {boardsDictionary.settings.help.cycle.full}
            </SettingsHelp>
            <Form {...form}>
                <form
                    className="flex flex-col gap-5"
                    noValidate
                    onSubmit={form.handleSubmit(onSubmit)}
                >
                    <HookFormSwitch<CycleScheduleFormValues>
                        disabled={!canEdit}
                        label={cycleCopy.enabled}
                        name="enabled"
                    />
                    <div className="grid gap-4 sm:max-w-sm sm:grid-cols-2">
                        <HookFormInput<CycleScheduleFormValues>
                            disabled={!canEdit}
                            label={cycleCopy.time}
                            name="time"
                            type="time"
                        />
                        <div className="flex flex-col gap-1.5">
                            <HookFormInput<CycleScheduleFormValues>
                                disabled={!canEdit}
                                inputMode="numeric"
                                label={cycleCopy.specCount}
                                max={MAX_CYCLE_SPECS}
                                min={1}
                                name="specCount"
                                type="number"
                            />
                            <p className="text-muted-foreground text-xs">
                                {fillMessage(cycleCopy.specCountHint, {
                                    max: MAX_CYCLE_SPECS,
                                })}
                            </p>
                        </div>
                    </div>
                    <FormField
                        control={form.control}
                        name="days"
                        render={({ field, fieldState }) => (
                            <FormItem>
                                <FormLabel>{cycleCopy.days.label}</FormLabel>
                                <FormControl>
                                    <ToggleGroup
                                        aria-label={cycleCopy.days.label}
                                        className="flex-wrap"
                                        disabled={!canEdit}
                                        onValueChange={field.onChange}
                                        size="sm"
                                        spacing={1}
                                        type="multiple"
                                        value={field.value}
                                        variant="outline"
                                    >
                                        {CYCLE_SCHEDULE_DAYS.map((day) => (
                                            <ToggleGroupItem
                                                aria-label={
                                                    cycleCopy.daysAria[day]
                                                }
                                                className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground"
                                                key={day}
                                                value={String(day)}
                                            >
                                                {cycleCopy.days[day]}
                                            </ToggleGroupItem>
                                        ))}
                                    </ToggleGroup>
                                </FormControl>
                                <FormMessage
                                    message={fieldState.error?.message}
                                />
                            </FormItem>
                        )}
                    />
                    <div className="flex flex-col gap-1 text-muted-foreground text-xs">
                        <p className="text-pretty">{cycleCopy.picks}</p>
                        {timeZone ? (
                            <p>
                                {fillMessage(cycleCopy.timeZone, { timeZone })}
                            </p>
                        ) : null}
                    </div>
                    <div className="flex flex-col gap-4 border-t pt-4">
                        <h3 className="font-medium text-sm">
                            {cycleCopy.optionsTitle}
                        </h3>
                        <HookFormRadioGroup<CycleScheduleFormValues>
                            disabled={!canEdit}
                            label={newCopy.until.label}
                            name="until"
                            options={optionsOf(
                                ["pull_request", "testing"] as const,
                                newCopy.until
                            )}
                        />
                        <HookFormRadioGroup<CycleScheduleFormValues>
                            disabled={!canEdit}
                            label={newCopy.concurrency.label}
                            name="concurrency"
                            options={CYCLE_CONCURRENCY_VALUES.map((value) => ({
                                value,
                                label:
                                    value === "2"
                                        ? newCopy.concurrency.two
                                        : newCopy.concurrency.one,
                            }))}
                        />
                        <HookFormRadioGroup<CycleScheduleFormValues>
                            disabled={!canEdit}
                            label={newCopy.onFailure.label}
                            name="onFailure"
                            options={optionsOf(
                                ["skip", "stop"] as const,
                                newCopy.onFailure
                            )}
                        />
                    </div>
                    {canEdit && enabled && board.executor === null ? (
                        <p className="text-pretty text-sm text-warning">
                            {cycleCopy.noExecutor}
                        </p>
                    ) : null}
                    {canEdit && takesOver ? (
                        <p className="text-pretty text-muted-foreground text-sm">
                            {cycleCopy.ownerChange}
                        </p>
                    ) : null}
                    {canEdit ? (
                        <Footer
                            className="mt-0"
                            confirmLabel={cycleCopy.save}
                            disabled={!isDirty}
                            isLoading={isSaving}
                            showBack={false}
                            sticky={false}
                        />
                    ) : null}
                </form>
            </Form>
            <ScheduleStatus board={board} boardsDictionary={boardsDictionary} />
        </SettingsSection>
    );
}
