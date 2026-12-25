"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormTextarea } from "@repo/design-system/components/form/hookform/hookformTextarea";
import { Button } from "@repo/design-system/components/ui/button";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from "@repo/design-system/components/ui/empty";
import { Form } from "@repo/design-system/components/ui/form";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { getDictionary } from "@repo/internationalization/client";
import { type BoardConfig, SPEC_STAGE_KEY } from "@repo/kanban-contract";
import type {
    CardEventViewDTO,
    CreateCardCommentRequest,
} from "@repo/sdk/src/types";
import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useImagePicker } from "../(hooks)/useImagePicker";
import {
    buildCardCommentSchema,
    type CardCommentFormValues,
} from "../(validations)/cardEventSchemas";
import { AttachmentPicker, DropOverlay } from "./AttachmentPicker";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { type CardEventActions, CardEventItem } from "./CardEventItem";
import { type CardEventGroupLabel, groupCardEvents } from "./groupCardEvents";
import type { SpecLinkBase } from "./SpecMarkdown";

type CardTimelineProps = {
    events: CardEventViewDTO[];
    isLoading: boolean;
    loadError: string | null;
    config: BoardConfig;
    links: SpecLinkBase;
    pendingEventId: string | null;
    actions: CardEventActions;
    boardsDictionary: BoardsDictionary;
};

type TimelineCopy = BoardsDictionary["cardDetail"]["timeline"];

function groupTitle(
    label: CardEventGroupLabel,
    timelineCopy: TimelineCopy,
    draftsColumn: string
): string {
    switch (label.kind) {
        case "tasks":
            return timelineCopy.groups.tasks;
        case "done":
            return timelineCopy.groups.done;
        case "discarded":
            return timelineCopy.groups.discarded;
        case "removed": {
            const removed = fillMessage(timelineCopy.groups.removedStage, {
                key: label.stageKey,
            });
            return label.loop === 0
                ? removed
                : fillMessage(timelineCopy.groups.rework, {
                      column: removed,
                      count: label.loop,
                  });
        }
        default: {
            const column =
                label.stageKey === SPEC_STAGE_KEY ? draftsColumn : label.column;
            return label.loop === 0
                ? column
                : fillMessage(timelineCopy.groups.rework, {
                      column,
                      count: label.loop,
                  });
        }
    }
}

type DeliverComment = (body: CreateCardCommentRequest) => Promise<unknown>;

export function CardCommentForm({
    boardId,
    canAttach,
    onComment,
    onLiveComment = null,
    runnerOutdated = false,
    boardsDictionary,
}: {
    boardId: string;
    canAttach: boolean;
    onComment: DeliverComment;
    /** Sends the comment to the running session; `null` when no session can take it. */
    onLiveComment?: DeliverComment | null;
    runnerOutdated?: boolean;
    boardsDictionary: BoardsDictionary;
}) {
    const { dictionary, locale } = getDictionary();
    const timelineCopy = boardsDictionary.cardDetail.timeline;
    const { picker, fieldProps, dropHint } = useImagePicker(boardId, canAttach);
    const hasPictures = picker.count > 0;
    const schema = useMemo(
        () =>
            buildCardCommentSchema(dictionary, {
                allowEmpty: hasPictures,
                canAttach,
            }),
        [dictionary, hasPictures, canAttach]
    );
    const form = useForm<CardCommentFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { markdown: "" },
    });
    const [sendingLive, setSendingLive] = useState(false);
    const liveHintId = useId();
    const liveCommentCopy = timelineCopy.liveComment;
    const { isSubmitting } = form.formState;

    const send = async (
        values: CardCommentFormValues,
        deliver: DeliverComment
    ) => {
        const attachments = hasPictures ? await picker.uploadAll() : [];
        if (attachments === null) {
            return;
        }
        try {
            await deliver({
                markdown: values.markdown,
                ...(attachments.length > 0 ? { attachments } : {}),
            });
            form.reset({ markdown: "" });
            picker.reset();
        } catch {
            // The mutation already showed the error; the text and the files stay for a retry.
        }
    };

    const sendLive = (deliver: DeliverComment) =>
        form.handleSubmit(async (values) => {
            setSendingLive(true);
            await send(values, deliver);
            setSendingLive(false);
        });

    return (
        <Form {...form}>
            <form
                className="relative flex flex-col gap-2"
                noValidate
                onSubmit={form.handleSubmit((values) =>
                    send(values, onComment)
                )}
                {...picker.dropHandlers}
            >
                {picker.isDragging ? (
                    <DropOverlay
                        label={dropHint}
                        testId="comment-drop-overlay"
                    />
                ) : null}
                <HookFormTextarea<CardCommentFormValues>
                    label={timelineCopy.commentLabel}
                    name="markdown"
                    onPaste={picker.onPaste}
                    placeholder={timelineCopy.commentPlaceholder}
                />
                {canAttach ? (
                    <AttachmentPicker
                        {...fieldProps}
                        boardsDictionary={boardsDictionary}
                        disabled={isSubmitting}
                        locale={locale}
                        picker={picker}
                    />
                ) : null}
                {onLiveComment || runnerOutdated ? (
                    <p
                        className="text-muted-foreground text-xs"
                        id={liveHintId}
                    >
                        {onLiveComment
                            ? liveCommentCopy.hint
                            : liveCommentCopy.runnerOutdated}
                    </p>
                ) : null}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-2">
                    {onLiveComment ? (
                        <Button
                            aria-describedby={liveHintId}
                            disabled={isSubmitting}
                            loading={sendingLive}
                            onClick={sendLive(onLiveComment)}
                            type="button"
                            variant="outline"
                        >
                            {liveCommentCopy.submit}
                        </Button>
                    ) : null}
                    <Button
                        disabled={isSubmitting}
                        loading={isSubmitting && !sendingLive}
                        type="submit"
                        variant="outline"
                    >
                        {timelineCopy.commentSubmit}
                    </Button>
                </div>
            </form>
        </Form>
    );
}

const TIMELINE_LIST_CLASS =
    "relative flex flex-col gap-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-border";

export function TimelineSkeleton() {
    return (
        <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-24" />
            <div className={TIMELINE_LIST_CLASS}>
                {["first", "second", "third"].map((key) => (
                    <div
                        className="grid grid-cols-[0.6875rem_minmax(0,1fr)] gap-x-3"
                        key={key}
                    >
                        <Skeleton className="mt-[0.3125rem] size-2.5 rounded-full" />
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-3 w-40" />
                            <Skeleton className="h-4 w-5/6" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function CardTimeline({
    events,
    isLoading,
    loadError,
    config,
    links,
    pendingEventId,
    actions,
    boardsDictionary,
}: CardTimelineProps) {
    const timelineCopy = boardsDictionary.cardDetail.timeline;
    const groups = useMemo(
        () => groupCardEvents(events, config),
        [events, config]
    );

    const content = (() => {
        if (isLoading) {
            return <TimelineSkeleton />;
        }
        if (loadError) {
            return <LoadErrorState message={loadError} />;
        }
        if (groups.length === 0) {
            return (
                <Empty className="border border-border border-dashed">
                    <EmptyHeader>
                        <EmptyTitle>{timelineCopy.empty.title}</EmptyTitle>
                        <EmptyDescription>
                            {timelineCopy.empty.body}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            );
        }
        return groups.map((group) => {
            const headingId = `card-events-${group.id.replace(/\W/g, "-")}`;
            return (
                <section
                    aria-labelledby={headingId}
                    className="flex flex-col gap-3"
                    key={group.id}
                >
                    <h3
                        className="font-semibold text-sm tracking-tight"
                        id={headingId}
                    >
                        {groupTitle(
                            group.label,
                            timelineCopy,
                            boardsDictionary.board.columns.drafts
                        )}
                    </h3>
                    <ol className={TIMELINE_LIST_CLASS}>
                        {group.events.map((event) => (
                            <CardEventItem
                                actions={actions}
                                boardsDictionary={boardsDictionary}
                                event={event}
                                key={event.id}
                                links={links}
                                pendingEventId={pendingEventId}
                            />
                        ))}
                    </ol>
                </section>
            );
        });
    })();

    return <div className="flex min-w-0 flex-col gap-6">{content}</div>;
}
