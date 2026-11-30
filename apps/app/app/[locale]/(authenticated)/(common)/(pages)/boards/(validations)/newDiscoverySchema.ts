import type { globalTranslations } from "@repo/internationalization/translations/global";
import {
    DISCOVERY_CONTEXT_MAX,
    DISCOVERY_COUNTS,
    DISCOVERY_FOCUSES,
    DISCOVERY_SOURCES,
    type DiscoveryCount,
    type DiscoveryFocus,
    type DiscoverySource,
} from "@repo/kanban-contract";
import type { CreateDiscoveryRequest } from "@repo/sdk/src/types";
import { z } from "zod";
import { fillMessage } from "../(components)/boardConfigIssueMessage";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type NewDiscoveryFormValues = {
    sources: DiscoverySource[];
    focus: DiscoveryFocus;
    context: string;
    count: number;
};

const DEFAULT_COUNT = 5;

export const newDiscoveryDefaults = (
    webSearch: boolean
): NewDiscoveryFormValues => ({
    sources: webSearch ? [...DISCOVERY_SOURCES] : ["code", "backlog"],
    focus: "balanced",
    context: "",
    count: DEFAULT_COUNT,
});

export function buildNewDiscoverySchema(dictionary: Dictionary) {
    const newCopy = dictionary.apps.app.pages.common.boards.discoveries.new;

    return z.object({
        sources: z
            .array(z.enum(DISCOVERY_SOURCES))
            .min(1, { message: newCopy.sources.required }),
        focus: z.enum(DISCOVERY_FOCUSES),
        context: z
            .string()
            .trim()
            .max(DISCOVERY_CONTEXT_MAX, {
                message: fillMessage(newCopy.context.tooLong, {
                    max: DISCOVERY_CONTEXT_MAX,
                }),
            }),
        count: z
            .number()
            .refine((value) =>
                (DISCOVERY_COUNTS as readonly number[]).includes(value)
            ),
    });
}

/** The values passed the schema, so `count` is one of the counts the API accepts. */
export const toCreateDiscoveryRequest = (
    values: NewDiscoveryFormValues
): CreateDiscoveryRequest => ({
    sources: values.sources,
    focus: values.focus,
    context: values.context,
    count: values.count as DiscoveryCount,
});
