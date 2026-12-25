"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormTextarea } from "@repo/design-system/components/form/hookform/hookformTextarea";
import { ActionsMenu } from "@repo/design-system/components/ui/action-menu";
import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { Form } from "@repo/design-system/components/ui/form";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    artifactPreviewKindOf,
    type StageOutcome,
} from "@repo/kanban-contract";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { FileText, ImageIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useContext, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../paths";
import {
    buildCardCommentSchema,
    type CardCommentFormValues,
} from "../(validations)/cardEventSchemas";
import { ArtifactPreviewContext } from "./artifactPreviewContext";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { ReadOnlyQuestion } from "./CardQuestions";
import { CommentAttachments } from "./CommentAttachments";
import { CommentDeliveryBadge } from "./CommentDeliveryBadge";
import { githubFileUrl } from "./githubFileUrl";
import { InfraPendingList } from "./InfraPendingList";
import { infraPendingOf } from "./infraPendingOf";
import { type SpecLinkBase, SpecMarkdown } from "./SpecMarkdown";
import { StageVerification } from "./StageVerification";
import { type SuggestionActions, SuggestionList } from "./SuggestionList";
import { shortSha } from "./shortSha";
import { UnpushedWorkNotice } from "./UnpushedWorkNotice";

export type CardEventActions = {
    onEditComment: (eventId: string, markdown: string) => Promise<unknown>;
    onDeleteComment: (eventId: string) => void;
    canEditComments: boolean;
    suggestions: SuggestionActions;
};

type CardEventItemProps = {
    event: CardEventViewDTO;
    links: SpecLinkBase;
    pendingEventId: string | null;
    actions: CardEventActions;
    boardsDictionary: BoardsDictionary;
};

type TimelineCopy = BoardsDictionary["cardDetail"]["timeline"];

const OUTCOME_VARIANT: Record<
    StageOutcome,
    "success" | "warning" | "destructive"
> = {
    success: "success",
    needs_input: "warning",
    needs_rework: "warning",
    failed: "destructive",
    discarded: "warning",
};

const AGENT_DOT = "bg-signal";
const PERSON_DOT = "border border-muted-foreground/60 bg-background";

const OUTCOME_DOT: Record<StageOutcome, string> = {
    success: "bg-success",
    needs_input: "bg-warning",
    needs_rework: "bg-warning",
    failed: "bg-destructive",
    discarded: "bg-muted-foreground",
};

function dotTone(event: CardEventViewDTO, pendingEventId: string | null) {
    switch (event.type) {
        case "report":
            return OUTCOME_DOT[event.outcome];
        case "question":
            return event.answeredByEventId === null &&
                pendingEventId === event.id
                ? "bg-warning"
                : AGENT_DOT;
        case "comment":
        case "answer":
        case "action":
        case "reopened":
            return PERSON_DOT;
        default:
            return AGENT_DOT;
    }
}

export const eventAnchorId = (eventId: string) => `card-event-${eventId}`;

function authorName(event: CardEventViewDTO): string {
    return event.author.kind === "agent"
        ? event.author.name
        : event.author.login;
}

function discardHeadline(
    event: CardEventViewDTO,
    timelineCopy: TimelineCopy,
    login: string
): string | null {
    if (event.type === "discarded") {
        return event.via === null
            ? fillMessage(timelineCopy.discarded, { login })
            : fillMessage(timelineCopy.discardedVia, {
                  login,
                  stage: event.via,
              });
    }
    if (event.type === "reopened") {
        return event.target === "stage" && event.stageKey !== null
            ? fillMessage(timelineCopy.reopenedStage, {
                  login,
                  stage: event.stageKey,
              })
            : fillMessage(timelineCopy.reopenedTasks, { login });
    }
    return null;
}

function headline(event: CardEventViewDTO, timelineCopy: TimelineCopy): string {
    const login = authorName(event);
    if (event.type === "action") {
        const onExecutor =
            event.requestedExecutor === null
                ? undefined
                : (
                      timelineCopy.actionsOn as Partial<
                          Record<string, Record<string, string>>
                      >
                  )[event.action]?.[event.requestedExecutor];
        return fillMessage(onExecutor ?? timelineCopy.actions[event.action], {
            login,
            lane:
                event.lane === "done"
                    ? timelineCopy.groups.done
                    : timelineCopy.groups.tasks,
        });
    }
    if (event.type === "comment") {
        return fillMessage(
            event.runId === null
                ? timelineCopy.commented
                : timelineCopy.requested,
            { login }
        );
    }
    if (event.type === "answer") {
        return fillMessage(timelineCopy.answered, { login });
    }
    return discardHeadline(event, timelineCopy, login) ?? login;
}

function QuestionStatus({
    event,
    pendingEventId,
    timelineCopy,
}: {
    event: Extract<CardEventViewDTO, { type: "question" }>;
    pendingEventId: string | null;
    timelineCopy: TimelineCopy;
}) {
    if (event.answeredByEventId) {
        return (
            <a
                className="w-fit text-signal text-xs underline-offset-2 hover:underline"
                href={`#${eventAnchorId(event.answeredByEventId)}`}
            >
                {timelineCopy.questionAnswered}
            </a>
        );
    }
    return (
        <span
            className={cn(
                "text-xs",
                pendingEventId === event.id
                    ? "text-warning"
                    : "text-muted-foreground"
            )}
        >
            {pendingEventId === event.id
                ? timelineCopy.questionPending
                : timelineCopy.questionUnanswered}
        </span>
    );
}

function CommentEditor({
    event,
    onSave,
    onCancel,
    timelineCopy,
}: {
    event: Extract<CardEventViewDTO, { type: "comment" }>;
    onSave: (markdown: string) => Promise<unknown>;
    onCancel: () => void;
    timelineCopy: TimelineCopy;
}) {
    const { dictionary } = getDictionary();
    const hasPictures = event.attachments.length > 0;
    const schema = useMemo(
        () => buildCardCommentSchema(dictionary, { allowEmpty: hasPictures }),
        [dictionary, hasPictures]
    );
    const form = useForm<CardCommentFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { markdown: event.markdown },
    });

    const onSubmit = async (values: CardCommentFormValues) => {
        try {
            await onSave(values.markdown);
            onCancel();
        } catch {
            // The mutation already showed the error; the text stays for a retry.
        }
    };

    return (
        <Form {...form}>
            <form
                className="flex flex-col gap-2"
                noValidate
                onSubmit={form.handleSubmit(onSubmit)}
            >
                <HookFormTextarea<CardCommentFormValues>
                    id={`card-comment-edit-${event.id}`}
                    label={timelineCopy.editLabel}
                    name="markdown"
                    required={!hasPictures}
                />
                <div className="flex justify-end gap-2">
                    <Button
                        onClick={onCancel}
                        size="sm"
                        type="button"
                        variant="ghost"
                    >
                        {timelineCopy.cancel}
                    </Button>
                    <Button
                        loading={form.formState.isSubmitting}
                        size="sm"
                        type="submit"
                    >
                        {timelineCopy.save}
                    </Button>
                </div>
            </form>
        </Form>
    );
}

function ActionEventBody({
    event,
    timelineCopy,
    boardsDictionary,
}: {
    event: Extract<CardEventViewDTO, { type: "action" }>;
    timelineCopy: TimelineCopy;
    boardsDictionary: BoardsDictionary;
}): ReactNode {
    const { dictionary, locale } = getDictionary();
    return (
        <>
            {event.modelOverride === null ? null : (
                <Badge
                    className="h-auto w-fit max-w-full whitespace-normal"
                    variant="outline"
                >
                    {fillMessage(timelineCopy.modelOverride, {
                        model: event.modelOverride.model,
                        effort: boardsDictionary.effort[
                            event.modelOverride.effort
                        ],
                    })}
                </Badge>
            )}
            {event.infraPendingText === null ? null : (
                <p className="max-w-[70ch] whitespace-pre-wrap break-words text-muted-foreground text-sm">
                    {event.infraPendingText}
                </p>
            )}
            {event.suggestion === null ? null : (
                <div className="flex max-w-[70ch] flex-col gap-1">
                    <p className="whitespace-pre-wrap break-words text-muted-foreground text-sm">
                        {event.suggestion.title}
                    </p>
                    {event.suggestion.draftSlug === null ? null : (
                        <Link
                            className="w-fit rounded-xs text-signal text-xs underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                            href={
                                COMMON_ROUTES(dictionary, locale).boards.card(
                                    event.boardId,
                                    event.suggestion.draftSlug
                                ).url
                            }
                        >
                            {boardsDictionary.cardDetail.suggestions.openDraft}
                        </Link>
                    )}
                </div>
            )}
        </>
    );
}

function ReportEventBody({
    event,
    links,
    actions,
    boardsDictionary,
}: Pick<CardEventItemProps, "actions" | "links" | "boardsDictionary"> & {
    event: Extract<CardEventViewDTO, { type: "report" }>;
}): ReactNode {
    const detailCopy = boardsDictionary.cardDetail;

    return (
        <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4">
            <Badge dot variant={OUTCOME_VARIANT[event.outcome]}>
                {detailCopy.timeline.outcomes[event.outcome]}
            </Badge>
            {event.verification === null ? null : (
                <StageVerification
                    boardsDictionary={boardsDictionary}
                    verification={event.verification}
                />
            )}
            {event.unpushedWork ? (
                <UnpushedWorkNotice
                    boardsDictionary={boardsDictionary}
                    work={event.unpushedWork}
                />
            ) : null}
            <SpecMarkdown content={event.markdown} links={links} />
            {event.infraPending.length > 0 ? (
                <div className="flex flex-col gap-2 border-t pt-3">
                    <h3 className="font-medium text-sm">
                        {detailCopy.infraPending.title}
                    </h3>
                    <InfraPendingList
                        boardsDictionary={boardsDictionary}
                        items={infraPendingOf([event])}
                    />
                </div>
            ) : null}
            {event.suggestions.length > 0 ? (
                <div className="flex flex-col gap-2 border-t pt-3">
                    <h3 className="font-medium text-sm">
                        {detailCopy.suggestions.title}
                    </h3>
                    <SuggestionList
                        boardId={event.boardId}
                        boardsDictionary={boardsDictionary}
                        event={event}
                        {...actions.suggestions}
                    />
                </div>
            ) : null}
        </div>
    );
}

function CommentEventBody({
    event,
    links,
    boardsDictionary,
}: Pick<CardEventItemProps, "links" | "boardsDictionary"> & {
    event: Extract<CardEventViewDTO, { type: "comment" }>;
}) {
    if (event.markdown === "" && !event.delivery) {
        return null;
    }
    return (
        <div className="flex flex-col gap-1.5">
            {event.markdown === "" ? null : (
                <div className="max-w-[calc(70ch+1.5rem)] rounded-md border border-border bg-card px-3 py-2">
                    <SpecMarkdown content={event.markdown} links={links} />
                </div>
            )}
            {event.delivery ? (
                <CommentDeliveryBadge
                    delivery={event.delivery}
                    liveCommentCopy={
                        boardsDictionary.cardDetail.timeline.liveComment
                    }
                />
            ) : null}
        </div>
    );
}

function EventBody({
    event,
    links,
    pendingEventId,
    actions,
    boardsDictionary,
}: CardEventItemProps): ReactNode {
    const detailCopy = boardsDictionary.cardDetail;
    const timelineCopy = detailCopy.timeline;
    const preview = useContext(ArtifactPreviewContext);

    switch (event.type) {
        case "action":
            return (
                <ActionEventBody
                    boardsDictionary={boardsDictionary}
                    event={event}
                    timelineCopy={timelineCopy}
                />
            );
        case "reopened":
            return null;
        case "discarded":
            return (
                <p className="max-w-[70ch] whitespace-pre-wrap break-words text-sm">
                    {event.reason}
                </p>
            );
        case "update":
            return <SpecMarkdown content={event.markdown} links={links} />;
        case "comment":
            return (
                <CommentEventBody
                    boardsDictionary={boardsDictionary}
                    event={event}
                    links={links}
                />
            );
        case "report":
            return (
                <ReportEventBody
                    actions={actions}
                    boardsDictionary={boardsDictionary}
                    event={event}
                    links={links}
                />
            );
        case "question":
            return (
                <div className="flex flex-col gap-3">
                    {event.questions.map((question, index) => (
                        <ReadOnlyQuestion
                            index={index}
                            key={`${index}-${question.header}`}
                            question={question}
                            questionsCopy={detailCopy.questions}
                        />
                    ))}
                    <QuestionStatus
                        event={event}
                        pendingEventId={pendingEventId}
                        timelineCopy={timelineCopy}
                    />
                </div>
            );
        case "answer":
            return (
                <dl className="flex max-w-[70ch] flex-col gap-2 text-sm">
                    {event.answers.map((answer, index) => (
                        <div
                            className="flex flex-col gap-0.5"
                            key={`${index}-${answer.header}`}
                        >
                            <dt className="text-muted-foreground">
                                {index + 1}. {answer.question}
                            </dt>
                            <dd className="whitespace-pre-wrap break-words">
                                {answer.choice.kind === "option"
                                    ? answer.choice.label
                                    : `${timelineCopy.answerText}: ${answer.choice.text}`}
                            </dd>
                        </div>
                    ))}
                </dl>
            );
        default: {
            if (event.artifact.kind === "image") {
                const imagesCopy = detailCopy.artifacts.images;
                const name =
                    event.artifact.label ??
                    fillMessage(imagesCopy.untitled, {
                        stage: event.stageKey ?? "",
                    });
                const content = (
                    <>
                        <ImageIcon
                            aria-hidden
                            className="size-3.5 shrink-0 text-muted-foreground"
                        />
                        <span className="min-w-0 truncate">{name}</span>
                        {event.artifact.expiredAt !== null && (
                            <span className="shrink-0 text-muted-foreground">
                                {imagesCopy.expired}
                            </span>
                        )}
                    </>
                );
                const chipClassName =
                    "flex w-fit max-w-full items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-sm";
                return event.artifact.previewUrl === null ? (
                    <span className={chipClassName}>{content}</span>
                ) : (
                    <a
                        aria-label={fillMessage(imagesCopy.open, {
                            label: name,
                        })}
                        className={cn(
                            chipClassName,
                            "transition-colors hover:bg-accent"
                        )}
                        href={event.artifact.previewUrl}
                        rel="noreferrer noopener"
                        target="_blank"
                    >
                        {content}
                    </a>
                );
            }
            const { path, commitSha } = event.artifact;
            const chipClassName =
                "flex w-fit max-w-full items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-left text-sm transition-colors hover:bg-accent";
            const chip = (
                <>
                    <FileText
                        aria-hidden
                        className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span
                        className="break-all font-mono text-xs"
                        translate="no"
                    >
                        {path}
                    </span>
                    <span
                        className="font-mono text-muted-foreground text-xs tabular-nums"
                        translate="no"
                    >
                        {shortSha(commitSha)}
                    </span>
                </>
            );
            if (preview !== null && artifactPreviewKindOf(path) !== null) {
                return (
                    <button
                        aria-label={fillMessage(
                            detailCopy.artifacts.openPreview,
                            { path }
                        )}
                        className={chipClassName}
                        onClick={() =>
                            preview.open({ eventId: event.id, path: null })
                        }
                        type="button"
                    >
                        {chip}
                    </button>
                );
            }
            return (
                <a
                    aria-label={fillMessage(detailCopy.artifacts.openOnGithub, {
                        path,
                    })}
                    className={chipClassName}
                    href={githubFileUrl(
                        links.owner,
                        links.name,
                        commitSha,
                        path
                    )}
                    rel="noreferrer noopener"
                    target="_blank"
                >
                    {chip}
                </a>
            );
        }
    }
}

export function CardEventItem({
    event,
    links,
    pendingEventId,
    actions,
    boardsDictionary,
}: CardEventItemProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const [isEditing, setIsEditing] = useState(false);
    const timelineCopy = boardsDictionary.cardDetail.timeline;
    const canEdit =
        event.type === "comment" && event.isOwn && actions.canEditComments;

    return (
        <li
            className="relative grid min-w-0 scroll-mt-24 grid-cols-[0.6875rem_minmax(0,1fr)] gap-x-3"
            id={eventAnchorId(event.id)}
        >
            <span
                aria-hidden
                className={cn(
                    "mt-[0.3125rem] size-2.5 justify-self-center rounded-full ring-4 ring-background",
                    dotTone(event, pendingEventId)
                )}
            />
            <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex min-h-5 min-w-0 items-center gap-2">
                    <p className="min-w-0 flex-1 break-words text-muted-foreground text-xs">
                        <span className="sr-only">
                            {timelineCopy.types[event.type]}:{" "}
                        </span>
                        <span className="font-medium text-foreground">
                            {headline(event, timelineCopy)}
                        </span>
                        {" · "}
                        <time
                            className="tabular-nums"
                            dateTime={event.createdAt}
                        >
                            {formatDateTime(event.createdAt)}
                        </time>
                        {event.type === "comment" && event.editedAt
                            ? ` ${timelineCopy.edited}`
                            : null}
                    </p>
                    {canEdit && !isEditing ? (
                        <ActionsMenu
                            className="-my-1"
                            deleteLabels={{
                                action: timelineCopy.delete,
                                confirmTitle: timelineCopy.deleteTitle,
                                confirmDescription:
                                    event.type === "comment" &&
                                    event.attachments.length > 0
                                        ? timelineCopy.deleteBodyWithImages
                                        : timelineCopy.deleteBody,
                            }}
                            onDelete={() => actions.onDeleteComment(event.id)}
                            onEdit={() => setIsEditing(true)}
                            triggerLabel={timelineCopy.commentActions}
                        />
                    ) : null}
                </div>
                {isEditing && event.type === "comment" ? (
                    <CommentEditor
                        event={event}
                        onCancel={() => setIsEditing(false)}
                        onSave={(markdown) =>
                            actions.onEditComment(event.id, markdown)
                        }
                        timelineCopy={timelineCopy}
                    />
                ) : (
                    <EventBody
                        actions={actions}
                        boardsDictionary={boardsDictionary}
                        event={event}
                        links={links}
                        pendingEventId={pendingEventId}
                    />
                )}
                {event.type === "comment" && event.attachments.length > 0 ? (
                    <CommentAttachments
                        boardsDictionary={boardsDictionary}
                        event={event}
                    />
                ) : null}
            </div>
        </li>
    );
}
