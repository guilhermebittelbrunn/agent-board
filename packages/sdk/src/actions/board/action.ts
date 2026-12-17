import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    BoardImportPreviewDTO,
    BoardReloadResultDTO,
    BoardViewDTO,
    BoardWaitingDTO,
    CreateBoardRequest,
    ImportableRepositoryDTO,
    PauseBoardDispatchesRequest,
    UpdateBoardCycleScheduleRequest,
    UpdateBoardDiscoverySettingsRequest,
    UpdateBoardFlowSettingsRequest,
    UpdateBoardStageSettingsRequest,
} from "../../types";

export default class BoardActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async list(): Promise<BoardViewDTO[]> {
        const { data } = await this.client.request<Response<BoardViewDTO[]>>({
            url: "/boards",
            method: "GET",
        });

        return data.data;
    }

    async listWaiting(): Promise<BoardWaitingDTO[]> {
        const { data } = await this.client.request<Response<BoardWaitingDTO[]>>(
            {
                url: "/boards/waiting",
                method: "GET",
            }
        );

        return data.data;
    }

    async findById(id: string): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}`,
            method: "GET",
        });

        return data.data;
    }

    async listRepositories(): Promise<ImportableRepositoryDTO[]> {
        const { data } = await this.client.request<
            Response<ImportableRepositoryDTO[]>
        >({
            url: "/boards/repositories",
            method: "GET",
        });

        return data.data;
    }

    async preview(repository: string): Promise<BoardImportPreviewDTO> {
        const { data } = await this.client.request<
            Response<BoardImportPreviewDTO>
        >({
            url: "/boards/preview",
            method: "GET",
            params: { repository },
        });

        return data.data;
    }

    async create(body: CreateBoardRequest): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: "/boards",
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async reload(id: string): Promise<BoardReloadResultDTO> {
        const { data } = await this.client.request<
            Response<BoardReloadResultDTO>
        >({
            url: `/boards/${encodeURIComponent(id)}/reload`,
            method: "POST",
        });

        return data.data;
    }

    async updateStageSettings(
        id: string,
        body: UpdateBoardStageSettingsRequest
    ): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}/stage-settings`,
            method: "PATCH",
            data: body,
        });

        return data.data;
    }

    async updateDiscoverySettings(
        id: string,
        body: UpdateBoardDiscoverySettingsRequest
    ): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}/discovery-settings`,
            method: "PATCH",
            data: body,
        });

        return data.data;
    }

    async updateFlowSettings(
        id: string,
        body: UpdateBoardFlowSettingsRequest
    ): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}/flow-settings`,
            method: "PATCH",
            data: body,
        });

        return data.data;
    }

    async updateCycleSchedule(
        id: string,
        body: UpdateBoardCycleScheduleRequest
    ): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}/cycle-schedule`,
            method: "PUT",
            data: body,
        });

        return data.data;
    }

    async pauseDispatches(
        id: string,
        body: PauseBoardDispatchesRequest
    ): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}/pause`,
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async resumeDispatches(id: string): Promise<BoardViewDTO> {
        const { data } = await this.client.request<Response<BoardViewDTO>>({
            url: `/boards/${encodeURIComponent(id)}/resume`,
            method: "POST",
        });

        return data.data;
    }
}
