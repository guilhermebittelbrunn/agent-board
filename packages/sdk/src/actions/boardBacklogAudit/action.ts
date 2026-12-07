import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type { BacklogAuditDTO } from "../../types";

const auditPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/backlog-audit`;

export default class BoardBacklogAuditActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async findLatest(boardId: string): Promise<BacklogAuditDTO | null> {
        const { data } = await this.client.request<
            Response<BacklogAuditDTO | null>
        >({
            url: auditPath(boardId),
            method: "GET",
        });

        return data.data;
    }

    async create(boardId: string): Promise<BacklogAuditDTO> {
        const { data } = await this.client.request<Response<BacklogAuditDTO>>({
            url: auditPath(boardId),
            method: "POST",
        });

        return data.data;
    }
}
