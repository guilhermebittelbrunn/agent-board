"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormRadioGroup } from "@repo/design-system/components/form/hookform/hookformRadioGroup";
import {
    Alert,
    AlertDescription,
} from "@repo/design-system/components/ui/alert";
import {
    Form,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@repo/design-system/components/ui/form";
import type { RadioOption } from "@repo/design-system/components/ui/radio-group-input";
import { getDictionary } from "@repo/internationalization/client";
import {
    canTriggerStages,
    cycleDependencyWarnings,
    type StageExecutorOptions,
} from "@repo/kanban-contract";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type ComponentProps, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Container } from "@/shared/components/ui/Container";
import { Footer } from "@/shared/components/ui/Footer";
import { FormContainer } from "@/shared/components/ui/FormContainer";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { onlineSlots } from "@/shared/lib/runnerAvailability";
import { COMMON_ROUTES } from "../../../../../../paths";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../../../(components)/boardConfigIssueMessage";
import { CycleDependencyWarnings } from "../../../../(components)/CycleDependencyWarnings";
import { CycleExecutorPlan } from "../../../../(components)/CycleExecutorPlan";
import { CycleSpecPicker } from "../../../../(components)/CycleSpecPicker";
import { isCycleCandidate } from "../../../../(components)/cycleCandidates";
import { cycleExecutorState } from "../../../../(components)/cycleExecutorState";
import { isCycleLive } from "../../../../(components)/cycleRefetch";
import { executorChoiceOptions } from "../../../../(components)/executorChoiceOptions";
import { useBoardCycleCrud } from "../../../../(hooks)/useBoardCycleCrud";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";
import { useFindBoardExecutorOptions } from "../../../../(hooks)/useFindBoardExecutorOptions";
import { useListBoardCards } from "../../../../(hooks)/useListBoardCards";
import { useListBoardCycles } from "../../../../(hooks)/useListBoardCycles";
import {
    buildNewCycleFormSchema,
    CYCLE_CONCURRENCY_VALUES,
    NEW_CYCLE_DEFAULTS,
    type NewCycleFormValues,
    toCreateCycleRequest,
} from "../../../../(validations)/newCycleSchema";

const SLOTS_FOR_TWO = 2;

type NewCycleCopy = BoardsDictionary["cycles"]["new"];

function submitLabelOf(count: number, newCopy: NewCycleCopy): string {
    if (count === 0) {
        return newCopy.submitNone;
    }
    return count === 1
        ? newCopy.submitOne
        : fillMessage(newCopy.submit, { count });
}

function QueuedNotice({
    href,
    newCopy,
}: {
    href: string;
    newCopy: NewCycleCopy;
}) {
    return (
        <Alert>
            <AlertDescription className="flex flex-wrap items-center gap-2">
                {newCopy.queuedNotice}
                <Link
                    className="font-medium text-signal underline-offset-4 hover:underline"
                    href={href}
                >
                    {newCopy.viewCurrent}
                </Link>
            </AlertDescription>
        </Alert>
    );
}

function ExecutorPicker({
    boardsDictionary,
    options,
    visible,
}: {
    boardsDictionary: BoardsDictionary;
    options: StageExecutorOptions;
    visible: boolean;
}) {
    if (!visible) {
        return null;
    }
    return (
        <HookFormRadioGroup
            label={boardsDictionary.executorChoice.label}
            name="requestedExecutor"
            options={executorChoiceOptions(
                options,
                boardsDictionary.executorChoice
            )}
        />
    );
}

function ExecutorPlan({
    visible,
    ...props
}: ComponentProps<typeof CycleExecutorPlan> & { visible: boolean }) {
    return visible ? <CycleExecutorPlan {...props} /> : null;
}

/** Two at once needs two of the person's runners online; the API refuses it otherwise. */
function ConcurrencyField({
    newCopy,
    selected,
    onlineSlotCount,
    usesRunner,
}: {
    newCopy: NewCycleCopy;
    selected: NewCycleFormValues["concurrency"];
    onlineSlotCount: number;
    usesRunner: boolean;
}) {
    return (
        <div className="flex flex-col gap-2">
            <HookFormRadioGroup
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
            {selected === "2" &&
            usesRunner &&
            onlineSlotCount < SLOTS_FOR_TWO ? (
                <p className="text-pretty text-sm text-warning">
                    {fillMessage(newCopy.concurrency.runnersWarning, {
                        count: onlineSlotCount,
                    })}
                </p>
            ) : null}
        </div>
    );
}

export function NewCycleClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const cyclesCopy = boardsDictionary.cycles;
    const newCopy = cyclesCopy.new;

    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: cards,
        isLoading: areCardsLoading,
        error: cardsError,
    } = useListBoardCards(id);
    const { data: cycles } = useListBoardCycles(id);
    const { data: runners } = useListRunners({ poll: false });
    const canTrigger = canTriggerStages(board?.access.effectiveRole ?? null);
    const { data: executorOptions } = useFindBoardExecutorOptions(id, {
        enabled: canTrigger,
    });
    const { createCycleMutation } = useBoardCycleCrud(id);

    const schema = useMemo(
        () => buildNewCycleFormSchema(dictionary),
        [dictionary]
    );
    const form = useForm<NewCycleFormValues>({
        resolver: zodResolver(schema),
        defaultValues: NEW_CYCLE_DEFAULTS,
    });

    const candidates = useMemo(() => {
        const inActiveCycle = new Set(
            cycles
                .filter(isCycleLive)
                .flatMap((cycle) => cycle.items.map((item) => item.slug))
        );
        return cards
            .filter(
                (card) =>
                    isCycleCandidate(card) && !inActiveCycle.has(card.slug)
            )
            .sort((left, right) => left.order - right.order);
    }, [cards, cycles]);
    const runningCycle = cycles.find(
        (cycle) => cycle.status === "running" || cycle.status === "paused"
    );
    const onlineSlotCount = onlineSlots(runners);
    const slugs = form.watch("slugs");
    const concurrency = form.watch("concurrency");
    const warnings = useMemo(
        () =>
            board
                ? cycleDependencyWarnings({
                      selected: slugs,
                      cards,
                      backlog: board.config.backlog,
                  })
                : [],
        [board, cards, slugs]
    );
    const titleOf = (slug: string) =>
        cards.find((card) => card.slug === slug)?.title ?? slug;
    const until = form.watch("until");
    const requestedExecutor = form.watch("requestedExecutor");
    const { cycleOptions, showsPicker, effectiveRequested, plan, usesRunner } =
        cycleExecutorState({
            config: board?.config ?? null,
            until,
            requested: requestedExecutor,
            options: executorOptions,
        });

    const optionsOf = <Key extends string>(
        values: readonly Key[],
        labels: Record<Key, string>
    ): RadioOption[] =>
        values.map((value) => ({ value, label: labels[value] }));

    const error = boardError ?? cardsError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || areCardsLoading;

    const onSubmit = (values: NewCycleFormValues) => {
        createCycleMutation.mutate(
            toCreateCycleRequest({
                ...values,
                requestedExecutor: effectiveRequested,
            })
        );
    };

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                    {
                        label: board?.name ?? routes.boards.cycles(id).label,
                        href: routes.boards.cycles(id).url,
                    },
                ]}
                page={newCopy.title}
            />
            <Container
                header={
                    <PageHeader
                        description={newCopy.description}
                        title={newCopy.title}
                    />
                }
                loadError={
                    loadError ??
                    (board || isLoading ? null : cyclesCopy.loadError)
                }
                loading={isLoading}
                width="narrow"
            >
                {board && canTrigger ? (
                    <Form {...form}>
                        <form
                            className="flex w-full flex-1 flex-col gap-6"
                            onSubmit={form.handleSubmit(onSubmit)}
                        >
                            {runningCycle ? (
                                <QueuedNotice
                                    href={
                                        routes.boards.cycle(id, runningCycle.id)
                                            .url
                                    }
                                    newCopy={newCopy}
                                />
                            ) : null}
                            <FormField
                                control={form.control}
                                name="slugs"
                                render={({ field, fieldState }) => (
                                    <FormItem>
                                        <FormLabel>
                                            {newCopy.specs.title}
                                        </FormLabel>
                                        <p
                                            className="text-muted-foreground text-sm"
                                            id="cycle-specs-hint"
                                        >
                                            {newCopy.specs.hint}
                                        </p>
                                        <CycleSpecPicker
                                            boardsDictionary={boardsDictionary}
                                            cards={candidates}
                                            describedBy="cycle-specs-hint"
                                            disabled={
                                                createCycleMutation.isPending
                                            }
                                            onChange={field.onChange}
                                            selected={field.value}
                                        />
                                        <FormMessage
                                            message={fieldState.error?.message}
                                        />
                                    </FormItem>
                                )}
                            />
                            <CycleDependencyWarnings
                                boardsDictionary={boardsDictionary}
                                titleOf={titleOf}
                                warnings={warnings}
                            />
                            <FormContainer>
                                <HookFormRadioGroup
                                    label={newCopy.until.label}
                                    name="until"
                                    options={optionsOf(
                                        ["pull_request", "testing"] as const,
                                        newCopy.until
                                    )}
                                />
                                <HookFormRadioGroup
                                    label={newCopy.onFailure.label}
                                    name="onFailure"
                                    options={optionsOf(
                                        ["skip", "stop"] as const,
                                        newCopy.onFailure
                                    )}
                                />
                                <ExecutorPicker
                                    boardsDictionary={boardsDictionary}
                                    options={cycleOptions}
                                    visible={showsPicker}
                                />
                                <ConcurrencyField
                                    newCopy={newCopy}
                                    onlineSlotCount={onlineSlotCount}
                                    selected={concurrency}
                                    usesRunner={usesRunner}
                                />
                            </FormContainer>
                            <ExecutorPlan
                                boardsDictionary={boardsDictionary}
                                config={board.config}
                                plan={plan}
                                visible={effectiveRequested !== "auto"}
                            />
                            <p className="text-pretty text-muted-foreground text-xs">
                                {newCopy.footer}
                            </p>
                            <Footer
                                backLabel={newCopy.cancel}
                                confirmLabel={submitLabelOf(
                                    slugs.length,
                                    newCopy
                                )}
                                disabled={
                                    createCycleMutation.isPending ||
                                    slugs.length === 0
                                }
                                isLoading={createCycleMutation.isPending}
                            />
                        </form>
                    </Form>
                ) : null}
            </Container>
        </>
    );
}
