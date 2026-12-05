import {
    type AgentAnsweredQuestion,
    type AgentArtifactRef,
    type AgentCardRequest,
    type AgentCardView,
    displayCardState,
    failedChecks,
} from "@repo/kanban-contract";
import { specBody } from "@repo/kanban-contract/spec-frontmatter";
import type { BoardDTO, CardEventDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";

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
export function agentRequestOf(card: CardRecord): AgentCardRequest | null {
    if (card.request === null) {
        return null;
    }
    const { text, attachments, requestedBy, requestedAt, proposal } =
        card.request;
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
    };
}

export async function buildAgentCardView(input: {
    run: RunRecord;
    board: BoardDTO;
    card: CardRecord;
}): Promise<AgentCardView> {
    const { run, board, card } = input;
    const specRef = card.spec.ref ?? board.config.baseBranch;
    const [spec, events] = await Promise.all([
        readSpec(board, card, specRef, run.id),
        cardEventRepository.listByCard(card.id),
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
        },
        run: {
            id: run.id,
            stageKey: run.stageKey,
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
            baseBranch: board.config.baseBranch,
        },
        spec: {
            path: card.spec.path,
            ref: specRef,
            ...spec,
        },
        request: agentRequestOf(card),
        pendingAsk: card.pendingAsk,
        answers: answeredQuestionsOf(events),
        artifacts: artifactsOf(events),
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
