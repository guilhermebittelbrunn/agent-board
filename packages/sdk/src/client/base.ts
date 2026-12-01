/** biome-ignore-all lint/suspicious/noExplicitAny: Axios interceptor typing */

import { HTTP_STATUS } from "@repo/shared/utils";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import axios, {
    type AxiosInstance,
    type AxiosRequestConfig,
    type AxiosResponse,
} from "axios";
export type Project = "app" | "web" | "api";

const INVALID_TOKEN_CODE = "AUTH_INVALID_TOKEN";
const AUTH_RETRIED = "__authRetried";

export type Config = {
    project: Project;
    url: string;
};

export default class BaseClient {
    config: Config;

    restClient: AxiosInstance;

    constructor(config: Config) {
        this.config = config;
        this.restClient = axios.create({ baseURL: this.config.url });
    }

    /**
     * The axios error is propagated untouched: only the caller knows the active locale,
     * and it is the caller that turns `error.code` into copy. Formatting here would fix
     * the language at import time and hide the response from whoever needs it.
     */
    request<T>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> {
        return this.restClient.request<T>(config);
    }

    setInterceptorError(callback: (error: FormattedError) => void) {
        this.restClient.interceptors.response.use(
            (response: AxiosResponse) => response,
            (error: any) => {
                if (error.response?.status === HTTP_STATUS.UNAUTHORIZED) {
                    callback(new FormattedError(error));
                }
                return Promise.reject(error);
            }
        );
    }

    /** Calls `callback` for every response carrying this `error.code`; returns the unsubscribe. */
    onErrorCode(code: string, callback: () => void): () => void {
        const id = this.restClient.interceptors.response.use(
            (response: AxiosResponse) => response,
            (error: any) => {
                if (error?.response?.data?.error?.code === code) {
                    callback();
                }
                return Promise.reject(error);
            }
        );
        return () => this.restClient.interceptors.response.eject(id);
    }

    /**
     * Asks `provider` for the bearer before every request, so a token that expired while the
     * tab slept is renewed instead of sent. A request refused with `AUTH_INVALID_TOKEN` is
     * sent once more after a forced refresh, which the request interceptor then picks up;
     * requests refused together share that one refresh.
     * A `null` token keeps whatever header is already set.
     * Returns the uninstall.
     */
    setAuthTokenProvider(
        provider: (forceRefresh: boolean) => Promise<string | null>
    ): () => void {
        let refreshing: Promise<string | null> | null = null;
        const requestId = this.restClient.interceptors.request.use(
            async (config) => {
                const token = await provider(false).catch(() => null);
                if (token) {
                    config.headers.Authorization = `Bearer ${token}`;
                }
                return config;
            }
        );
        const responseId = this.restClient.interceptors.response.use(
            (response: AxiosResponse) => response,
            async (error: any) => {
                const config = error?.config;
                const refused =
                    error?.response?.status === HTTP_STATUS.UNAUTHORIZED &&
                    error?.response?.data?.error?.code === INVALID_TOKEN_CODE;
                if (!(refused && config) || config[AUTH_RETRIED]) {
                    return Promise.reject(error);
                }
                config[AUTH_RETRIED] = true;
                refreshing ??= provider(true)
                    .catch(() => null)
                    .finally(() => {
                        refreshing = null;
                    });
                const token = await refreshing;
                if (!token) {
                    return Promise.reject(error);
                }
                return this.restClient.request(config);
            }
        );
        return () => {
            this.restClient.interceptors.request.eject(requestId);
            this.restClient.interceptors.response.eject(responseId);
        };
    }

    setHeader(key: string, value: string): void {
        this.restClient.defaults.headers.common[key] = value;
    }

    setHeaders(headers: Record<string, string>): void {
        for (const header in headers) {
            if (Object.hasOwn(headers, header)) {
                this.setHeader(header, headers[header]);
            }
        }
    }

    setAuthorizationHeader(token: string): void {
        this.setHeader("Authorization", `Bearer ${token}`);
    }

    removeHeader(key: string): void {
        delete this.restClient.defaults.headers.common[key];
    }
}
