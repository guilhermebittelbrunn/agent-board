import type { StartOnReleaseInput } from "@repo/kanban-contract";
import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    AnswerQuestionsRequest,
    AnswerQuestionsResultDTO,
    CardArtifactContentDTO,
    CardArtifactContentQuery,
    CardBranchChangesDTO,
    CardChangesDTO,
    CardCommentRequest,
    CardDTO,
    CardEventViewDTO,
    CardIfChangedDTO,
    CardListCursor,
    CardListMeta,
    CardRunDTO,
    CardSpecContentDTO,
    CardSyncResultDTO,
    CreateCardCommentRequest,
    CreateSplitDraftsRequest,
    DiscardCardRequest,
    DraftSuggestionResultDTO,
    MarkInfraPendingRequest,
    MoveCardRequest,
    PullRequestActionRequest,
    ReopenCardRequest,
    ReorderCardsRequest,
    RevertDeliveryRequest,
    RunSessionDTO,
    SplitDraftsResultDTO,
    SuggestionTargetRequest,
    TriggerStageRequest,
    TriggerStageResultDTO,
} from "../../types";

const cardsPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/cards`;

const cardPath = (boardId: string, slug: string) =>
    `${cardsPath(boardId)}/${encodeURIComponent(slug)}`;

export default class BoardCardActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async list(boardId: string): Promise<CardDTO[]> {
        const { data } = await this.client.request<Response<CardDTO[]>>({
            url: cardsPath(boardId),
            method: "GET",
        });

        return data.data;
    }

    /** Without a cursor (or with a board that has no revision yet) the API sends every live card. */
    async listChanges(
        boardId: string,
        cursor: CardListCursor | null
    ): Promise<CardChangesDTO> {
        const { data } = await this.client.request<{
            data: CardDTO[];
            meta: CardListMeta;
        }>({
            url: cardsPath(boardId),
            method: "GET",
            params:
                cursor?.revision == null
                    ? {}
                    : { revision: cursor.revision, since: cursor.since },
        });

        return { cards: data.data, meta: data.meta };
    }

    async findBySlugIfChanged(
        boardId: string,
        slug: string,
        revision: number | null
    ): Promise<CardIfChangedDTO> {
        const { data } = await this.client.request<{
            data: CardDTO | null;
            meta: { revision: number | null; unchanged: boolean };
        }>({
            url: cardPath(boardId, slug),
            method: "GET",
            params: revision === null ? {} : { revision },
        });

        return {
            card: data.meta.unchanged ? null : data.data,
            revision: data.meta.revision,
        };
    }

    async findBySlug(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: cardPath(boardId, slug),
            method: "GET",
        });

        return data.data;
    }

    async findSpec(boardId: string, slug: string): Promise<CardSpecContentDTO> {
        const { data } = await this.client.request<
            Response<CardSpecContentDTO>
        >({
            url: `${cardPath(boardId, slug)}/spec`,
            method: "GET",
        });

        return data.data;
    }

    async findBranchChanges(
        boardId: string,
        slug: string
    ): Promise<CardBranchChangesDTO> {
        const { data } = await this.client.request<
            Response<CardBranchChangesDTO>
        >({
            url: `${cardPath(boardId, slug)}/branch-changes`,
            method: "GET",
        });

        return data.data;
    }

    async findArtifact(
        boardId: string,
        slug: string,
        eventId: string,
        query: CardArtifactContentQuery = {}
    ): Promise<CardArtifactContentDTO> {
        const { data } = await this.client.request<
            Response<CardArtifactContentDTO>
        >({
            url: `${cardPath(boardId, slug)}/artifacts/${encodeURIComponent(eventId)}`,
            method: "GET",
            params: query.path ? { path: query.path } : {},
        });

        return data.data;
    }

    async sync(boardId: string): Promise<CardSyncResultDTO> {
        const { data } = await this.client.request<Response<CardSyncResultDTO>>(
            {
                url: `${cardsPath(boardId)}/sync`,
                method: "POST",
            }
        );

        return data.data;
    }

    async reorder(
        boardId: string,
        body: ReorderCardsRequest
    ): Promise<CardDTO[]> {
        const { data } = await this.client.request<Response<CardDTO[]>>({
            url: `${cardsPath(boardId)}/order`,
            method: "PUT",
            data: body,
        });

        return data.data;
    }

    async move(
        boardId: string,
        slug: string,
        body: MoveCardRequest
    ): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/move`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async listEvents(
        boardId: string,
        slug: string
    ): Promise<CardEventViewDTO[]> {
        const { data } = await this.client.request<
            Response<CardEventViewDTO[]>
        >({
            url: `${cardPath(boardId, slug)}/events`,
            method: "GET",
        });

        return data.data;
    }

    async listRuns(boardId: string, slug: string): Promise<CardRunDTO[]> {
        const { data } = await this.client.request<Response<CardRunDTO[]>>({
            url: `${cardPath(boardId, slug)}/runs`,
            method: "GET",
        });

        return data.data;
    }

    async findRunSession(
        boardId: string,
        slug: string,
        runId: string
    ): Promise<RunSessionDTO> {
        const { data } = await this.client.request<Response<RunSessionDTO>>({
            url: `${cardPath(boardId, slug)}/runs/${encodeURIComponent(runId)}/session`,
            method: "GET",
        });

        return data.data;
    }

    async comment(
        boardId: string,
        slug: string,
        body: CreateCardCommentRequest
    ): Promise<CardEventViewDTO> {
        const { data } = await this.client.request<Response<CardEventViewDTO>>({
            url: `${cardPath(boardId, slug)}/comments`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async editComment(
        boardId: string,
        slug: string,
        eventId: string,
        body: CardCommentRequest
    ): Promise<CardEventViewDTO> {
        const { data } = await this.client.request<Response<CardEventViewDTO>>({
            url: `${cardPath(boardId, slug)}/events/${encodeURIComponent(eventId)}`,
            method: "PATCH",
            data: body,
        });

        return data.data;
    }

    async deleteComment(
        boardId: string,
        slug: string,
        eventId: string
    ): Promise<void> {
        await this.client.request({
            url: `${cardPath(boardId, slug)}/events/${encodeURIComponent(eventId)}`,
            method: "DELETE",
        });
    }

    async answer(
        boardId: string,
        slug: string,
        body: AnswerQuestionsRequest
    ): Promise<AnswerQuestionsResultDTO> {
        const { data } = await this.client.request<
            Response<AnswerQuestionsResultDTO>
        >({
            url: `${cardPath(boardId, slug)}/answers`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async setStartOnRelease(
        boardId: string,
        slug: string,
        body: StartOnReleaseInput
    ): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/start-on-release`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async markInfraPending(
        boardId: string,
        slug: string,
        body: MarkInfraPendingRequest
    ): Promise<CardEventViewDTO> {
        const { data } = await this.client.request<Response<CardEventViewDTO>>({
            url: `${cardPath(boardId, slug)}/infra-pending`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async draftSuggestion(
        boardId: string,
        slug: string,
        body: SuggestionTargetRequest
    ): Promise<DraftSuggestionResultDTO> {
        const { data } = await this.client.request<
            Response<DraftSuggestionResultDTO>
        >({
            url: `${cardPath(boardId, slug)}/suggestions/draft`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async dismissSuggestion(
        boardId: string,
        slug: string,
        body: SuggestionTargetRequest
    ): Promise<CardEventViewDTO> {
        const { data } = await this.client.request<Response<CardEventViewDTO>>({
            url: `${cardPath(boardId, slug)}/suggestions/dismiss`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async trigger(
        boardId: string,
        slug: string,
        body: TriggerStageRequest
    ): Promise<TriggerStageResultDTO> {
        const { data } = await this.client.request<
            Response<TriggerStageResultDTO>
        >({
            url: `${cardPath(boardId, slug)}/runs`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async stop(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/stop`,
            method: "POST",
        });

        return data.data;
    }

    async discard(
        boardId: string,
        slug: string,
        body: DiscardCardRequest
    ): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/discard`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async reopen(
        boardId: string,
        slug: string,
        body: ReopenCardRequest
    ): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/reopen`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async runNow(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/run-now`,
            method: "POST",
        });

        return data.data;
    }

    /** Continues the stage that hit the turn limit, on the runner that kept its session. */
    async continueStage(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/continue`,
            method: "POST",
        });

        return data.data;
    }

    /** Opens (or adopts) the pull request of a card on the pull request stage; idempotent. */
    async openPullRequest(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/pull-request`,
            method: "POST",
        });

        return data.data;
    }

    /** Reads the pull request on GitHub now, ignoring the interval of the automatic check. */
    syncPullRequest(boardId: string, slug: string): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "sync");
    }

    markPullRequestReady(
        boardId: string,
        slug: string,
        body: PullRequestActionRequest
    ): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "ready", body);
    }

    updatePullRequestBranch(
        boardId: string,
        slug: string,
        body: PullRequestActionRequest
    ): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "update-branch", body);
    }

    mergePullRequest(
        boardId: string,
        slug: string,
        body: PullRequestActionRequest
    ): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "merge", body);
    }

    resolvePullRequestConflicts(
        boardId: string,
        slug: string,
        body: PullRequestActionRequest
    ): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "resolve-conflicts", body);
    }

    /** Opens the revert pull request of a merged delivery, or answers with the open one. */
    revertDelivery(
        boardId: string,
        slug: string,
        body: RevertDeliveryRequest
    ): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "revert", body);
    }

    mergeDeliveryRevert(
        boardId: string,
        slug: string,
        body: PullRequestActionRequest
    ): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "revert/merge", body);
    }

    syncDeliveryRevert(boardId: string, slug: string): Promise<CardDTO> {
        return this.pullRequestPost(boardId, slug, "revert/sync");
    }

    private async pullRequestPost(
        boardId: string,
        slug: string,
        action: string,
        body?: PullRequestActionRequest | RevertDeliveryRequest
    ): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/pull-request/${action}`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    /** Approves a draft, or a backlog spec in Tasks with the approvable status. */
    async approveSpec(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/spec/approve`,
            method: "POST",
        });

        return data.data;
    }

    async createSplitDrafts(
        boardId: string,
        slug: string,
        body: CreateSplitDraftsRequest
    ): Promise<SplitDraftsResultDTO> {
        const { data } = await this.client.request<
            Response<SplitDraftsResultDTO>
        >({
            url: `${cardPath(boardId, slug)}/split`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async discardDraft(boardId: string, slug: string): Promise<void> {
        await this.client.request({
            url: `${cardPath(boardId, slug)}/spec/discard`,
            method: "POST",
        });
    }
}
