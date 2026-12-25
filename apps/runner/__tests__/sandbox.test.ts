import { describe, expect, it } from "vitest";
import { isSafeJob } from "../src/job.ts";
import {
    MAX_JOB_SANDBOX_DOMAINS,
    onPath,
    readDenyRules,
    sandboxOf,
    sandboxSettings,
    sandboxSupport,
} from "../src/sandbox.ts";
import { sessionSettings } from "../src/session.ts";
import { jobFixture } from "./fixtures.ts";

const HOME = "/home/me/.agent-board-runner";
const has =
    (...present: string[]) =>
    (bin: string) =>
        present.includes(bin);

describe("sandboxSupport", () => {
    it("takes macOS with sandbox-exec and refuses it without", () => {
        expect(sandboxSupport("darwin", has("/usr/bin/sandbox-exec"))).toEqual({
            ok: true,
        });
        expect(sandboxSupport("darwin", has()).ok).toBe(false);
    });

    it("needs both bubblewrap and socat on Linux, and names what is missing", () => {
        expect(sandboxSupport("linux", has("bwrap", "socat"))).toEqual({
            ok: true,
        });
        const missing = sandboxSupport("linux", has("bwrap"));
        expect(missing.ok).toBe(false);
        expect(missing.ok === false && missing.reason).toContain("Falta socat");
        expect(missing.ok === false && missing.reason).toContain(
            "bubblewrap e socat"
        );
    });

    it("refuses any other platform", () => {
        expect(sandboxSupport("win32", has("bwrap", "socat")).ok).toBe(false);
    });

    it("finds a bare name in PATH and an absolute path as is", () => {
        expect(onPath("sh", "/bin:/usr/bin")).toBe(true);
        expect(onPath("no-such-tool-xyz", "/bin:/usr/bin")).toBe(false);
        expect(onPath("/bin/sh", "")).toBe(true);
    });
});

describe("sandbox of a job", () => {
    it("reads a job from an API without the block as sandbox off", () => {
        const job = jobFixture();
        Reflect.deleteProperty(job, "sandbox");

        expect(sandboxOf(job)).toEqual({ enabled: false, allowedDomains: [] });
        expect(isSafeJob(job)).toBe(true);
    });

    it("accepts hosts, wildcards and ports and refuses anything else", () => {
        const withDomains = (allowedDomains: unknown) =>
            isSafeJob(
                jobFixture({
                    sandbox: { enabled: true, allowedDomains } as never,
                })
            );

        expect(withDomains(["pypi.org", "*.npmjs.org", "localhost:8080"])).toBe(
            true
        );
        expect(withDomains(["https://pypi.org"])).toBe(false);
        expect(withDomains(["pypi.org; rm -rf /"])).toBe(false);
        expect(withDomains([true])).toBe(false);
        expect(
            withDomains(
                Array.from(
                    { length: MAX_JOB_SANDBOX_DOMAINS + 1 },
                    (_, index) => `h${index}.example.com`
                )
            )
        ).toBe(false);
        expect(
            isSafeJob(jobFixture({ sandbox: { enabled: "yes" } as never }))
        ).toBe(false);
    });
});

describe("sandbox settings", () => {
    const sandbox = sandboxSettings({
        home: HOME,
        runDir: `${HOME}/runs/run1`,
        gitCommonDir: `${HOME}/repos/o/r/.git`,
        apiUrl: "https://board.example.com:8443/api",
        allowedDomains: ["github.com", "pypi.org"],
    });

    it("refuses commands outside the sandbox and fails when it is missing", () => {
        expect(sandbox).toMatchObject({
            enabled: true,
            failIfUnavailable: true,
            allowUnsandboxedCommands: false,
        });
    });

    it("lets the network reach the job's domains and the board's API host", () => {
        expect(sandbox).toMatchObject({
            network: {
                allowedDomains: ["github.com", "pypi.org", "board.example.com"],
            },
        });
    });

    it("denies the runner's secrets but keeps the upload script and the clone's git dir usable", () => {
        expect(sandbox).toMatchObject({
            filesystem: {
                denyRead: [
                    `${HOME}/runners`,
                    `${HOME}/runs`,
                    `${HOME}/logs`,
                    "~/.ssh",
                    `${HOME}/config.json`,
                ],
                allowRead: [`${HOME}/runs/run1/bin`],
                allowWrite: [`${HOME}/repos/o/r/.git`],
            },
        });
    });

    it("refuses hosts outside the list instead of asking", () => {
        expect(sandbox).toHaveProperty("network.strictAllowlist", true);
    });

    it("keeps the clone's git config and hooks out of the session's reach", () => {
        expect(sandbox).toHaveProperty("filesystem.denyWrite", [
            `${HOME}/repos/o/r/.git/config`,
            `${HOME}/repos/o/r/.git/hooks`,
        ]);
    });

    it("writes exactly the sandbox block the session needs", () => {
        expect(sandbox).toEqual({
            enabled: true,
            failIfUnavailable: true,
            allowUnsandboxedCommands: false,
            network: {
                strictAllowlist: true,
                allowedDomains: ["github.com", "pypi.org", "board.example.com"],
            },
            filesystem: {
                denyRead: [
                    `${HOME}/runners`,
                    `${HOME}/runs`,
                    `${HOME}/logs`,
                    "~/.ssh",
                    `${HOME}/config.json`,
                ],
                allowRead: [`${HOME}/runs/run1/bin`],
                allowWrite: [`${HOME}/repos/o/r/.git`],
                denyWrite: [
                    `${HOME}/repos/o/r/.git/config`,
                    `${HOME}/repos/o/r/.git/hooks`,
                ],
            },
        });
    });

    it("lists the API host once when the board already allows it", () => {
        expect(
            sandboxSettings({
                home: HOME,
                runDir: `${HOME}/runs/run1`,
                gitCommonDir: `${HOME}/repos/o/r/.git`,
                apiUrl: "https://board.example.com/api",
                allowedDomains: ["board.example.com"],
            })
        ).toHaveProperty("network.allowedDomains", ["board.example.com"]);
    });

    it("goes into the session settings only when given", () => {
        expect(sessionSettings("hook", sandbox, false)).toMatchObject({
            disableAllHooks: false,
            sandbox,
        });
        expect(sessionSettings("hook", null, false)).not.toHaveProperty(
            "sandbox"
        );
    });

    it("writes Read denials with the absolute-path prefix of permission rules", () => {
        expect(readDenyRules(HOME)).toEqual([
            `Read(/${HOME}/runners/**)`,
            `Read(/${HOME}/runs/**)`,
            `Read(/${HOME}/logs/**)`,
            "Read(~/.ssh/**)",
            `Read(/${HOME}/config.json)`,
        ]);
    });
});
