import type { Client } from "../../client/index";
import type { Response } from "../../client/type";
import type {
    OpenRepoSetupRequest,
    RepoSetupDetectionDTO,
    RepoSetupDTO,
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

    async open(body: OpenRepoSetupRequest): Promise<RepoSetupDTO> {
        const { data } = await this.client.request<Response<RepoSetupDTO>>({
            url: "/boards/setup",
            method: "POST",
            data: body,
        });

        return data.data;
    }

    async findById(id: string): Promise<RepoSetupDTO> {
        const { data } = await this.client.request<Response<RepoSetupDTO>>({
            url: `/boards/setup/${id}`,
            method: "GET",
        });

        return data.data;
    }

    async retry(id: string): Promise<RepoSetupDTO> {
        const { data } = await this.client.request<Response<RepoSetupDTO>>({
            url: `/boards/setup/${id}/retry`,
            method: "POST",
        });

        return data.data;
    }

    async merge(id: string): Promise<RepoSetupDTO> {
        const { data } = await this.client.request<Response<RepoSetupDTO>>({
            url: `/boards/setup/${id}/merge`,
            method: "POST",
        });

        return data.data;
    }

    async skipAdaptation(id: string): Promise<RepoSetupDTO> {
        const { data } = await this.client.request<Response<RepoSetupDTO>>({
            url: `/boards/setup/${id}/skip-adaptation`,
            method: "POST",
        });

        return data.data;
    }
}
