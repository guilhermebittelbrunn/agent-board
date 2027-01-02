import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import {
    chmod,
    cp,
    mkdir,
    mkdtemp,
    readdir,
    realpath,
    rm,
    symlink,
    writeFile,
} from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { main, parseArgs } from "../src/cli.ts";
import { NATIVE_WINDOWS_REFUSAL } from "../src/hostPlatform.ts";
import { MAX_SLOTS } from "../src/poll.ts";

const EXIT_USAGE = 2;
const HTTP_UNAUTHORIZED = 401;
const HTTP_OK = 200;
const EXECUTABLE_MODE = 0o755;
const BOOTOUT_OR_DISABLE =
    /launchctl bootout gui\/\d+\/agent-board-runner\.f9e8d7|systemctl --user disable --now agent-board-runner-f9e8d7\.service/;
const CHECKOUT_REFUSAL =
    /cópia instalada do runner, não do checkout|service só existe no macOS e no Linux/;
const MS_PER_HOUR = 3_600_000;
const PAST_WINDOW_HOURS = 100;
const INSIDE_WINDOW_HOURS = 1;
const SOURCE = path.resolve(import.meta.dirname, "../src");

describe("parseArgs and --permission-mode", () => {
    it.each([
        ["--permission-mode", "bypassPermissions"],
        ["--permission-mode=bypassPermissions"],
        ["--permission-mode=acceptEdits"],
    ])("refuses %s as a usage error", (...flag) => {
        const parsed = parseArgs(["start", ...flag], {}, "/w");
        expect(parsed.command).toBe("error");
        expect(parsed).toMatchObject({
            message: expect.stringContaining("--permission-mode não existe"),
        });
    });
});

describe("parseArgs for doctor", () => {
    it("reads the command without flags", () => {
        expect(parseArgs(["doctor"], {}, "/w")).toEqual({ command: "doctor" });
    });

    it("marks a start with --agent-command as not using Claude", () => {
        expect(
            parseArgs(
                [
                    "start",
                    "--repo-base",
                    "file:///r",
                    "--agent-command",
                    "node stub.mjs",
                ],
                {},
                "/w"
            )
        ).toMatchObject({ command: "start", agentIsClaude: false });
        expect(parseArgs(["start"], {}, "/w")).toMatchObject({
            agentIsClaude: true,
        });
    });
});

describe("main on native Windows", () => {
    it.each([
        [["register", "AAAA-BBBB"]],
        [["start"]],
        [["service", "install"]],
        [["list"]],
        [["doctor"]],
    ])("refuses %j without touching the runner's folder", async (argv) => {
        const home = path.join(os.tmpdir(), `runner-win-${process.pid}`);
        const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

        expect(await main([...argv, "--home", home], "win32")).toBe(1);
        expect(stderr).toHaveBeenCalledWith(`${NATIVE_WINDOWS_REFUSAL}\n`);
        expect(existsSync(home)).toBe(false);
        stderr.mockRestore();
    });

    it("still answers version", async () => {
        const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

        expect(await main(["version"], "win32")).toBe(0);
        stdout.mockRestore();
    });
});

describe("doctor on a machine with warnings", () => {
    let root = "";

    afterEach(async () => {
        await rm(root, { recursive: true, force: true });
    });

    it("prints them and still exits 0 with Claude Code logged in", async () => {
        root = await mkdtemp(
            path.join(await realpath(os.tmpdir()), "runner-doctor-")
        );
        const fake = async (name: string, script: string) => {
            await writeFile(path.join(root, name), `#!/bin/sh\n${script}\n`);
            await chmod(path.join(root, name), EXECUTABLE_MODE);
        };
        await fake(
            "claude",
            `case "$1" in --version) echo "2.0.0 (Claude Code)";; *) echo '{"loggedIn":true,"authMethod":"api_key"}';; esac`
        );
        await fake(
            "git",
            'case "$1" in credential) exit 128;; *) echo "git version 2.0.0";; esac'
        );

        const doctor = spawnSync(
            process.execPath,
            [
                "--experimental-strip-types",
                path.join(SOURCE, "cli.ts"),
                "doctor",
            ],
            { encoding: "utf8", env: { PATH: `${root}:/bin`, HOME: root } }
        );

        expect(doctor.stdout).toContain(
            "aviso: git sem credencial para https://github.com"
        );
        expect(doctor.status).toBe(0);
    });
});

describe("parseArgs with --slots", () => {
    it("runs one slot without the option", () => {
        expect(parseArgs(["start"], {}, "/w")).toMatchObject({ slots: 1 });
    });

    it.each([1, 2, MAX_SLOTS])("accepts --slots %s on start", (slots) => {
        expect(
            parseArgs(["start", "--slots", String(slots)], {}, "/w")
        ).toMatchObject({ command: "start", slots });
    });

    it.each(["0", "5", "2.5", "x", ""])(
        "refuses --slots %j on start with the usage message",
        (slots) => {
            expect(parseArgs(["start", "--slots", slots], {}, "/w")).toEqual({
                command: "error",
                message: "--slots precisa ser um número inteiro de 1 a 4",
            });
        }
    );

    it("carries --slots on service install and refuses a bad one", () => {
        expect(
            parseArgs(["service", "install", "--slots", "2"], {}, "/w")
        ).toMatchObject({ command: "service", action: "install", slots: 2 });
        expect(
            parseArgs(["service", "install", "--slots", "9"], {}, "/w")
        ).toMatchObject({ command: "error" });
    });
});

describe("parseArgs for service", () => {
    it.each(["install", "uninstall", "status"] as const)(
        "reads service %s with --runner and --home",
        (action) => {
            expect(
                parseArgs(
                    ["service", action, "--runner", "abc", "--home", "h"],
                    {},
                    "/w"
                )
            ).toEqual({
                command: "service",
                action,
                runner: "abc",
                home: path.resolve("/w", "h"),
                slots: 1,
            });
        }
    );

    it("leaves --runner empty when absent", () => {
        expect(parseArgs(["service", "status"], {}, "/w")).toMatchObject({
            command: "service",
            runner: null,
        });
    });

    it.each([[["service"]], [["service", "restart"]]])(
        "refuses %j as a usage error",
        (argv) => {
            expect(parseArgs(argv, {}, "/w")).toEqual({
                command: "error",
                message:
                    "use service install, service uninstall ou service status",
            });
        }
    );
});

describe("the CLI run by node from a path with spaces and accents", () => {
    let root: string;
    let cli: string;

    beforeAll(async () => {
        root = await mkdtemp(
            path.join(await realpath(os.tmpdir()), "runner cli ação-")
        );
        await cp(SOURCE, path.join(root, "src"), { recursive: true });
        await writeFile(
            path.join(root, "package.json"),
            JSON.stringify({ type: "module" })
        );
        cli = path.join(root, "src", "cli.ts");
    });

    afterAll(async () => {
        await rm(root, { recursive: true, force: true });
    });

    const run = (...args: string[]) =>
        spawnSync(
            process.execPath,
            [
                "--experimental-strip-types",
                "--disable-warning=ExperimentalWarning",
                cli,
                ...args,
            ],
            { encoding: "utf8", env: { PATH: process.env.PATH ?? "" } }
        );

    it("exits with the usage code for --permission-mode=", () => {
        const result = run("start", "--permission-mode=bypassPermissions");
        expect(result.status).toBe(EXIT_USAGE);
        expect(result.stderr).toContain("--permission-mode não existe");
    });

    it("exits with 1 when the API refuses or cannot be reached", () => {
        const result = run(
            "register",
            "KQ7M-4XPD",
            "--api",
            "http://127.0.0.1:1",
            "--home",
            path.join(root, "home")
        );
        expect(result.status).toBe(1);
        expect(result.stdout).toContain("registro recusado");
    });

    it("prints the usage for an unknown command", () => {
        const result = run("deploy");
        expect(result.status).toBe(EXIT_USAGE);
        expect(result.stderr).toContain("runner start");
    });

    it("refuses to install a service from the checkout, before touching the system", async () => {
        const home = path.join(root, "service-home");
        await mkdir(path.join(home, "runners"), { recursive: true });
        await writeFile(
            path.join(home, "runners", "runnerA.json"),
            JSON.stringify({
                apiUrl: "http://127.0.0.1:1",
                runnerId: "runnerA",
                name: "mac",
                token: "kbl_x",
                registeredAt: "2026-01-01T00:00:00.000Z",
            })
        );
        const result = run("service", "install", "--home", home);
        expect(result.status).toBe(1);
        expect(result.stdout).toMatch(CHECKOUT_REFUSAL);
    });

    it("runs when reached through a symbolic link", async () => {
        const link = `${root}-link`;
        await symlink(root, link);
        try {
            const result = spawnSync(
                process.execPath,
                [
                    "--experimental-strip-types",
                    "--disable-warning=ExperimentalWarning",
                    path.join(link, "src", "cli.ts"),
                    "deploy",
                ],
                { encoding: "utf8", env: { PATH: process.env.PATH ?? "" } }
            );
            expect(result.status).toBe(EXIT_USAGE);
        } finally {
            await rm(link, { force: true });
        }
    });
});

describe.skipIf(process.platform !== "darwin" && process.platform !== "linux")(
    "service uninstall of a runner whose credential is gone",
    () => {
        const REVOKED_ID = "f9e8d7c6b5a4";
        const REVOKED_SHORT = "f9e8d7";
        let root: string;
        let fakeHome: string;
        let runnerHome: string;
        let tools: string;
        let toolLog: string;

        const serviceFileIn = (short: string) =>
            process.platform === "darwin"
                ? path.join(
                      fakeHome,
                      "Library",
                      "LaunchAgents",
                      `agent-board-runner.${short}.plist`
                  )
                : path.join(
                      fakeHome,
                      ".config",
                      "systemd",
                      "user",
                      `agent-board-runner-${short}.service`
                  );

        beforeEach(async () => {
            root = await mkdtemp(
                path.join(await realpath(os.tmpdir()), "runner-orphan-")
            );
            fakeHome = path.join(root, "home");
            runnerHome = path.join(root, "runner-home");
            tools = path.join(root, "bin");
            toolLog = path.join(root, "tools.log");
            await mkdir(path.dirname(serviceFileIn(REVOKED_SHORT)), {
                recursive: true,
            });
            await mkdir(path.join(runnerHome, "runners"), { recursive: true });
            await mkdir(tools, { recursive: true });
            for (const tool of ["launchctl", "systemctl"]) {
                const script = path.join(tools, tool);
                await writeFile(
                    script,
                    `#!/bin/sh\necho "${tool} $*" >> "${toolLog}"\n[ "$1" = "print" ] && exit 113\nexit 0\n`
                );
                await chmod(script, EXECUTABLE_MODE);
            }
            await writeFile(serviceFileIn(REVOKED_SHORT), "service");
        });

        afterEach(async () => {
            await rm(root, { recursive: true, force: true });
        });

        const uninstall = (runner: string) =>
            spawnSync(
                process.execPath,
                [
                    "--experimental-strip-types",
                    "--disable-warning=ExperimentalWarning",
                    path.join(SOURCE, "cli.ts"),
                    "service",
                    "uninstall",
                    "--runner",
                    runner,
                    "--home",
                    runnerHome,
                ],
                {
                    encoding: "utf8",
                    env: {
                        HOME: fakeHome,
                        PATH: `${tools}:${process.env.PATH ?? ""}`,
                    },
                }
            );

        const credential = (runnerId: string) =>
            writeFile(
                path.join(runnerHome, "runners", `${runnerId}.json`),
                JSON.stringify({
                    apiUrl: "http://127.0.0.1:1",
                    runnerId,
                    name: "mac",
                    token: "kbl_x",
                    registeredAt: "2026-01-01T00:00:00.000Z",
                })
            );

        it("removes the service file by the short id when the machine has no runner left", () => {
            const result = uninstall(REVOKED_ID);

            expect(result.status).toBe(0);
            expect(result.stdout).toContain(
                "se o runner estava numa etapa, ela foi reportada como interrompida"
            );
            expect(existsSync(serviceFileIn(REVOKED_SHORT))).toBe(false);
            expect(readFileSync(toolLog, "utf8")).toMatch(BOOTOUT_OR_DISABLE);
        });

        it("removes it when other runners are registered but none is this one", async () => {
            await credential("a1b2c3d4e5f6");

            const result = uninstall(REVOKED_SHORT);

            expect(result.status).toBe(0);
            expect(existsSync(serviceFileIn(REVOKED_SHORT))).toBe(false);
        });

        it("keeps the service of a registered runner that shares the short id of a mistyped id", async () => {
            await credential(`${REVOKED_SHORT}000000`);

            const result = uninstall(`${REVOKED_SHORT}zzz`);

            expect(result.status).toBe(1);
            expect(existsSync(serviceFileIn(REVOKED_SHORT))).toBe(true);
            expect(existsSync(toolLog)).toBe(false);
        });

        it("refuses an id that cannot be a service name, without calling the service manager", () => {
            const result = uninstall("../f9e8d7");

            expect(result.status).toBe(1);
            expect(existsSync(serviceFileIn(REVOKED_SHORT))).toBe(true);
            expect(existsSync(toolLog)).toBe(false);
        });
    }
);

describe("start against a board that refuses the runner's token", () => {
    let home: string;
    let server: Server;
    let apiUrl: string;
    let refusal = "RUNNER_REVOKED";

    const saved = (runnerId: string, registeredAt: string) => ({
        apiUrl,
        runnerId,
        name: runnerId,
        token: `kbl_${runnerId}_secret`,
        registeredAt,
    });

    beforeAll(async () => {
        server = createServer((_request, response) => {
            response.writeHead(HTTP_UNAUTHORIZED, {
                "content-type": "application/json",
            });
            response.end(JSON.stringify({ error: { code: refusal } }));
        });
        await new Promise<void>((resolve) =>
            server.listen(0, "127.0.0.1", resolve)
        );
        apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    beforeEach(async () => {
        home = await mkdtemp(path.join(os.tmpdir(), "runner-revoked-"));
        await mkdir(path.join(home, "runners"), { recursive: true });
        for (const credential of [
            saved("runnerA", "2026-01-01T00:00:00.000Z"),
            saved("runnerB", "2026-01-02T00:00:00.000Z"),
        ]) {
            await writeFile(
                path.join(home, "runners", `${credential.runnerId}.json`),
                JSON.stringify(credential)
            );
        }
    });

    afterEach(async () => {
        await rm(home, { recursive: true, force: true });
    });

    const start = () =>
        new Promise<{ code: number | null; stdout: string }>((resolve) => {
            const child = spawn(
                process.execPath,
                [
                    "--experimental-strip-types",
                    "--disable-warning=ExperimentalWarning",
                    path.join(SOURCE, "cli.ts"),
                    "start",
                    "--home",
                    home,
                    "--min-free-disk",
                    "0",
                ],
                { env: { PATH: process.env.PATH ?? "" } }
            );
            let stdout = "";
            child.stdout.on("data", (chunk: Buffer) => {
                stdout += chunk.toString();
            });
            child.on("close", (code) => resolve({ code, stdout }));
        });

    it("removes the credential of a revoked runner and keeps the others", async () => {
        refusal = "RUNNER_REVOKED";
        const result = await start();

        expect(result.code).toBe(1);
        expect(result.stdout).toContain("runner revogado no board");
        expect(await readdir(path.join(home, "runners"))).toEqual([
            "runnerB.json",
        ]);
    });

    it("removes kept worktrees past their window when it starts", async () => {
        refusal = "RUNNER_TOKEN_INVALID";
        const keptDir = path.join(home, "kept");
        const stale = path.join(home, "worktrees", "stale");
        const fresh = path.join(home, "worktrees", "fresh");
        await mkdir(keptDir, { recursive: true });
        await mkdir(stale, { recursive: true });
        await mkdir(fresh, { recursive: true });
        const mark = (hoursAgo: number) =>
            JSON.stringify({
                repoDir: path.join(home, "no-repo"),
                keptAt: new Date(
                    Date.now() - hoursAgo * MS_PER_HOUR
                ).toISOString(),
            });
        await writeFile(
            path.join(keptDir, "stale.json"),
            mark(PAST_WINDOW_HOURS)
        );
        await writeFile(
            path.join(keptDir, "fresh.json"),
            mark(INSIDE_WINDOW_HOURS)
        );

        await start();

        expect(await readdir(keptDir)).toEqual(["fresh.json"]);
        expect(existsSync(stale)).toBe(false);
        expect(existsSync(fresh)).toBe(true);
    });

    it("keeps the credential when the token is only unknown to this API", async () => {
        refusal = "RUNNER_TOKEN_INVALID";
        const result = await start();

        expect(result.code).toBe(1);
        expect(result.stdout).toContain("RUNNER_TOKEN_INVALID");
        expect((await readdir(path.join(home, "runners"))).sort()).toEqual([
            "runnerA.json",
            "runnerB.json",
        ]);
    });
});

describe("start stopped by the service manager", () => {
    let home: string;
    let server: Server;
    let apiUrl: string;

    beforeAll(async () => {
        server = createServer((_request, response) => {
            response.writeHead(HTTP_OK, { "content-type": "application/json" });
            response.end(JSON.stringify({ data: { job: null } }));
        });
        await new Promise<void>((resolve) =>
            server.listen(0, "127.0.0.1", resolve)
        );
        apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        home = await mkdtemp(path.join(os.tmpdir(), "runner-sigterm-"));
        await mkdir(path.join(home, "runners"), { recursive: true });
        await writeFile(
            path.join(home, "runners", "runnerA.json"),
            JSON.stringify({
                apiUrl,
                runnerId: "runnerA",
                name: "runnerA",
                token: "kbl_runnerA_secret",
                registeredAt: "2026-01-01T00:00:00.000Z",
            })
        );
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
        await rm(home, { recursive: true, force: true });
    });

    it("stops polling on SIGTERM and exits cleanly instead of dying on the signal", async () => {
        const child = spawn(
            process.execPath,
            [
                "--experimental-strip-types",
                "--disable-warning=ExperimentalWarning",
                path.join(SOURCE, "cli.ts"),
                "start",
                "--home",
                home,
                "--min-free-disk",
                "0",
            ],
            { env: { PATH: process.env.PATH ?? "" } }
        );
        let stdout = "";
        const polling = new Promise<void>((resolve) => {
            child.stdout.on("data", (chunk: Buffer) => {
                stdout += chunk.toString();
                if (stdout.includes("buscando trabalho")) {
                    resolve();
                }
            });
        });
        const exited = new Promise<{
            code: number | null;
            signal: NodeJS.Signals | null;
        }>((resolve) =>
            child.on("close", (code, signal) => resolve({ code, signal }))
        );

        await polling;
        child.kill("SIGTERM");
        const result = await exited;

        expect(result).toEqual({ code: 0, signal: null });
        expect(stdout).toContain("encerrando");
    });
});
