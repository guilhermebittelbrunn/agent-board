import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type { BoardFlowMetricsDTO, BoardFlowMetricsQuery } from "../../types";

const metricsPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/metrics`;

export default class BoardMetricsActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async find(
        boardId: string,
        query?: BoardFlowMetricsQuery
    ): Promise<BoardFlowMetricsDTO> {
        const { data } = await this.client.request<
            Response<BoardFlowMetricsDTO>
        >({
            url: metricsPath(boardId),
            method: "GET",
            params: {
                ...(query?.period ? { period: query.period } : {}),
                ...(query?.timeZone ? { timeZone: query.timeZone } : {}),
            },
        });
        return data.data;
    }
}
