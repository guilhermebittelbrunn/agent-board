import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type { AcceptPushReplyRequest, PushReplyDTO } from "../../types";

export default class PushReplyActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async accept(body: AcceptPushReplyRequest): Promise<PushReplyDTO> {
        const { data } = await this.client.request<Response<PushReplyDTO>>({
            url: "/push-replies",
            method: "POST",
            data: body,
        });

        return data.data;
    }
}
