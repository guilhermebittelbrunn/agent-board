import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    CreatePushSubscriptionRequest,
    PushSubscriptionDTO,
    PushSubscriptionsDTO,
} from "../../types";

export default class PushSubscriptionActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async list(): Promise<PushSubscriptionsDTO> {
        const { data } = await this.client.request<
            Response<PushSubscriptionsDTO>
        >({
            url: "/push-subscriptions",
            method: "GET",
        });

        return data.data;
    }

    async create(
        body: CreatePushSubscriptionRequest
    ): Promise<PushSubscriptionDTO> {
        const { data } = await this.client.request<
            Response<PushSubscriptionDTO>
        >({
            url: "/push-subscriptions",
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async delete(id: string): Promise<void> {
        await this.client.request({
            url: `/push-subscriptions/${encodeURIComponent(id)}`,
            method: "DELETE",
        });
    }
}
