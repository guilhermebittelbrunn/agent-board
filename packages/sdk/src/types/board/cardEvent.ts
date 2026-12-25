import type {
    Answer,
    ArtifactImageType,
    ArtifactPreviewKind,
    AttachmentLink,
    CardAction,
    CardEventAuthor,
    CardLane,
    CardReopenTarget,
    CommentDelivery,
    MarkInfraPendingInput,
    Question,
    RequestedExecutor,
    ResolvedAnswer,
    RunModelChoice,
    StageDecision,
    StageOutcome,
    StageSuggestion,
    StageVerificationReport,
    SuggestionStatus,
    SuggestionTargetInput,
    UnpushedWork,
} from "@repo/kanban-contract";
import type { CardDTO } from "./card";
import type { CycleDecisionReviewDTO } from "./cycle";
import type { RunDTO } from "./run";

export type CommentAttachmentDTO = {
    id: string;
    name: string;
    contentType: ArtifactImageType;
    size: number;
    /** Signed on the way out; `null` when expired or when the bucket could not sign. */
    previewUrl: string | null;
    expiredAt: string | null;
};

type CardEventBase = {
    id: string;
    boardId: string;
    cardId: string;
    /** `null` when the card sat in Tasks or Done at the time; `lane` says which. */
    stageKey: string | null;
    lane: CardLane;
    author: CardEventAuthor;
    runId: string | null;
    createdAt: string;
    updatedAt: string;
};

/** A committed file of the repository, linked by path and commit. */
export type CardFileArtifactDTO = {
    kind: "file";
    path: string;
    commitSha: string;
    /** What the stage said the file holds, as plain text; `null` when it sent none. */
    summary: string | null;
};

/** A picture uploaded by the stage; `previewUrl` is a short-lived link, `null` when it could not be signed or the picture expired. */
export type CardImageArtifactDTO = {
    kind: "image";
    contentType: ArtifactImageType;
    label: string | null;
    previewUrl: string | null;
    /** When the board deleted the picture from storage; `null` while it is kept. */
    expiredAt: string | null;
};

/** A committed file read at the commit its artifact event recorded. */
export type CardArtifactContentDTO = {
    eventId: string;
    /** The path read: the event's own, or the one a relative link pointed to. */
    path: string;
    commitSha: string;
    /** When the stage attached the artifact. */
    attachedAt: string;
    kind: ArtifactPreviewKind;
    size: number;
    content: string;
};

/** `path` opens another file of the repository at the same commit. */
export type CardArtifactContentQuery = { path?: string };

export type CardArtifactDTO = CardFileArtifactDTO | CardImageArtifactDTO;

export type InfraPendingDoneDTO = { byLogin: string; at: string };

export type SuggestionStateDTO = {
    status: SuggestionStatus;
    byLogin: string;
    at: string;
    /** The draft the suggestion became; `null` while it is created and on a dismissed one. */
    draftSlug: string | null;
};

export type CardEventDTO =
    | (CardEventBase & { type: "update"; markdown: string })
    | (CardEventBase & {
          type: "question";
          questions: Question[];
          answeredByEventId: string | null;
      })
    | (CardEventBase & {
          type: "answer";
          questionEventId: string;
          answers: ResolvedAnswer[];
      })
    | (CardEventBase & {
          type: "artifact";
          artifact: CardArtifactDTO;
      })
    | (CardEventBase & {
          type: "report";
          markdown: string;
          outcome: StageOutcome;
          /** What the runner found missing from the remote branch as the stage closed; `null` when it found nothing or did not check. */
          unpushedWork: UnpushedWork | null;
          /** What the agent decided without asking; empty outside a cycle. */
          decisions: StageDecision[];
          /** Infrastructure work the agent noted outside the code. */
          infraPending: string[];
          /** Who marked each infrastructure item as done, by its index; an absent index is open. */
          infraPendingDone: Record<number, InfraPendingDoneDTO>;
          /** A person's review of each decision, by its index. */
          decisionReviews: Record<number, CycleDecisionReviewDTO>;
          /** Tasks the agent recommended outside the stage's scope. */
          suggestions: StageSuggestion[];
          /** What a person chose for each suggestion, by its index; an absent index is pending. */
          suggestionStates: Record<number, SuggestionStateDTO>;
          /** What the runner measured, apart from the agent's text; `null` when the stage has no `verify`. */
          verification: StageVerificationReport | null;
      })
    | (CardEventBase & {
          type: "comment";
          markdown: string;
          editedAt: string | null;
          attachments: CommentAttachmentDTO[];
          /** `null` on a comment that was only published. */
          delivery: CommentDelivery | null;
      })
    | (CardEventBase & {
          type: "action";
          action: CardAction;
          /** The executor the person asked for when triggering; `null` in automatic mode and on other actions. */
          requestedExecutor: Exclude<RequestedExecutor, "auto"> | null;
          /** The model and effort the person picked when they differ from the stage; `null` otherwise. */
          modelOverride: RunModelChoice | null;
          /** The infrastructure item a mark or reopen refers to; `null` on other actions. */
          infraPendingText: string | null;
          /** The suggestion a draft or dismiss refers to; `null` on other actions. */
          suggestion: { title: string; draftSlug: string | null } | null;
      })
    | (CardEventBase & {
          type: "discarded";
          reason: string;
          /** The record stage the discard went through; `null` when the card went straight to Discarded. */
          via: string | null;
      })
    | (CardEventBase & { type: "reopened"; target: CardReopenTarget });

/** An event as the person reading the timeline sees it: `isOwn` marks their own comments. */
export type CardEventViewDTO = CardEventDTO & { isOwn: boolean };

export type MarkInfraPendingRequest = MarkInfraPendingInput;

export type SuggestionTargetRequest = SuggestionTargetInput;

export type CardCommentRequest = { markdown: string };
/** `liveRunId` also offers the comment to the session of that run. */
export type CreateCardCommentRequest = CardCommentRequest & {
    attachments?: AttachmentLink[];
    liveRunId?: string;
};

export type AnswerQuestionsRequest = {
    questionEventId: string;
    answers: Answer[];
};

export type DraftSuggestionResultDTO = {
    event: CardEventViewDTO;
    card: CardDTO;
    run: RunDTO | null;
};

export type AnswerQuestionsResultDTO = {
    event: CardEventViewDTO;
    card: CardDTO;
};
