import type { globalTranslations } from "@repo/internationalization/translations/global";
import { clockTimeSchema, timeZoneSchema } from "@repo/kanban-contract";
import {
    NOTIFICATION_TYPES,
    type NotificationPreferences,
    type NotificationPreferencesPatch,
    type NotificationQuietHours,
    type NotificationType,
} from "@repo/sdk/src/types";
import { z } from "zod";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

const DISPLAY_NAME_MAX = 120;
const PHONE_MAX = 32;
const AVATAR_REFERENCE_MAX = 2048;
const PHONE_RE = /^[\d\s()+-]+$/;
const STORAGE_OBJECT_PATH_RE =
    /^uploads\/[A-Za-z0-9_-]{1,128}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

/**
 * The field holds a reference, not a picture: either an object already uploaded to the
 * bucket or an absolute http(s) URL. Pinning the scheme is what keeps `javascript:` out,
 * since it parses as a URL and the value reaches the `src` of a rendered image.
 */
function isAvatarReference(value: string): boolean {
    const trimmed = value.trim();
    if (trimmed === "" || STORAGE_OBJECT_PATH_RE.test(trimmed)) {
        return true;
    }
    try {
        const url = new URL(trimmed);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

export type AccountProfileFormValues = {
    displayName: string;
    phone: string;
    avatar: string;
};

export const accountThemeValues = ["light", "dark", "system"] as const;

export type AccountPreferencesFormValues = {
    theme: (typeof accountThemeValues)[number];
};

export function buildAccountProfileSchema(dictionary: Dictionary) {
    const validation =
        dictionary.apps.app.pages.common.account.profile.validation;

    return z.object({
        displayName: z
            .string()
            .trim()
            .min(1, validation.displayNameRequired)
            .max(DISPLAY_NAME_MAX, validation.displayNameMax),
        phone: z
            .string()
            .max(PHONE_MAX, validation.phoneInvalid)
            .refine(
                (value) => value.trim() === "" || PHONE_RE.test(value.trim()),
                validation.phoneInvalid
            ),
        avatar: z
            .string()
            .max(AVATAR_REFERENCE_MAX, validation.avatarReference)
            .refine(isAvatarReference, {
                message: validation.avatarReference,
            }),
    });
}

export function buildAccountPreferencesSchema() {
    return z.object({
        theme: z.enum(accountThemeValues),
    });
}

export type AccountNotificationsFormValues = Omit<
    NotificationPreferences,
    "quietHours"
> & {
    quietHours: NotificationQuietHours & { timeZone: string };
};

export function buildAccountNotificationsSchema(dictionary: Dictionary) {
    const validation =
        dictionary.apps.app.pages.common.account.notifications.quietHours
            .validation;
    const switches = Object.fromEntries(
        NOTIFICATION_TYPES.map((type) => [type, z.boolean()])
    ) as Record<NotificationType, z.ZodBoolean>;

    return z.object({
        ...switches,
        browser: z.boolean(),
        push: z.object(switches),
        quietHours: z
            .object({
                enabled: z.boolean(),
                start: z.string(),
                end: z.string(),
                timeZone: z.string(),
            })
            .superRefine(({ enabled, start, end, timeZone }, context) => {
                if (!enabled) {
                    return;
                }
                const reject = (field: string, message: string) =>
                    context.addIssue({
                        code: "custom",
                        path: [field],
                        message,
                    });
                if (!clockTimeSchema.safeParse(start).success) {
                    reject("start", validation.time);
                }
                if (!clockTimeSchema.safeParse(end).success) {
                    reject("end", validation.time);
                } else if (start === end) {
                    reject("end", validation.sameTime);
                }
                if (!timeZoneSchema.safeParse(timeZone).success) {
                    reject("timeZone", validation.timeZone);
                }
            }),
    });
}

/** A zone nobody saved yet starts as the browser's; a saved one is never replaced by it. */
export function notificationsFormValues(
    saved: NotificationPreferences,
    browserTimeZone: string
): AccountNotificationsFormValues {
    return {
        ...saved,
        quietHours: {
            ...saved.quietHours,
            timeZone: saved.quietHours.timeZone ?? browserTimeZone,
        },
    };
}

/**
 * The bell switches always go; a push switch or the quiet hours only when changed, so a save
 * never freezes today's defaults into the account. Turning quiet hours off keeps the saved
 * times, whatever is left in the hidden fields.
 */
export function toNotificationsRequest(
    { push, quietHours, ...switches }: AccountNotificationsFormValues,
    saved: NotificationPreferences
): NotificationPreferencesPatch {
    const changed = NOTIFICATION_TYPES.filter(
        (type) => push[type] !== saved.push[type]
    );
    const quiet = quietHours.enabled
        ? quietHours
        : {
              ...saved.quietHours,
              enabled: false,
              timeZone: saved.quietHours.timeZone ?? quietHours.timeZone,
          };
    const quietChanged = quiet.enabled
        ? !saved.quietHours.enabled ||
          (["start", "end", "timeZone"] as const).some(
              (key) => quiet[key] !== saved.quietHours[key]
          )
        : saved.quietHours.enabled;
    return {
        ...switches,
        ...(changed.length > 0 && {
            push: Object.fromEntries(changed.map((type) => [type, push[type]])),
        }),
        ...(quietChanged && { quietHours: quiet }),
    };
}
