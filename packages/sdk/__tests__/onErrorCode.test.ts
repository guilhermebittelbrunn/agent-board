import {
    AxiosError,
    AxiosHeaders,
    type InternalAxiosRequestConfig,
} from "axios";
import { describe, expect, it, vi } from "vitest";
import BaseClient from "../src/client/base";

const QUOTA_CODE = "FIRESTORE_QUOTA_EXCEEDED";
const STATUS_UNAVAILABLE = 503;
const STATUS_SERVER_ERROR = 500;
const STATUS_FORBIDDEN = 403;

function clientAnswering(status: number, body: unknown): BaseClient {
    const client = new BaseClient({ project: "app", url: "http://api.test" });
    client.restClient.defaults.adapter = (config: InternalAxiosRequestConfig) =>
        Promise.reject(
            new AxiosError("failed", "ERR_BAD_RESPONSE", config, null, {
                status,
                statusText: "",
                headers: new AxiosHeaders(),
                config,
                data: body,
            })
        );
    return client;
}

describe("onErrorCode", () => {
    it("calls back for the code whatever the status, and still rejects for the caller", async () => {
        const callback = vi.fn();
        const client = clientAnswering(STATUS_UNAVAILABLE, {
            error: { code: QUOTA_CODE },
        });
        client.onErrorCode(QUOTA_CODE, callback);

        await expect(client.request({ url: "/boards" })).rejects.toBeInstanceOf(
            AxiosError
        );
        expect(callback).toHaveBeenCalledTimes(1);

        const forbidden = clientAnswering(STATUS_FORBIDDEN, {
            error: { code: QUOTA_CODE },
        });
        const other = vi.fn();
        forbidden.onErrorCode(QUOTA_CODE, other);
        await expect(
            forbidden.request({ url: "/boards" })
        ).rejects.toBeInstanceOf(AxiosError);
        expect(other).toHaveBeenCalledTimes(1);
    });

    it("ignores another code and a 500 without body", async () => {
        const callback = vi.fn();
        const otherCode = clientAnswering(STATUS_UNAVAILABLE, {
            error: { code: "GITHUB_UNAVAILABLE" },
        });
        otherCode.onErrorCode(QUOTA_CODE, callback);
        await expect(
            otherCode.request({ url: "/boards" })
        ).rejects.toBeInstanceOf(AxiosError);

        const empty = clientAnswering(STATUS_SERVER_ERROR, "");
        empty.onErrorCode(QUOTA_CODE, callback);
        await expect(empty.request({ url: "/boards" })).rejects.toBeInstanceOf(
            AxiosError
        );

        expect(callback).not.toHaveBeenCalled();
    });

    it("stops calling back once the returned function runs", async () => {
        const callback = vi.fn();
        const client = clientAnswering(STATUS_UNAVAILABLE, {
            error: { code: QUOTA_CODE },
        });
        const unsubscribe = client.onErrorCode(QUOTA_CODE, callback);
        unsubscribe();

        await expect(client.request({ url: "/boards" })).rejects.toBeInstanceOf(
            AxiosError
        );
        expect(callback).not.toHaveBeenCalled();
    });
});
