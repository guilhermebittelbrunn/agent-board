"use client";

import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Form } from "@repo/design-system/components/ui/form";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { TelescopeIcon } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { SettingsHelp } from "./SettingsHelp";

type DiscoverySettingsFormValues = { webSearch: boolean };

type BoardDiscoverySettingsFormProps = {
    board: BoardViewDTO;
    /** Only the owner edits; everyone else sees the switch disabled. */
    canEdit: boolean;
    isSaving: boolean;
    onSave: (body: DiscoverySettingsFormValues) => Promise<unknown>;
    boardsDictionary: BoardsDictionary;
};

/** Whether a discovery may search the web, next to where the board writes its specs. */
export function BoardDiscoverySettingsForm({
    board,
    canEdit,
    isSaving,
    onSave,
    boardsDictionary,
}: BoardDiscoverySettingsFormProps) {
    const specsCopy = boardsDictionary.settings.specs;
    const form = useForm<DiscoverySettingsFormValues>({
        defaultValues: { webSearch: board.discoverySettings.webSearch },
    });

    useEffect(() => {
        form.reset({ webSearch: board.discoverySettings.webSearch });
    }, [form, board.discoverySettings.webSearch]);

    const onSubmit = async (values: DiscoverySettingsFormValues) => {
        try {
            await onSave(values);
        } catch {
            // The mutation already showed the error; the switch stays for a retry.
        }
    };

    return (
        <SettingsSection
            description={
                canEdit
                    ? fillMessage(specsCopy.path, {
                          path: board.config.specAuthoring.path,
                      })
                    : `${fillMessage(specsCopy.path, { path: board.config.specAuthoring.path })} ${specsCopy.readOnly}`
            }
            icon={<TelescopeIcon aria-hidden />}
            title={specsCopy.title}
        >
            <SettingsHelp summary={boardsDictionary.settings.help.specs.short}>
                {boardsDictionary.settings.help.specs.full}
            </SettingsHelp>
            <Form {...form}>
                <form
                    className="flex flex-col gap-4"
                    noValidate
                    onSubmit={form.handleSubmit(onSubmit)}
                >
                    <HookFormSwitch<DiscoverySettingsFormValues>
                        description={specsCopy.webSearchHint}
                        disabled={!canEdit}
                        label={specsCopy.webSearch}
                        name="webSearch"
                    />
                    <p className="text-muted-foreground text-xs">
                        {specsCopy.webSearchHint}
                    </p>
                    {canEdit ? (
                        <Footer
                            confirmLabel={specsCopy.save}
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
