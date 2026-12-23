"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormInputPassword } from "@repo/design-system/components/form/hookform/hookformInputPassword";
import { HookFormSwitch } from "@repo/design-system/components/form/hookform/hookformSwitch";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import {
    type BoardChatWebhookDTO,
    CHAT_WEBHOOK_EVENTS,
    type SaveBoardChatWebhookRequest,
} from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import {
    buildChatWebhookFormSchema,
    type ChatWebhookFormValues,
    chatWebhookFormValues,
    toChatWebhookRequest,
} from "../(validations)/chatWebhookSchema";

type BoardChatWebhookFormProps = {
    webhook: BoardChatWebhookDTO;
    isSaving: boolean;
    isTesting: boolean;
    onSave: (body: SaveBoardChatWebhookRequest) => Promise<BoardChatWebhookDTO>;
};

export function BoardChatWebhookForm({
    webhook,
    isSaving,
    isTesting,
    onSave,
}: BoardChatWebhookFormProps) {
    const { dictionary } = getDictionary();
    const chatCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook;
    const eventCopy =
        dictionary.apps.app.pages.common.account.notifications.types;
    const { configured } = webhook;
    const savedEvents = webhook.events.join();
    const schema = useMemo(
        () => buildChatWebhookFormSchema(dictionary, configured),
        [dictionary, configured]
    );
    const form = useForm<ChatWebhookFormValues>({
        resolver: zodResolver(schema),
        defaultValues: chatWebhookFormValues(webhook.events),
    });
    const { errors, isDirty } = form.formState;
    const eventsError = errors.events?.root?.message ?? errors.events?.message;

    // Keyed on what the form edits: a test only changes the last error and must not
    // throw away what is being typed.
    // biome-ignore lint/correctness/useExhaustiveDependencies: the string stands for the array
    useEffect(() => {
        form.reset(chatWebhookFormValues(webhook.events));
    }, [form, configured, savedEvents]);

    const onSubmit = async (values: ChatWebhookFormValues) => {
        try {
            const saved = await onSave(toChatWebhookRequest(values));
            form.reset(chatWebhookFormValues(saved.events));
        } catch {
            // The mutation already showed the error; the values stay for a retry.
        }
    };

    return (
        <Form {...form}>
            <form
                className="flex flex-col gap-5"
                noValidate
                onSubmit={form.handleSubmit(onSubmit)}
            >
                <div className="flex flex-col gap-1.5">
                    <HookFormInputPassword<ChatWebhookFormValues>
                        autoCapitalize="none"
                        autoComplete="off"
                        label={chatCopy.url}
                        name="url"
                        placeholder={chatCopy.urlPlaceholder}
                        required={!configured}
                        spellCheck={false}
                    />
                    {configured ? (
                        <p className="text-muted-foreground text-xs">
                            {chatCopy.urlKeepHint}
                        </p>
                    ) : null}
                </div>
                <fieldset className="flex flex-col gap-3">
                    <legend className="mb-3 font-medium text-sm">
                        {chatCopy.events}
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {CHAT_WEBHOOK_EVENTS.map((event) => (
                            <HookFormSwitch<ChatWebhookFormValues>
                                key={event}
                                label={eventCopy[event].label}
                                name={`events.${event}`}
                            />
                        ))}
                    </div>
                    {eventsError ? (
                        <p className="text-destructive text-sm" role="alert">
                            {eventsError}
                        </p>
                    ) : null}
                </fieldset>
                <p className="text-pretty rounded-md bg-muted px-3 py-2 text-muted-foreground text-sm">
                    {chatCopy.privacy}
                </p>
                <Footer
                    className="mt-0"
                    confirmLabel={chatCopy.save}
                    disabled={isTesting || (configured && !isDirty)}
                    isLoading={isSaving}
                    showBack={false}
                    sticky={false}
                />
            </form>
        </Form>
    );
}
