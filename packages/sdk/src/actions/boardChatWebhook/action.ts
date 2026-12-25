import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    BoardChatWebhookDTO,
    ChatWebhookTestDTO,
    SaveBoardChatWebhookRequest,
} from "../../types";

const chatWebhookPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/chat-webhook`;

export default class BoardChatWebhookActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async find(boardId: string): Promise<BoardChatWebhookDTO> {
        const { data } = await this.client.request<
            Response<BoardChatWebhookDTO>
        >({
            url: chatWebhookPath(boardId),
            method: "GET",
        });

        return data.data;
    }

    async save(
        boardId: string,
        body: SaveBoardChatWebhookRequest
    ): Promise<BoardChatWebhookDTO> {
        const { data } = await this.client.request<
            Response<BoardChatWebhookDTO>
        >({
            url: chatWebhookPath(boardId),
            method: "PUT",
            data: body,
        });

        return data.data;
    }

    async remove(boardId: string): Promise<void> {
        await this.client.request({
            url: chatWebhookPath(boardId),
            method: "DELETE",
        });
    }

    async sendTest(boardId: string): Promise<ChatWebhookTestDTO> {
        const { data } = await this.client.request<
            Response<ChatWebhookTestDTO>
        >({
            url: `${chatWebhookPath(boardId)}/test`,
            method: "POST",
        });

        return data.data;
    }
}
