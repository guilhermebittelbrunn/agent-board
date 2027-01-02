import type { StageConfig } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { CardPendingAsk, ResolvedAnswer } from "./cardEvent";
import type { CardState } from "./cardState";
import type { DiscoveryFocus, DiscoverySource } from "./discovery";
import type { PullRequestCheck, PullRequestState } from "./pullRequest";
import type { RequestSplitOrigin } from "./requestSplit";
import type { RunTrigger } from "./run";
import type { AttachmentType } from "./specAuthoring";

/** A person's answers to one `ask`, paired with the question event they close. */
export type AgentAnsweredQuestion = {
    questionEventId: string;
    stageKey: string | null;
    answeredAt: string;
    answers: ResolvedAnswer[];
};

export type AgentArtifactRef = {
    stageKey: string | null;
    path: string;
    commitSha: string;
    createdAt: string;
};

export type CardOrigin = "repository" | "board";

export type AgentAttachmentRef = {
    id: string;
    name: string;
    contentType: AttachmentType;
    size: number;
};

/** The free-text request a person wrote on the board, with the files attached to it. */
export type AgentCardRequest = {
    text: string;
    attachments: AgentAttachmentRef[];
    requestedBy: { login: string };
    requestedAt: string;
    proposal: AgentCardProposal | null;
    /** Set when the draft was born from a suggestion in another card's stage report. */
    followup: { cardSlug: string; cardTitle: string } | null;
    /** Set when the draft is one part of a split request. */
    split: RequestSplitOrigin | null;
};

/** Set when the draft was born from an accepted discovery proposal. */
export type AgentCardProposal = {
    discoveryId: string;
    proposalId: string;
    /** `true`: ask at least one round of questions before writing the spec. */
    refine: boolean;
};

/** What `get_attachment` answers: the file itself, base64-encoded. */
export type AgentAttachmentContent = AgentAttachmentRef & { base64: string };

/** A text a person wrote on the card, handed to the agent as data. */
export type AgentFeedbackItem = {
    eventId: string;
    stageKey: string | null;
    author: { login: string };
    at: string;
    /** Empty when the person sent only pictures. */
    text: string;
    /** Pictures sent with the text, read one at a time with `get_attachment`. */
    attachments: AgentAttachmentRef[];
};

export type AgentCardFeedback = {
    /** What the person who started this run (or the run it continues) asked for. */
    request: AgentFeedbackItem | null;
    /**
     * Card comments written after `since`, oldest first, by active members whose effective role
     * can trigger a stage; a viewer's comment stays out.
     */
    comments: AgentFeedbackItem[];
    /**
     * When the previous run of this stage ended (counted from the run a retry or an answer
     * continues), else the previous run of any stage; `null` when no earlier run bounds the window.
     */
    since: string | null;
};

/** What `get_card` answers: named fields only, never instructions assembled by the board. */
export type AgentCardView = {
    card: {
        id: string;
        boardId: string;
        slug: string;
        title: string;
        lane: CardLane;
        stageKey: string | null;
        state: CardState;
        reworkLoops: number;
        branch: string | null;
        origin: CardOrigin;
        /** Who approved the spec on the board; the file may still read as the approvable status. */
        specApproval: { login: string; at: string; sha: string } | null;
        /** Set while the card runs inside a cycle, where `ask` is refused. */
        cycleId: string | null;
        /** Why the card is being discarded; set on the run of the `discard.via` stage. */
        discard: {
            reason: string;
            stageKey: string | null;
            by: "agent" | "person";
            pending: boolean;
        } | null;
    };
    run: {
        id: string;
        stageKey: string;
        trigger: RunTrigger;
        command: string;
        model: StageConfig["model"];
        effort: StageConfig["effort"];
        maxTurns: number;
        branch: string;
        deadlineAt: string | null;
    };
    /** `baseBranch` is the one the card works against; `configBranch` holds the board's configuration. */
    repository: {
        owner: string;
        name: string;
        baseBranch: string;
        configBranch?: string;
    };
    /** `content` and `sha` are `null` when the board could not read the file from GitHub. */
    spec: {
        path: string;
        ref: string;
        sha: string | null;
        content: string | null;
    };
    /** The request typed on the board for a card born there; `null` for a card synced from the repository. */
    request: AgentCardRequest | null;
    /** Set on a run that fixes a task whose checks failed on top of the cycle branch. */
    cycleGate?: { command: string; output: string } | null;
    pendingAsk: CardPendingAsk | null;
    answers: AgentAnsweredQuestion[];
    artifacts: AgentArtifactRef[];
    feedback: AgentCardFeedback;
    /** The pull request the board opened for the card, `null` before the pull request stage. */
    pullRequest: {
        number: number;
        url: string;
        draft: boolean;
        state: PullRequestState;
        headSha: string | null;
        /** Suites of the current head that failed; logs stay on GitHub. */
        failedChecks: Pick<
            PullRequestCheck,
            "app" | "name" | "conclusion" | "headSha"
        >[];
    } | null;
};

export type AgentEventResult = { eventId: string };

/** `ignored` is `true` when the run had already ended, so the call changed nothing. */
export type AgentCompleteResult = { ignored: boolean };

/** What `get_discovery` answers: the parameters of the search and what the board already decided. */
export type AgentDiscoveryView = {
    discovery: {
        id: string;
        sources: DiscoverySource[];
        focus: DiscoveryFocus;
        context: string;
        count: number;
        webSearch: boolean;
    };
    run: {
        id: string;
        command: string;
        model: StageConfig["model"];
        effort: StageConfig["effort"];
        maxTurns: number;
        deadlineAt: string | null;
    };
    repository: { owner: string; name: string; baseBranch: string };
    /** Proposals this discovery already received. */
    proposed: { slug: string; title: string }[];
    /** Proposals accepted or discarded anywhere in the board; none of them may come back. */
    decided: {
        slug: string;
        title: string;
        status: "accepted" | "discarded";
        reason: string | null;
    }[];
};

export type AgentProposeResult = { proposalId: string; remaining: number };
