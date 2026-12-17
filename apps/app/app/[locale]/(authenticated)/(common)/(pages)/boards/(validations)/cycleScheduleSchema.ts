import type { globalTranslations } from "@repo/internationalization/translations/global";
import {
    CYCLE_ON_FAILURE,
    CYCLE_SCHEDULE_DAYS,
    CYCLE_UNTIL,
    DEFAULT_CYCLE_SCHEDULE_DAYS,
    DEFAULT_CYCLE_SCHEDULE_OPTIONS,
    DEFAULT_CYCLE_SCHEDULE_SPEC_COUNT,
    DEFAULT_CYCLE_SCHEDULE_TIME,
    MAX_CYCLE_SPECS,
} from "@repo/kanban-contract";
import type {
    CycleScheduleDTO,
    UpdateBoardCycleScheduleRequest,
} from "@repo/sdk/src/types";
import { z } from "zod";
import { fillMessage } from "../(components)/boardConfigIssueMessage";
import { CYCLE_CONCURRENCY_VALUES } from "./newCycleSchema";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const WHOLE_NUMBER = /^\d+$/;

export type CycleScheduleFormValues = {
    enabled: boolean;
    time: string;
    specCount: string;
    days: string[];
    until: (typeof CYCLE_UNTIL)[number];
    concurrency: (typeof CYCLE_CONCURRENCY_VALUES)[number];
    onFailure: (typeof CYCLE_ON_FAILURE)[number];
};

/** Mirrors the API schema, with the messages in the reader's words. */
export function buildCycleScheduleSchema(dictionary: Dictionary) {
    const validationCopy =
        dictionary.apps.app.pages.common.boards.settings.cycle.validation;
    return z.object({
        enabled: z.boolean(),
        time: z.string().regex(TIME, { message: validationCopy.time }),
        specCount: z
            .string()
            .trim()
            .refine(
                (value) =>
                    WHOLE_NUMBER.test(value) &&
                    Number(value) >= 1 &&
                    Number(value) <= MAX_CYCLE_SPECS,
                {
                    message: fillMessage(validationCopy.specCount, {
                        max: MAX_CYCLE_SPECS,
                    }),
                }
            ),
        days: z.array(z.string()).min(1, { message: validationCopy.days }),
        until: z.enum(CYCLE_UNTIL),
        concurrency: z.enum(CYCLE_CONCURRENCY_VALUES),
        onFailure: z.enum(CYCLE_ON_FAILURE),
    });
}

export function cycleScheduleFormValues(
    schedule: CycleScheduleDTO | null
): CycleScheduleFormValues {
    const options = schedule?.options ?? DEFAULT_CYCLE_SCHEDULE_OPTIONS;
    return {
        enabled: schedule?.enabled ?? false,
        time: schedule?.time ?? DEFAULT_CYCLE_SCHEDULE_TIME,
        specCount: String(
            schedule?.specCount ?? DEFAULT_CYCLE_SCHEDULE_SPEC_COUNT
        ),
        days: (schedule?.days ?? DEFAULT_CYCLE_SCHEDULE_DAYS).map(String),
        until: options.until,
        concurrency: options.concurrency === 2 ? "2" : "1",
        onFailure: options.onFailure,
    };
}

export function toCycleScheduleRequest(
    values: CycleScheduleFormValues,
    timeZone: string
): UpdateBoardCycleScheduleRequest {
    return {
        enabled: values.enabled,
        time: values.time,
        days: CYCLE_SCHEDULE_DAYS.filter((day) =>
            values.days.includes(String(day))
        ),
        specCount: Number(values.specCount.trim()),
        timeZone,
        options: {
            until: values.until,
            concurrency: values.concurrency === "2" ? 2 : 1,
            onFailure: values.onFailure,
        },
    };
}
