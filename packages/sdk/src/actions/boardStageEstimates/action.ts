import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type { BoardStageEstimatesDTO } from "../../types";

const stageEstimatesPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/stage-estimates`;

export default class BoardStageEstimatesActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async find(boardId: string): Promise<BoardStageEstimatesDTO> {
        const { data } = await this.client.request<
            Response<BoardStageEstimatesDTO>
        >({
            url: stageEstimatesPath(boardId),
            method: "GET",
        });
        return data.data;
    }
}
