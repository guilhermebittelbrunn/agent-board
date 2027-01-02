import {
    type AgentAnsweredQuestion,
    type AgentArtifactRef,
    type AgentCardFeedback,
    type AgentCardRequest,
    type AgentCardView,
    type AgentFeedbackItem,
    canTriggerStages,
    cycleGateOf,
    displayCardState,
    failedChecks,
    type RunTrigger,
} from "@repo/kanban-contract";
import { specBody } from "@repo/kanban-contract/spec-frontmatter";
import type { BoardDTO, CardEventDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import { liveSplitDependencies } from "@/(shared)/lib/split-dependencies";
import type { BoardMemberRecord } from "@/(shared)/mappers/board-member.mapper";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";

type SpecRead = { sha: string | null; content: string | null };

const UNREAD_SPEC: SpecRead = { sha: null, content: null };

/**
 * The agent has the repository checked out and can read the spec from there, so a GitHub
 * that is not configured or fails leaves the content empty instead of failing the call.
 */
async function readSpec(
    board: BoardDTO,
    card: CardRecord,
    ref: string,
    runId: string
): Promise<SpecRead> {
    const client = getGithubClient();
    if (client === null) {
        logEvent("agent", "spec_unavailable", { runId, reason: "no_client" });
        return UNREAD_SPEC;
    }
    try {
        const file = await client.readFile(
            board.repository,
            card.spec.path,
            ref
        );
        return file
            ? { sha: file.sha, content: specBody(file.content) }
            : UNREAD_SPEC;
    } catch (error) {
        logEvent("agent", "spec_unavailable", {
            runId,
            reason: error instanceof Error ? error.name : "unknown",
        });
        return UNREAD_SPEC;
    }
}

export function answeredQuestionsOf(
    events: CardEventDTO[]
): AgentAnsweredQuestion[] {
    return events.flatMap((event) =>
        event.type === "answer"
            ? [
                  {
                      questionEventId: event.questionEventId,
                      stageKey: event.stageKey,
                      answeredAt: event.createdAt,
                      answers: event.answers,
                  },
              ]
            : []
    );
}

/** Committed files only: an uploaded picture has no path in the repository to hand back. */
export function artifactsOf(events: CardEventDTO[]): AgentArtifactRef[] {
    return events.flatMap((event) =>
        event.type === "artifact" && event.artifact.kind === "file"
            ? [
                  {
                      stageKey: event.stageKey,
                      path: event.artifact.path,
                      commitSha: event.artifact.commitSha,
                      createdAt: event.createdAt,
                  },
              ]
            : []
    );
}

/** The request as the agent sees it: who asked, never where the files sit in the bucket. */
export function agentRequestOf(
    card: CardRecord,
    splitDependencies: { slug: string; title: string }[] = []
): AgentCardRequest | null {
    if (card.request === null) {
        return null;
    }
    const { text, attachments, requestedBy, requestedAt, proposal, followup } =
        card.request;
    const split = card.request.split ?? null;
    return {
        text,
        attachments: attachments.map(({ id, name, contentType, size }) => ({
            id,
            name,
            contentType,
            size,
        })),
        requestedBy: { login: requestedBy.login },
        requestedAt,
        proposal,
        followup:
            followup === null
                ? null
                : {
                      cardSlug: followup.cardSlug,
                      cardTitle: followup.cardTitle,
                  },
        split:
            split === null ? null : { ...split, dependsOn: splitDependencies },
    };
}

type FeedbackRun = Pick<
    RunRecord,
    | "id"
    | "stageKey"
    | "trigger"
    | "executor"
    | "queuedAt"
    | "claimedAt"
    | "startedAt"
    | "finishedAt"
    | "runnerFinishedAt"
    | "sessionId"
>;

const CONTINUES_PREVIOUS: ReadonlySet<RunTrigger> = new Set([
    "retry",
    "answer",
    "usage_limit",
    "continue",
]);

export const feedbackItemOf = (
    event: Extract<CardEventDTO, { type: "comment" }>
): AgentFeedbackItem => ({
    eventId: event.id,
    stageKey: event.stageKey,
    author: {
        login:
            event.author.kind === "person"
                ? event.author.login
                : event.author.name,
    },
    at: event.createdAt,
    text: event.markdown,
    attachments: event.attachments
        .filter((attachment) => attachment.expiredAt === null)
        .map(({ id, name, contentType, size }) => ({
            id,
            name,
            contentType,
            size,
        })),
});

/** A comment whose only content was pictures that expired has nothing left to tell. */
const carriesContent = (item: AgentFeedbackItem) =>
    item.text !== "" || item.attachments.length > 0;

const isComment = (
    event: CardEventDTO
): event is Extract<CardEventDTO, { type: "comment" }> =>
    event.type === "comment";

/**
 * A run the board creates to carry an earlier one on (retry, answer, the wait for the usage
 * limit, continue) starts a new session of the same stage, so it still carries the request
 * that started that run.
 */
function originOf(current: FeedbackRun, earlier: FeedbackRun[]): FeedbackRun {
    let origin = current;
    for (let index = earlier.length - 1; index >= 0; index--) {
        if (!CONTINUES_PREVIOUS.has(origin.trigger)) {
            break;
        }
        const candidate = earlier[index];
        if (candidate.stageKey === origin.stageKey) {
            origin = candidate;
        }
    }
    return origin;
}

/** A run stopped in the queue, or that failed before its session opened, read no comment. */
const openedSession = (run: FeedbackRun): boolean =>
    run.executor === "local"
        ? run.claimedAt !== null &&
          (run.sessionId !== null || run.runnerFinishedAt === null)
        : run.startedAt !== null;

const lastFinishedAt = (runs: FeedbackRun[]): string | null =>
    runs.reduce<string | null>(
        (latest, run) =>
            run.finishedAt !== null &&
            (latest === null || run.finishedAt > latest)
                ? run.finishedAt
                : latest,
        null
    );

/**
 * Who may steer a run through card comments: the active members whose effective role can
 * trigger a stage. A viewer can comment, but cannot start, answer or ask for a run either.
 */
export function steerersOf(members: BoardMemberRecord[]): ReadonlySet<string> {
    return new Set(
        members
            .filter(
                (member) =>
                    member.status === "active" &&
                    member.deletedAt === null &&
                    canTriggerStages(member.effectiveRole)
            )
            .flatMap((member) => (member.userId ? [member.userId] : []))
    );
}

const writtenBySteerer = (
    event: Extract<CardEventDTO, { type: "comment" }>,
    steerers: ReadonlySet<string>
) => event.author.kind === "person" && steerers.has(event.author.userId);

export function feedbackOf(input: {
    run: FeedbackRun;
    runs: FeedbackRun[];
    events: CardEventDTO[];
    steerers: ReadonlySet<string>;
}): AgentCardFeedback {
    const queuedBefore = (run: FeedbackRun, other: FeedbackRun) =>
        other.id !== run.id &&
        (other.queuedAt < run.queuedAt ||
            (other.queuedAt === run.queuedAt && other.id < run.id));
    const earlier = input.runs.filter((other) =>
        queuedBefore(input.run, other)
    );
    const origin = originOf(input.run, earlier);
    const comments = input.events.filter(isComment);
    const requested = comments.find((event) => event.runId === origin.id);
    const request = requested && feedbackItemOf(requested);

    const earlierOfOrigin = input.runs.filter((other) =>
        queuedBefore(origin, other)
    );
    const since =
        lastFinishedAt(
            earlierOfOrigin.filter(
                (other) => other.stageKey === origin.stageKey
            )
        ) ?? lastFinishedAt(earlierOfOrigin);

    const previous = earlierOfOrigin.filter(openedSession).at(-1);
    const previousStart = previous?.claimedAt ?? previous?.startedAt ?? null;
    // Written while the previous run was going and never taken by its session: that run did
    // not read it, although it is older than the window.
    const missedByPrevious = (
        event: Extract<CardEventDTO, { type: "comment" }>
    ) =>
        previousStart !== null &&
        event.createdAt > previousStart &&
        event.delivery?.status !== "delivered";

    return {
        request: request && carriesContent(request) ? request : null,
        comments: comments
            .filter(
                (event) =>
                    event.runId === null &&
                    (since === null ||
                        event.createdAt > since ||
                        missedByPrevious(event)) &&
                    writtenBySteerer(event, input.steerers)
            )
            .map(feedbackItemOf)
            .filter(carriesContent),
        since,
    };
}

/** The failed check a fix session of a cycle has to look at: it ran on the runner, not on GitHub. */
async function cycleGateOfRun(
    run: RunRecord,
    board: BoardDTO,
    slug: string
): Promise<AgentCardView["cycleGate"]> {
    const gate = cycleGateOf(board.config);
    if (run.trigger !== "cycle_gate" || gate.kind !== "on") {
        return null;
    }
    const cycle = await runRepository.findCycleOfRun(run.cycleId ?? "");
    const output = cycle?.items.find((item) => item.slug === slug)?.integration
        ?.error;
    return { command: gate.verify.command, output: output ?? "" };
}

export async function buildAgentCardView(input: {
    run: RunRecord;
    board: BoardDTO;
    card: CardRecord;
}): Promise<AgentCardView> {
    const { run, board, card } = input;
    const specRef = card.spec.ref ?? board.config.baseBranch;
    const [spec, events, runs, members, splitDependencies] = await Promise.all([
        readSpec(board, card, specRef, run.id),
        cardEventRepository.listByCard(card.id),
        runRepository.listByCard(card.id),
        boardMemberRepository.listByBoard(board.id),
        liveSplitDependencies(card),
    ]);
    return {
        card: {
            id: card.id,
            boardId: card.boardId,
            slug: card.slug,
            title: card.title,
            lane: card.lane,
            stageKey: card.stageKey,
            state: displayCardState(card),
            reworkLoops: card.reworkLoops,
            branch: card.branch,
            origin: card.origin,
            specApproval:
                card.specApproval === null
                    ? null
                    : {
                          login: card.specApproval.login,
                          at: card.specApproval.at,
                          sha: card.specApproval.sha,
                      },
            cycleId: run.cycleId,
            discard:
                card.discard === null
                    ? null
                    : {
                          reason: card.discard.reason,
                          stageKey: card.discard.stageKey,
                          by: card.discard.by.kind,
                          pending: card.discard.pending,
                      },
        },
        run: {
            id: run.id,
            stageKey: run.stageKey,
            trigger: run.trigger,
            command: run.command,
            model: run.model,
            effort: run.effort,
            maxTurns: run.maxTurns,
            branch: run.branch,
            deadlineAt: run.deadlineAt,
        },
        repository: {
            owner: board.repository.owner,
            name: board.repository.name,
            baseBranch: run.workBase ?? board.config.baseBranch,
            configBranch: board.config.baseBranch,
        },
        spec: {
            path: card.spec.path,
            ref: specRef,
            ...spec,
        },
        request: agentRequestOf(card, splitDependencies),
        pendingAsk: card.pendingAsk,
        cycleGate: await cycleGateOfRun(run, board, card.slug),
        answers: answeredQuestionsOf(events),
        artifacts: artifactsOf(events),
        feedback: feedbackOf({
            run,
            runs,
            events,
            steerers: steerersOf(members),
        }),
        pullRequest:
            card.pullRequest === null
                ? null
                : {
                      number: card.pullRequest.number,
                      url: card.pullRequest.url,
                      draft: card.pullRequest.draft,
                      state: card.pullRequest.state,
                      headSha: card.pullRequest.headSha,
                      failedChecks: failedChecks(
                          card.pullRequest.checks,
                          card.pullRequest.headSha
                      ).map(
                          ({
                              app,
                              name,
                              conclusion,
                              headSha,
                              source,
                              description,
                          }) => ({
                              app,
                              name,
                              conclusion,
                              headSha,
                              source: source ?? "suite",
                              description: description ?? null,
                          })
                      ),
                  },
    };
}
