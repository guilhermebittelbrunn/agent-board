import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    RepoSetupDetectionDTO,
    RepositoryVerificationDTO,
} from "../../types";

export default class RepoSetupActions {
    // biome-ignore lint/style/noParameterProperties: SDK client pattern
    constructor(private readonly client: Client) {
        this.client = client;
    }

    async verify(repository: string): Promise<RepositoryVerificationDTO> {
        const { data } = await this.client.request<
            Response<RepositoryVerificationDTO>
        >({
            url: "/boards/setup/verify",
            method: "GET",
            params: { repository },
        });

        return data.data;
    }

    async detect(repository: string): Promise<RepoSetupDetectionDTO> {
        const { data } = await this.client.request<
            Response<RepoSetupDetectionDTO>
        >({
            url: "/boards/setup/detection",
            method: "GET",
            params: { repository },
        });

        return data.data;
    }
}
