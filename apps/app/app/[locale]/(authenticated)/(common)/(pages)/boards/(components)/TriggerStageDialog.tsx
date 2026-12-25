"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
    HookFormSelect,
    HookFormTextarea,
} from "@repo/design-system/components/form/hookform";
import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { Form } from "@repo/design-system/components/ui/form";
import { RadioGroupInput } from "@repo/design-system/components/ui/radio-group-input";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { getDictionary } from "@repo/internationalization/client";
import {
    type AttachmentLink,
    type BoardConfig,
    effortSchema,
    findStageConfig,
    modelAliasSchema,
    type RequestedExecutor,
    type RunModelChoice,
    resolveBranchName,
    type StageDurationEstimate,
    type StageExecutorOptions,
    showsExecutorPicker,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO, CycleDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useImagePicker } from "../(hooks)/useImagePicker";
import {
    buildTriggerStageSchema,
    type TriggerStageFormValues,
} from "../(validations)/cardEventSchemas";
import { AttachmentPicker, DropOverlay } from "./AttachmentPicker";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { cardCycleMark, pendingCycleBySlug } from "./cardCycleMark";
import { executorChoiceOptions } from "./executorChoiceOptions";
import { stageColumnName } from "./stageColumnName";
import { formatEstimate } from "./stageEstimateText";
import { acceptsStageFeedback } from "./stageFeedback";

export type TriggerKind = "drag" | "rerun" | "approve" | "revise";

export type TriggerRequest = {
    card: CardDTO;
    stageKey: string;
    kind: TriggerKind;
    feedback?: string;
    feedbackAttachments?: AttachmentLink[];
    model?: RunModelChoice["model"];
    effort?: RunModelChoice["effort"];
};

type TriggerStageDialogProps = {
    request: TriggerRequest | null;
    board: Pick<
        BoardViewDTO,
        "id" | "config" | "executor" | "stageSettings" | "storageAvailable"
    >;
    /** Every card of the board, to tell whether the column is at its limit. */
    cards: readonly CardDTO[];
    /** The board's cycles, to warn when the card waits in the queue of one. */
    cycles?: readonly CycleDTO[];
    isPending: boolean;
    /** The stage's usual duration; `null` while it loads, on error or with too few runs. */
    estimate?: StageDurationEstimate | null;
    boardsDictionary: BoardsDictionary;
    /** What the stage offers the person; `undefined` while it loads or when it could not be read. */
    executorOptions: StageExecutorOptions | undefined;
    isLoadingExecutorOptions: boolean;
    requestedExecutor: RequestedExecutor;
    onRequestedExecutorChange: (value: RequestedExecutor) => void;
    onConfirm: (
        request: TriggerRequest,
        requestedExecutor: RequestedExecutor
    ) => void;
    onCancel: () => void;
    onCloseAutoFocus?: (event: Event) => void;
};

function branchOf(card: CardDTO, config: BoardConfig): string {
    if (card.branch) {
        return card.branch;
    }
    try {
        return resolveBranchName(config, card.slug);
    } catch {
        return "";
    }
}

const wipLimitOf = (
    board: Pick<BoardViewDTO, "stageSettings">,
    stage: { key: string } | undefined
): number | null =>
    stage ? (board.stageSettings[stage.key]?.wipLimit ?? null) : null;

function isColumnFull(
    request: TriggerRequest,
    wipLimit: number | null,
    cards: readonly CardDTO[]
): boolean {
    if (wipLimit === null) {
        return false;
    }
    const running = cards.filter(
        (card) =>
            card.id !== request.card.id &&
            card.lane === "stage" &&
            card.stageKey === request.stageKey &&
            card.state === "running"
    ).length;
    return running >= wipLimit;
}

type StageConfigEntry = NonNullable<ReturnType<typeof findStageConfig>>;

function runDetails({
    request,
    stage,
    config,
    boardsDictionary,
    chosen,
    estimate,
}: {
    request: TriggerRequest;
    stage: StageConfigEntry;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
    chosen: RunModelChoice;
    estimate: StageDurationEstimate | null | undefined;
}): { label: string; value: string; note?: string; mono: boolean }[] {
    const triggerCopy = boardsDictionary.trigger;
    const differs =
        chosen.model !== stage.model || chosen.effort !== stage.effort;
    return [
        {
            label: triggerCopy.command,
            value: `${stage.command} ${request.card.slug}`,
            mono: true,
        },
        {
            label: triggerCopy.modelAndEffort,
            value: `${chosen.model} · ${boardsDictionary.effort[chosen.effort]}`,
            note: differs
                ? fillMessage(triggerCopy.modelChoice.stageDefault, {
                      model: stage.model,
                      effort: boardsDictionary.effort[stage.effort],
                  })
                : undefined,
            mono: false,
        },
        {
            label: triggerCopy.branch,
            value: branchOf(request.card, config),
            mono: true,
        },
        {
            label: triggerCopy.limit,
            value: fillMessage(triggerCopy.turns, {
                count: config.limits.maxTurnsPerStage,
            }),
            mono: false,
        },
        ...estimateDetail(estimate, boardsDictionary),
    ];
}

function estimateDetail(
    estimate: StageDurationEstimate | null | undefined,
    boardsDictionary: BoardsDictionary
): { label: string; value: string; note: string; mono: false }[] {
    const value = estimate ? formatEstimate(estimate, boardsDictionary) : null;
    if (!(estimate && value)) {
        return [];
    }
    const copy = boardsDictionary.trigger.estimate;
    return [
        {
            label: copy.label,
            value,
            note: fillMessage(copy.note, { count: estimate.samples }),
            mono: false,
        },
    ];
}

function ColumnFullNotice({
    boardsDictionary,
    column,
    full,
    wipLimit,
}: {
    boardsDictionary: BoardsDictionary;
    column: string;
    full: boolean;
    wipLimit: number | null;
}) {
    if (!full) {
        return null;
    }
    return (
        <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
            {fillMessage(boardsDictionary.trigger.wipFull, {
                column,
                wip: wipLimit,
            })}
        </p>
    );
}

function useTriggerStageForm(
    stage: StageConfigEntry | undefined,
    open: boolean,
    feedbackRequired: boolean
) {
    const { dictionary } = getDictionary();
    const schema = useMemo(
        () =>
            buildTriggerStageSchema(dictionary, { required: feedbackRequired }),
        [dictionary, feedbackRequired]
    );
    const stageModel = stage?.model ?? "sonnet";
    const stageEffort = stage?.effort ?? "medium";
    const form = useForm<TriggerStageFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { feedback: "", model: stageModel, effort: stageEffort },
    });
    const { reset } = form;
    useEffect(() => {
        reset({
            feedback: "",
            model: open ? stageModel : "sonnet",
            effort: open ? stageEffort : "medium",
        });
    }, [open, stageModel, stageEffort, reset]);
    const [model, effort] = useWatch({
        control: form.control,
        name: ["model", "effort"],
    });
    return { form, stageModel, stageEffort, chosen: { model, effort } };
}

function CycleQueueNotice({
    request,
    cycles,
    message,
}: {
    request: TriggerRequest | null;
    cycles: readonly CycleDTO[] | undefined;
    message: string;
}) {
    const isPending =
        request !== null &&
        cardCycleMark(request.card, pendingCycleBySlug(cycles ?? []))
            ?.pending === true;
    if (!isPending) {
        return null;
    }
    return (
        <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
            {message}
        </p>
    );
}

function ModelChoiceSection({
    boardsDictionary,
}: {
    boardsDictionary: BoardsDictionary;
}) {
    const choiceCopy = boardsDictionary.trigger.modelChoice;
    return (
        <Collapsible className="flex flex-col gap-3">
            <CollapsibleTrigger
                className={buttonVariants({
                    variant: "ghost",
                    className:
                        "group -ml-2 h-auto w-fit gap-2 whitespace-normal px-2 py-1 text-left font-medium text-sm [&[data-state=open]>svg]:rotate-180",
                })}
            >
                {choiceCopy.toggle}
                <ChevronDownIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-(--ease-out)"
                />
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                    <HookFormSelect<TriggerStageFormValues>
                        label={choiceCopy.model}
                        name="model"
                        options={modelAliasSchema.options.map((model) => ({
                            value: model,
                            label: model,
                        }))}
                    />
                    <HookFormSelect<TriggerStageFormValues>
                        label={choiceCopy.effort}
                        name="effort"
                        options={effortSchema.options.map((effort) => ({
                            value: effort,
                            label: boardsDictionary.effort[effort],
                        }))}
                    />
                </div>
                <p className="text-pretty text-muted-foreground text-xs">
                    {choiceCopy.hint}
                </p>
            </CollapsibleContent>
        </Collapsible>
    );
}

type ExecutorSectionProps = {
    boardExecutor: BoardViewDTO["executor"];
    boardsDictionary: BoardsDictionary;
    executorOptions: StageExecutorOptions | undefined;
    isLoading: boolean;
    requestedExecutor: RequestedExecutor;
    onChange: (value: RequestedExecutor) => void;
};

const EXECUTOR_NOTES = {
    fake: "fakeExecutor",
    local: "localExecutor",
    cloud: "cloudExecutor",
} as const;

/** The picker when the person can choose; otherwise the line saying where the stage runs. */
function ExecutorSection({
    boardExecutor,
    boardsDictionary,
    executorOptions,
    isLoading,
    requestedExecutor,
    onChange,
}: ExecutorSectionProps) {
    const choiceCopy = boardsDictionary.executorChoice;
    if (isLoading) {
        return (
            <Skeleton
                aria-label={choiceCopy.loading}
                className="h-5 w-48"
                role="status"
            />
        );
    }
    if (executorOptions !== undefined && showsExecutorPicker(executorOptions)) {
        return (
            <RadioGroupInput
                label={choiceCopy.label}
                onValueChange={(value) => onChange(value as RequestedExecutor)}
                options={executorChoiceOptions(executorOptions, choiceCopy)}
                value={requestedExecutor}
            />
        );
    }
    if (boardExecutor === null) {
        return null;
    }
    return (
        <p className="text-muted-foreground text-xs">
            {boardsDictionary.trigger[EXECUTOR_NOTES[boardExecutor]]}
        </p>
    );
}

/** The request as confirmed: only what differs from the stage travels. */
function confirmedRequest(
    request: TriggerRequest,
    values: TriggerStageFormValues,
    {
        withFeedback,
        attachments,
        stageModel,
        stageEffort,
    }: {
        withFeedback: boolean;
        attachments: AttachmentLink[];
        stageModel: RunModelChoice["model"];
        stageEffort: RunModelChoice["effort"];
    }
): TriggerRequest {
    return {
        ...request,
        feedback: withFeedback
            ? values.feedback.trim() || undefined
            : undefined,
        ...(attachments.length > 0 ? { feedbackAttachments: attachments } : {}),
        model: values.model === stageModel ? undefined : values.model,
        effort: values.effort === stageEffort ? undefined : values.effort,
    };
}

function useStageRequestPictures(
    boardId: string,
    request: TriggerRequest | null,
    enabled: boolean
) {
    const pictures = useImagePicker(boardId, enabled);
    const { reset } = pictures.picker;
    // Pictures picked for one request must not travel with the next one.
    // biome-ignore lint/correctness/useExhaustiveDependencies: a new request is the trigger, not an input
    useEffect(() => {
        reset();
    }, [request, reset]);
    return pictures;
}

/** What the dialog says for each way of starting a run. */
function dialogTexts(
    kind: TriggerKind,
    values: { title: string | undefined; column: string },
    triggerCopy: BoardsDictionary["trigger"]
) {
    const copy = {
        drag: {
            title: triggerCopy.title,
            confirm: triggerCopy.confirm,
            description: triggerCopy.description,
        },
        rerun: {
            title: triggerCopy.rerunTitle,
            confirm: triggerCopy.confirmRerun,
            description: triggerCopy.rerunDescription,
        },
        approve: {
            title: triggerCopy.approveTitle,
            confirm: triggerCopy.confirmApprove,
            description: triggerCopy.approveDescription,
        },
        revise: triggerCopy.revise,
    }[kind];
    return {
        title: fillMessage(copy.title, { column: values.column }),
        confirm: fillMessage(copy.confirm, { column: values.column }),
        description: fillMessage(copy.description, values),
    };
}

function RunDetailList({
    details,
}: {
    details: ReturnType<typeof runDetails>;
}) {
    if (details.length === 0) {
        return null;
    }
    return (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 rounded-md border border-border bg-muted/40 p-3 sm:grid-cols-2">
            {details.map((detail) => (
                <div className="flex min-w-0 flex-col gap-1" key={detail.label}>
                    <dt className="text-muted-foreground text-xs">
                        {detail.label}
                    </dt>
                    <dd
                        className={
                            detail.mono
                                ? "break-all font-mono text-[13px]"
                                : "text-[13px] tabular-nums"
                        }
                        translate={detail.mono ? "no" : undefined}
                    >
                        {detail.value}
                    </dd>
                    {detail.note ? (
                        <dd className="text-muted-foreground text-xs">
                            {detail.note}
                        </dd>
                    ) : null}
                </div>
            ))}
        </dl>
    );
}

/** "O que mudar": the text and the pictures that travel with it. */
function StageRequestFields({
    boardsDictionary,
    canAttach,
    fieldProps,
    isPending,
    kind,
    picker,
    visible,
}: {
    boardsDictionary: BoardsDictionary;
    canAttach: boolean;
    fieldProps: ReturnType<typeof useImagePicker>["fieldProps"];
    isPending: boolean;
    kind: TriggerKind;
    picker: ReturnType<typeof useImagePicker>["picker"];
    visible: boolean;
}) {
    const { locale } = getDictionary();
    if (!visible) {
        return null;
    }
    const isRevision = kind === "revise";
    const fieldCopy = isRevision
        ? boardsDictionary.trigger.revise
        : boardsDictionary.trigger;
    return (
        <>
            <HookFormTextarea<TriggerStageFormValues>
                className="max-h-40 overflow-y-auto"
                hint={fieldCopy.feedbackDescription}
                id="trigger-stage-feedback"
                label={fieldCopy.feedbackLabel}
                name="feedback"
                onPaste={picker.onPaste}
                required={isRevision && picker.count === 0}
            />
            {canAttach ? (
                <AttachmentPicker
                    {...fieldProps}
                    boardsDictionary={boardsDictionary}
                    disabled={isPending || picker.isUploading}
                    locale={locale}
                    picker={picker}
                />
            ) : null}
        </>
    );
}

/** Confirms a stage run before it starts, showing what the agent will run and where. */
export function TriggerStageDialog({
    request,
    board,
    cards,
    cycles,
    estimate,
    isPending,
    boardsDictionary,
    executorOptions,
    isLoadingExecutorOptions,
    requestedExecutor,
    onRequestedExecutorChange,
    onConfirm,
    onCancel,
    onCloseAutoFocus,
}: TriggerStageDialogProps) {
    const triggerCopy = boardsDictionary.trigger;
    const stage = request
        ? findStageConfig(board.config, request.stageKey)
        : undefined;
    const withFeedback =
        request !== null && acceptsStageFeedback(request, board.config);
    const showsPicker =
        executorOptions !== undefined && showsExecutorPicker(executorOptions);
    const canAttach = withFeedback && board.storageAvailable;
    const { picker, fieldProps, dropHint } = useStageRequestPictures(
        board.id,
        request,
        canAttach
    );
    const { isUploading } = picker;
    const { form, stageModel, stageEffort, chosen } = useTriggerStageForm(
        stage,
        request !== null,
        request?.kind === "revise" && picker.count === 0
    );
    const submit = async (values: TriggerStageFormValues) => {
        const attachments =
            canAttach && picker.count > 0 ? await picker.uploadAll() : [];
        if (request && attachments !== null) {
            onConfirm(
                confirmedRequest(request, values, {
                    withFeedback,
                    attachments,
                    stageModel,
                    stageEffort,
                }),
                showsPicker ? requestedExecutor : "auto"
            );
        }
    };
    const column =
        stageColumnName(
            board.config,
            request?.stageKey ?? null,
            boardsDictionary
        ) ?? "";
    const wipLimit = wipLimitOf(board, stage);
    const kind = request?.kind ?? "drag";
    const { title, confirm, description } = dialogTexts(
        kind,
        { title: request?.card.title, column },
        triggerCopy
    );

    const details =
        request && stage
            ? runDetails({
                  request,
                  stage,
                  config: board.config,
                  boardsDictionary,
                  chosen,
                  estimate,
              })
            : [];

    return (
        <Dialog
            onOpenChange={(open) => {
                if (!(open || isUploading)) {
                    onCancel();
                }
            }}
            open={request !== null}
        >
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
                onCloseAutoFocus={onCloseAutoFocus}
                {...picker.dropHandlers}
            >
                {picker.isDragging ? (
                    <DropOverlay
                        label={dropHint}
                        testId="trigger-drop-overlay"
                    />
                ) : null}
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <RunDetailList details={details} />
                <ColumnFullNotice
                    boardsDictionary={boardsDictionary}
                    column={column}
                    full={
                        request !== null &&
                        isColumnFull(request, wipLimit, cards)
                    }
                    wipLimit={wipLimit}
                />
                <CycleQueueNotice
                    cycles={cycles}
                    message={triggerCopy.cyclePending}
                    request={request}
                />
                <Form {...form}>
                    <form
                        className="flex flex-col gap-4"
                        noValidate
                        onSubmit={form.handleSubmit(submit)}
                    >
                        <StageRequestFields
                            boardsDictionary={boardsDictionary}
                            canAttach={canAttach}
                            fieldProps={fieldProps}
                            isPending={isPending}
                            kind={kind}
                            picker={picker}
                            visible={withFeedback}
                        />
                        <ModelChoiceSection
                            boardsDictionary={boardsDictionary}
                        />
                        <ExecutorSection
                            boardExecutor={board.executor}
                            boardsDictionary={boardsDictionary}
                            executorOptions={executorOptions}
                            isLoading={isLoadingExecutorOptions}
                            onChange={onRequestedExecutorChange}
                            requestedExecutor={requestedExecutor}
                        />
                        <DialogFooter>
                            <Button
                                disabled={isUploading}
                                onClick={onCancel}
                                type="button"
                                variant="outline"
                            >
                                {kind === "drag"
                                    ? triggerCopy.cancel
                                    : triggerCopy.cancelRerun}
                            </Button>
                            <Button
                                loading={isPending || isUploading}
                                type="submit"
                            >
                                {confirm}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
