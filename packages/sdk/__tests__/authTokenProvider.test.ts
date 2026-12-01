import {
    AxiosError,
    AxiosHeaders,
    type InternalAxiosRequestConfig,
} from "axios";
import { describe, expect, it, vi } from "vitest";
import BaseClient from "../src/client/base";

const STATUS_OK = 200;
const STATUS_UNAUTHORIZED = 401;

function respond(
    config: InternalAxiosRequestConfig,
    status: number,
    data: unknown
) {
    const response = {
        status,
        statusText: "",
        headers: new AxiosHeaders(),
        config,
        data,
    };
    return status === STATUS_OK
        ? Promise.resolve(response)
        : Promise.reject(
              new AxiosError(
                  "failed",
                  "ERR_BAD_REQUEST",
                  config,
                  null,
                  response
              )
          );
}

/** An API that accepts only `fresh` and refuses anything else as an invalid token. */
function apiAccepting(fresh: string) {
    const seen: string[] = [];
    const client = new BaseClient({ project: "app", url: "http://api.test" });
    client.restClient.defaults.adapter = (config) => {
        const header = String(config.headers.Authorization ?? "");
        seen.push(header);
        return header === `Bearer ${fresh}`
            ? respond(config, STATUS_OK, { ok: true })
            : respond(config, STATUS_UNAUTHORIZED, {
                  error: { code: "AUTH_INVALID_TOKEN" },
              });
    };
    return { client, seen };
}

describe("setAuthTokenProvider", () => {
    it("sends the token the provider returns now, not the one set before", async () => {
        const { client, seen } = apiAccepting("current");
        client.setAuthorizationHeader("expired");
        client.setAuthTokenProvider(() => Promise.resolve("current"));

        await expect(client.request({ url: "/boards" })).resolves.toMatchObject(
            { status: STATUS_OK }
        );
        expect(seen).toEqual(["Bearer current"]);
    });

    it("retries once with a forced refresh when the API refuses the token", async () => {
        const { client, seen } = apiAccepting("renewed");
        let token = "stale";
        const provider = vi.fn((force: boolean) => {
            if (force) {
                token = "renewed";
            }
            return Promise.resolve(token);
        });
        client.setAuthTokenProvider(provider);

        await expect(client.request({ url: "/boards" })).resolves.toMatchObject(
            { status: STATUS_OK }
        );
        expect(seen).toEqual(["Bearer stale", "Bearer renewed"]);
        expect(provider).toHaveBeenCalledWith(true);
    });

    it("gives up after one retry and keeps the header when there is no user", async () => {
        const { client, seen } = apiAccepting("never");
        client.setAuthorizationHeader("from-render");
        const uninstall = client.setAuthTokenProvider(() =>
            Promise.resolve(null)
        );

        await expect(client.request({ url: "/boards" })).rejects.toBeInstanceOf(
            AxiosError
        );
        expect(seen).toEqual(["Bearer from-render"]);

        uninstall();
        client.setAuthorizationHeader("other");
        await expect(client.request({ url: "/boards" })).rejects.toBeInstanceOf(
            AxiosError
        );
        expect(seen.at(-1)).toBe("Bearer other");
    });

    it("shares one forced refresh between requests refused together", async () => {
        const { client } = apiAccepting("renewed");
        let token = "stale";
        const provider = vi.fn((force: boolean) => {
            if (force) {
                token = "renewed";
            }
            return Promise.resolve(token);
        });
        client.setAuthTokenProvider(provider);

        await Promise.all([
            client.request({ url: "/boards" }),
            client.request({ url: "/runners" }),
            client.request({ url: "/notifications/unread-count" }),
        ]);
        expect(provider.mock.calls.filter(([force]) => force)).toHaveLength(1);
    });
});
