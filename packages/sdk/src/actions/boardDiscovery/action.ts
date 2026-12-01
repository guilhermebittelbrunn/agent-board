import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    AcceptProposalRequest,
    AcceptProposalResultDTO,
    CreateDiscoveryRequest,
    DiscardProposalRequest,
    DiscoveryDetailDTO,
    DiscoveryDTO,
    DiscoveryProposalDTO,
} from "../../types";

const discoveriesPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/discoveries`;

const discoveryPath = (boardId: string, discoveryId: string) =>
    `${discoveriesPath(boardId)}/${encodeURIComponent(discoveryId)}`;

const proposalPath = (
    boardId: string,
    discoveryId: string,
    proposalId: string
) =>
    `${discoveryPath(boardId, discoveryId)}/proposals/${encodeURIComponent(proposalId)}`;

export default class BoardDiscoveryActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async list(boardId: string): Promise<DiscoveryDTO[]> {
        const { data } = await this.client.request<Response<DiscoveryDTO[]>>({
            url: discoveriesPath(boardId),
            method: "GET",
        });

        return data.data;
    }

    async findById(
        boardId: string,
        discoveryId: string
    ): Promise<DiscoveryDetailDTO> {
        const { data } = await this.client.request<
            Response<DiscoveryDetailDTO>
        >({
            url: discoveryPath(boardId, discoveryId),
            method: "GET",
        });

        return data.data;
    }

    async create(
        boardId: string,
        body: CreateDiscoveryRequest
    ): Promise<DiscoveryDTO> {
        const { data } = await this.client.request<Response<DiscoveryDTO>>({
            url: discoveriesPath(boardId),
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async accept(
        boardId: string,
        discoveryId: string,
        proposalId: string,
        body: AcceptProposalRequest
    ): Promise<AcceptProposalResultDTO> {
        const { data } = await this.client.request<
            Response<AcceptProposalResultDTO>
        >({
            url: `${proposalPath(boardId, discoveryId, proposalId)}/accept`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async discard(
        boardId: string,
        discoveryId: string,
        proposalId: string,
        body: DiscardProposalRequest
    ): Promise<DiscoveryProposalDTO> {
        const { data } = await this.client.request<
            Response<DiscoveryProposalDTO>
        >({
            url: `${proposalPath(boardId, discoveryId, proposalId)}/discard`,
            method: "POST",
            data: body,
        });

        return data.data;
    }
}
