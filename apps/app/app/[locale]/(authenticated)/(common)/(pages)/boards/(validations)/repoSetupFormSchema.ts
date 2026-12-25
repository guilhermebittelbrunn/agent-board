import type { globalTranslations } from "@repo/internationalization/translations/global";
import {
    effortSchema,
    modelAliasSchema,
    type RepoSetupOptions,
    SETUP_STAGE_KEYS,
    SLUG_PLACEHOLDER,
    stageApprovalSchema,
} from "@repo/kanban-contract";
import { z } from "zod";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type FileChoice = "keep" | "preset";

export type RepoSetupFormValues = Omit<
    RepoSetupOptions,
    "install" | "maxReworkLoops"
> & {
    install: string;
    /** A select holds strings; `toSetupOptions` turns it back into a number. */
    maxReworkLoops: string;
    /** An array, because file paths hold dots and cannot be field names. */
    fileChoices: { path: string; choice: FileChoice }[];
};

export function buildRepoSetupFormSchema(dictionary: Dictionary) {
    const issues =
        dictionary.apps.app.pages.common.boards.wizard.prepare.issues;

    return z.object({
        name: z.string().trim().min(1, issues.nameRequired),
        baseBranch: z.string().trim().min(1, issues.baseBranchRequired),
        branchPattern: z
            .string()
            .includes(SLUG_PLACEHOLDER, { message: issues.slugRequired }),
        backlogSource: z.enum(["specs", "manual"]),
        specAuthoring: z.boolean(),
        adapt: z.boolean(),
        install: z.string(),
        stages: z
            .array(
                z.object({
                    key: z.enum(SETUP_STAGE_KEYS),
                    enabled: z.boolean(),
                    model: modelAliasSchema,
                    effort: effortSchema,
                })
            )
            .refine((stages) => stages.some((stage) => stage.enabled), {
                message: issues.stageRequired,
            }),
        planApproval: stageApprovalSchema,
        maxReworkLoops: z.string(),
        fileChoices: z.array(
            z.object({
                path: z.string(),
                choice: z.enum(["keep", "preset"]),
            })
        ),
    });
}

export function toSetupOptions(values: RepoSetupFormValues): RepoSetupOptions {
    const { fileChoices: _choices, ...rest } = values;
    return {
        ...rest,
        specAuthoring: rest.backlogSource === "specs" && rest.specAuthoring,
        install: rest.install.trim() === "" ? null : rest.install.trim(),
        maxReworkLoops: Number(rest.maxReworkLoops),
    };
}

export function toFileChoices(
    values: RepoSetupFormValues
): Record<string, FileChoice> {
    return Object.fromEntries(
        values.fileChoices.map(({ path, choice }) => [path, choice])
    );
}
