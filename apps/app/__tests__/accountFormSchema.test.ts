import { globalTranslations } from "@repo/internationalization/translations/global";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    buildAccountNotificationsSchema,
    buildAccountPreferencesSchema,
    buildAccountProfileSchema,
    notificationsFormValues,
    toNotificationsRequest,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/account/(validations)/accountFormSchema";

const dictionary = globalTranslations["pt-br"];
const profileSchema = buildAccountProfileSchema(dictionary);
const preferencesSchema = buildAccountPreferencesSchema();

const profileBase = { displayName: "Ana Souza", phone: "", avatar: "" };

describe("buildAccountProfileSchema", () => {
    it("accepts a filled profile", () => {
        expect(profileSchema.safeParse(profileBase).success).toBe(true);
    });

    it("requires a display name", () => {
        expect(
            profileSchema.safeParse({ ...profileBase, displayName: " " })
                .success
        ).toBe(false);
    });

    it("accepts a plausible phone and refuses letters", () => {
        expect(
            profileSchema.safeParse({
                ...profileBase,
                phone: "+55 (51) 99999-0000",
            }).success
        ).toBe(true);
        expect(
            profileSchema.safeParse({ ...profileBase, phone: "ligue já" })
                .success
        ).toBe(false);
    });

    it("accepts an image reference but refuses a javascript url", () => {
        expect(
            profileSchema.safeParse({
                ...profileBase,
                avatar: "https://cdn.example.com/a.png",
            }).success
        ).toBe(true);
        expect(
            profileSchema.safeParse({
                ...profileBase,
                avatar: "uploads/profile-1/9f1c8e30-4b7a-4c21-9f2a-3c5b0d8e1a44.webp",
            }).success
        ).toBe(true);
        expect(
            profileSchema.safeParse({
                ...profileBase,
                avatar: "javascript:alert(1)",
            }).success
        ).toBe(false);
    });
});

describe("buildAccountPreferencesSchema", () => {
    it("only accepts the supported theme", () => {
        expect(preferencesSchema.safeParse({ theme: "dark" }).success).toBe(
            true
        );
        expect(preferencesSchema.safeParse({ theme: "neon" }).success).toBe(
            false
        );
    });
});

describe("notification preferences form", () => {
    const schema = buildAccountNotificationsSchema(globalTranslations["pt-br"]);
    const saved = DEFAULT_NOTIFICATION_PREFERENCES;
    const values = notificationsFormValues(saved, "America/Sao_Paulo");
    const quiet = (patch: Record<string, unknown>) => ({
        ...values,
        quietHours: { ...values.quietHours, ...patch },
    });
    const issuesOf = (input: unknown) =>
        schema.safeParse(input).error?.issues.map((issue) => issue.path[1]) ??
        [];

    it("leaves the hidden fields alone while quiet hours are off", () => {
        expect(issuesOf(quiet({ start: "", end: "" }))).toEqual([]);
    });

    it("points an empty time and an equal end at their own field", () => {
        expect(issuesOf(quiet({ enabled: true, start: "" }))).toEqual([
            "start",
        ]);
        expect(issuesOf(quiet({ enabled: true, end: "22:00" }))).toEqual([
            "end",
        ]);
    });

    it("sends neither push nor quiet hours when nothing changed", () => {
        const request = toNotificationsRequest(values, saved);

        expect(request).not.toHaveProperty("push");
        expect(request).not.toHaveProperty("quietHours");
        expect(request.stage_failed).toBe(true);
    });

    it("sends only the push switch that changed", () => {
        const request = toNotificationsRequest(
            { ...values, push: { ...values.push, pr_opened: true } },
            saved
        );

        expect(request.push).toEqual({ pr_opened: true });
    });

    it("sends the browser's zone the first time quiet hours go on", () => {
        const request = toNotificationsRequest(quiet({ enabled: true }), saved);

        expect(request.quietHours).toEqual({
            enabled: true,
            start: "22:00",
            end: "07:00",
            timeZone: "America/Sao_Paulo",
        });
    });

    it("keeps the saved times when turned off with a broken field", () => {
        const on = {
            ...saved,
            quietHours: {
                enabled: true,
                start: "23:00",
                end: "06:00",
                timeZone: "UTC",
            },
        };

        const request = toNotificationsRequest(
            {
                ...notificationsFormValues(on, "Asia/Tokyo"),
                quietHours: { ...on.quietHours, enabled: false, start: "" },
            },
            on
        );

        expect(request.quietHours).toEqual({
            ...on.quietHours,
            enabled: false,
        });
    });
});
