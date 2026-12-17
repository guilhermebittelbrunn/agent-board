"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormRadioGroup } from "@repo/design-system/components/form/hookform/hookformRadioGroup";
import { HookFormTextarea } from "@repo/design-system/components/form/hookform/hookformTextarea";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import {
    DISCOVERY_COUNTS,
    DISCOVERY_FOCUSES,
    DISCOVERY_SOURCES,
    type StageExecutorOptions,
    showsExecutorPicker,
} from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import { useBoardDiscoveryCrud } from "../(hooks)/useBoardDiscoveryCrud";
import { useFindBoardExecutorOptions } from "../(hooks)/useFindBoardExecutorOptions";
import {
    buildNewDiscoverySchema,
    type NewDiscoveryFormValues,
    newDiscoveryDefaults,
    toCreateDiscoveryRequest,
} from "../(validations)/newDiscoverySchema";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { DiscoveryToggleField } from "./DiscoveryToggleField";
import { executorChoiceOptions } from "./executorChoiceOptions";

type NewDiscoveryFormProps = {
    board: BoardViewDTO;
    /** A discovery of this board is queued or running; the board runs one at a time. */
    hasLiveDiscovery: boolean;
    /** The name of the person's online runner, when it is known. */
    runnerName: string | null;
    boardsDictionary: BoardsDictionary;
};

/** The options say what the person has; until they load, any executor of the board will do. */
const runsDiscoveries = (
    executor: BoardViewDTO["executor"],
    options: StageExecutorOptions | undefined
): boolean =>
    options === undefined
        ? executor !== null
        : options.local !== null || options.cloud;

function RunsOnLine({
    board,
    executorOptions,
    runnerName,
    boardsDictionary,
}: Pick<NewDiscoveryFormProps, "board" | "runnerName" | "boardsDictionary"> & {
    executorOptions: StageExecutorOptions | undefined;
}) {
    const newCopy = boardsDictionary.discoveries.new;
    if (!runsDiscoveries(board.executor, executorOptions)) {
        return (
            <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                {newCopy.noRunner}
            </p>
        );
    }
    if (board.executor === "fake") {
        return (
            <p className="text-muted-foreground text-xs">
                {newCopy.runsOnFake}
            </p>
        );
    }
    if (executorOptions?.local === null && executorOptions.cloud) {
        return (
            <p className="text-muted-foreground text-xs">
                {fillMessage(newCopy.runsOnCloud, {
                    command: board.config.specAuthoring.command,
                })}
            </p>
        );
    }
    if (runnerName === null) {
        return null;
    }
    return (
        <p className="text-muted-foreground text-xs">
            {fillMessage(newCopy.runsOn, {
                command: board.config.specAuthoring.command,
                runner: runnerName,
            })}
        </p>
    );
}

/** The parameters of a discovery: where to look, the focus, a free context and how many proposals. */
export function NewDiscoveryForm({
    board,
    hasLiveDiscovery,
    runnerName,
    boardsDictionary,
}: NewDiscoveryFormProps) {
    const { dictionary } = getDictionary();
    const newCopy = boardsDictionary.discoveries.new;
    const webSearch = board.discoverySettings.webSearch;
    const schema = useMemo(
        () => buildNewDiscoverySchema(dictionary),
        [dictionary]
    );
    const form = useForm<NewDiscoveryFormValues>({
        resolver: zodResolver(schema),
        defaultValues: newDiscoveryDefaults(webSearch),
    });
    const { createDiscoveryMutation } = useBoardDiscoveryCrud(board.id);
    const { data: executorOptions } = useFindBoardExecutorOptions(board.id, {
        enabled: true,
    });
    const discoveryOptions = executorOptions?.discovery;
    const showsPicker =
        discoveryOptions !== undefined && showsExecutorPicker(discoveryOptions);

    useEffect(() => {
        if (!webSearch) {
            const current = form.getValues("sources");
            if (current.includes("web")) {
                form.setValue(
                    "sources",
                    current.filter((source) => source !== "web")
                );
            }
        }
    }, [form, webSearch]);

    const isBusy =
        form.formState.isSubmitting || createDiscoveryMutation.isPending;
    const canSubmit =
        runsDiscoveries(board.executor, discoveryOptions) &&
        !hasLiveDiscovery &&
        !isBusy;

    const onSubmit = async (values: NewDiscoveryFormValues) => {
        try {
            await createDiscoveryMutation.mutateAsync(
                toCreateDiscoveryRequest({
                    ...values,
                    requestedExecutor: showsPicker
                        ? values.requestedExecutor
                        : "auto",
                })
            );
            form.reset(newDiscoveryDefaults(webSearch));
        } catch {
            // The mutation already showed the error; the choices stay for a retry.
        }
    };

    return (
        <section className="flex flex-col gap-5 rounded-lg border bg-card p-4 text-card-foreground sm:p-6">
            <h2 className="font-semibold text-base">{newCopy.title}</h2>
            <Form {...form}>
                <form
                    className="flex flex-col gap-5"
                    noValidate
                    onSubmit={form.handleSubmit(onSubmit)}
                >
                    <DiscoveryToggleField<NewDiscoveryFormValues>
                        hint={webSearch ? undefined : newCopy.sources.webOff}
                        label={newCopy.sources.label}
                        mode="multiple"
                        name="sources"
                        options={DISCOVERY_SOURCES.map((source) => ({
                            value: source,
                            label: newCopy.sources[source],
                            disabled: source === "web" && !webSearch,
                        }))}
                    />
                    <DiscoveryToggleField<NewDiscoveryFormValues>
                        label={newCopy.focus.label}
                        mode="single"
                        name="focus"
                        options={DISCOVERY_FOCUSES.map((focus) => ({
                            value: focus,
                            label: newCopy.focus[focus],
                        }))}
                    />
                    <HookFormTextarea<NewDiscoveryFormValues>
                        className="min-h-24"
                        label={`${newCopy.context.label} ${newCopy.context.optional}`}
                        name="context"
                        placeholder={newCopy.context.placeholder}
                    />
                    <DiscoveryToggleField<NewDiscoveryFormValues>
                        label={newCopy.count.label}
                        mode="single"
                        name="count"
                        options={DISCOVERY_COUNTS.map((count) => ({
                            value: String(count),
                            label: String(count),
                        }))}
                        parse={Number}
                    />
                    {showsPicker ? (
                        <HookFormRadioGroup<NewDiscoveryFormValues>
                            label={boardsDictionary.executorChoice.label}
                            name="requestedExecutor"
                            options={executorChoiceOptions(
                                discoveryOptions,
                                boardsDictionary.executorChoice
                            )}
                        />
                    ) : null}
                    <div className="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center">
                        <Footer
                            className="mt-0 w-auto justify-start"
                            confirmLabel={
                                isBusy ? newCopy.submitting : newCopy.submit
                            }
                            disabled={!canSubmit}
                            isLoading={isBusy}
                            showBack={false}
                            sticky={false}
                        />
                        {hasLiveDiscovery ? (
                            <p className="text-muted-foreground text-xs">
                                {newCopy.alreadyRunning}
                            </p>
                        ) : (
                            <RunsOnLine
                                board={board}
                                boardsDictionary={boardsDictionary}
                                executorOptions={discoveryOptions}
                                runnerName={runnerName}
                            />
                        )}
                    </div>
                </form>
            </Form>
        </section>
    );
}
