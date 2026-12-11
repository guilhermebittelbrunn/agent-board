/** biome-ignore-all lint/style/noMagicNumbers: days and counts of the schedule are the fixtures of these cases. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CycleScheduleDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    buildCycleScheduleSchema,
    cycleScheduleFormValues,
    toCycleScheduleRequest,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/cycleScheduleSchema";

const dictionary = globalTranslations["pt-br"];
const schema = buildCycleScheduleSchema(dictionary);

const valid = {
    enabled: true,
    time: "22:00",
    specCount: "3",
    days: ["1", "2"],
    until: "pull_request",
    concurrency: "1",
    onFailure: "skip",
};

describe("cycleScheduleFormValues", () => {
    it("starts off, at 22:00, on weekdays, with 3 specs, with no schedule saved", () => {
        expect(cycleScheduleFormValues(null)).toEqual({
            enabled: false,
            time: "22:00",
            specCount: "3",
            days: ["1", "2", "3", "4", "5"],
            until: "pull_request",
            concurrency: "1",
            onFailure: "skip",
        });
    });

    it("reads a saved schedule", () => {
        const saved = {
            enabled: true,
            time: "21:30",
            days: [6, 7],
            specCount: 5,
            timeZone: "UTC",
            options: { until: "testing", concurrency: 2, onFailure: "stop" },
        } as CycleScheduleDTO;

        expect(cycleScheduleFormValues(saved)).toEqual({
            enabled: true,
            time: "21:30",
            specCount: "5",
            days: ["6", "7"],
            until: "testing",
            concurrency: "2",
            onFailure: "stop",
        });
    });
});

describe("buildCycleScheduleSchema", () => {
    it("accepts a complete form", () => {
        expect(schema.safeParse(valid).success).toBe(true);
    });

    it.each([
        ["time", { time: "24:00" }, "Use um horário de 00:00 a 23:59."],
        ["days", { days: [] }, "Marque ao menos um dia."],
        ["specCount", { specCount: "0" }, "Use um número inteiro de 1 a 10."],
        ["specCount", { specCount: "11" }, "Use um número inteiro de 1 a 10."],
        ["specCount", { specCount: "2.5" }, "Use um número inteiro de 1 a 10."],
    ])("refuses %s with the dictionary copy", (field, patch, message) => {
        const result = schema.safeParse({ ...valid, ...patch });

        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path[0]).toBe(field);
        expect(result.error?.issues[0]?.message).toBe(message);
    });
});

describe("toCycleScheduleRequest", () => {
    it("sends numbers, days in week order and the zone", () => {
        expect(
            toCycleScheduleRequest(
                {
                    ...valid,
                    days: ["5", "1"],
                    concurrency: "2",
                } as Parameters<typeof toCycleScheduleRequest>[0],
                "America/Sao_Paulo"
            )
        ).toEqual({
            enabled: true,
            time: "22:00",
            days: [1, 5],
            specCount: 3,
            timeZone: "America/Sao_Paulo",
            options: {
                until: "pull_request",
                concurrency: 2,
                onFailure: "skip",
            },
        });
    });
});
