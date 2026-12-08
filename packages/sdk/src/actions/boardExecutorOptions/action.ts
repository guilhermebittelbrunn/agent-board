import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type { BoardExecutorOptionsDTO } from "../../types";

export default class BoardExecutorOptionsActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async find(boardId: string): Promise<BoardExecutorOptionsDTO> {
        const { data } = await this.client.request<
            Response<BoardExecutorOptionsDTO>
        >({
            url: `/boards/${encodeURIComponent(boardId)}/executor-options`,
            method: "GET",
        });

        return data.data;
    }
}
