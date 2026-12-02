import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type { BoardActivityDTO, PageDTO, PageQuery } from "../../types";

const activityPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/activity`;

export default class BoardActivityActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async list(
        boardId: string,
        query?: PageQuery
    ): Promise<PageDTO<BoardActivityDTO>> {
        const { data } = await this.client.request<
            Response<PageDTO<BoardActivityDTO>>
        >({
            url: activityPath(boardId),
            method: "GET",
            params: {
                ...(query?.limit ? { limit: query.limit } : {}),
                ...(query?.cursor ? { cursor: query.cursor } : {}),
            },
        });
        return data.data;
    }
}
