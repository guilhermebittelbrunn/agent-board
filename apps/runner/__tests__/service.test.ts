import { describe, expect, it } from "vitest";
import type { RunnerConfig } from "../src/config.ts";
import {
    type ExecResult,
    installService,
    launchAgentPlist,
    pickServiceCredential,
    SERVICE_RESTART_DELAY_S,
    SERVICE_STOP_TIMEOUT_S,
    type ServiceDeps,
    type ServicePlatform,
    type ServiceSpec,
    serviceFile,
    serviceInputProblem,
    serviceLabel,
    serviceNodePath,
    servicePlatform,
    serviceStatus,
    systemdUnitName,
    systemdUserUnit,
    uninstallService,
} from "../src/service.ts";

const RUNNER_ID = "a1b2c3d4e5f6g7h8i9j0";
const HOME = "/Users/x/.agent-board-runner";
const NODE = "/Users/x/.nvm/versions/node/v22.12.0/bin/node";
const LOG = `${HOME}/logs/service-a1b2c3.log`;
const PLIST = "/Users/x/Library/LaunchAgents/agent-board-runner.a1b2c3.plist";
const UNIT = "/Users/x/.config/systemd/user/agent-board-runner-a1b2c3.service";
const UID = 501;
const LAUNCHD_SERVICE = `gui/${UID}/agent-board-runner.a1b2c3`;
const SERVICE_PID = 4242;
const TERMINAL_PID = 777;
// (60 s de ExitTimeOut + 5 s de margem) consultados a cada 500 ms.
const LAUNCHD_POLLS_IN_65_S = 130;

const spec = (overrides: Partial<ServiceSpec> = {}): ServiceSpec => ({
    platform: "darwin",
    runnerId: RUNNER_ID,
    runnerName: "macbook",
    home: HOME,
    nodePath: NODE,
    cliPath: `${HOME}/app/src/cli.ts`,
    pathEnv: "/Users/x/.local/bin:/usr/bin:/bin",
    slots: 1,
    ...overrides,
});

type Answer = Partial<ExecResult>;

function fakeDeps(
    options: {
        files?: Record<string, string>;
        holder?: number | null;
        answer?: (file: string, args: string[]) => Answer | undefined;
        existing?: string[];
    } = {}
) {
    const files = new Map(Object.entries(options.files ?? {}));
    const calls: string[] = [];
    const dirs: string[] = [];
    const deps: ServiceDeps = {
        exec: (file, args) => {
            calls.push([file, ...args].join(" "));
            const answer = options.answer?.(file, args) ?? {};
            return Promise.resolve({
                code: 0,
                stdout: "",
                stderr: "",
                ...answer,
            });
        },
        readFile: (file) => Promise.resolve(files.get(file) ?? null),
        writeFile: (file, content) => {
            files.set(file, content);
            return Promise.resolve();
        },
        rm: (file) => {
            files.delete(file);
            return Promise.resolve();
        },
        mkdir: (dir) => {
            dirs.push(dir);
            return Promise.resolve();
        },
        exists: (file) =>
            files.has(file) || (options.existing ?? []).includes(file),
        holder: () => options.holder ?? null,
        sleep: () => Promise.resolve(),
        uid: UID,
        user: "x",
        homedir: "/Users/x",
        xdgConfigHome: undefined,
        wsl: false,
        systemdBooted: true,
    };
    return { deps, files, calls, dirs };
}

/** `launchctl print` succeeds while the job is loaded; `bootout` unloads it. */
function launchd(initiallyLoaded: boolean, pid: number | null = null) {
    let loaded = initiallyLoaded;
    return (file: string, args: string[]): Answer | undefined => {
        if (file !== "launchctl") {
            return;
        }
        if (args[0] === "bootout") {
            const wasLoaded = loaded;
            loaded = false;
            return wasLoaded ? {} : { code: 3, stderr: "No such process" };
        }
        if (args[0] === "bootstrap") {
            loaded = true;
            return {};
        }
        if (args[0] === "print") {
            return loaded
                ? {
                      stdout: `${LAUNCHD_SERVICE} = {\n\tstate = running\n\tpid = ${pid ?? SERVICE_PID}\n}`,
                  }
                : { code: 113, stderr: "Could not find service" };
        }
    };
}

describe("service names and files", () => {
    it("names the launchd label and the systemd unit after the runner's short id", () => {
        expect(serviceLabel(RUNNER_ID)).toBe("agent-board-runner.a1b2c3");
        expect(systemdUnitName(RUNNER_ID)).toBe(
            "agent-board-runner-a1b2c3.service"
        );
    });

    it("puts the plist in LaunchAgents and the unit in the user's systemd folder", () => {
        const { deps } = fakeDeps();
        expect(
            serviceFile({ platform: "darwin", runnerId: RUNNER_ID }, deps)
        ).toBe(PLIST);
        expect(
            serviceFile({ platform: "linux", runnerId: RUNNER_ID }, deps)
        ).toBe(UNIT);
        expect(
            serviceFile(
                { platform: "linux", runnerId: RUNNER_ID },
                { ...deps, xdgConfigHome: "/cfg" }
            )
        ).toBe("/cfg/systemd/user/agent-board-runner-a1b2c3.service");
    });

    it("only knows macOS and Linux", () => {
        expect(servicePlatform("darwin")).toBe("darwin");
        expect(servicePlatform("linux")).toBe("linux");
        expect(servicePlatform("win32")).toBeNull();
    });
});

describe("launchAgentPlist", () => {
    it("runs start for this runner with the install's Node and PATH, restarting and logging", () => {
        const plist = launchAgentPlist(spec());

        expect(plist).toContain(
            "<key>Label</key><string>agent-board-runner.a1b2c3</string>"
        );
        expect(plist).toContain(
            [
                `        <string>${NODE}</string>`,
                "        <string>--experimental-strip-types</string>",
                "        <string>--disable-warning=ExperimentalWarning</string>",
                `        <string>${HOME}/app/src/cli.ts</string>`,
                "        <string>start</string>",
                "        <string>--runner</string>",
                `        <string>${RUNNER_ID}</string>`,
                "        <string>--home</string>",
                `        <string>${HOME}</string>`,
            ].join("\n")
        );
        expect(plist).toContain(
            "<key>PATH</key><string>/Users/x/.local/bin:/usr/bin:/bin</string>"
        );
        expect(plist).toContain("<key>KeepAlive</key><true/>");
        expect(plist).toContain("<key>RunAtLoad</key><true/>");
        expect(plist).toContain(
            `<key>ThrottleInterval</key><integer>${SERVICE_RESTART_DELAY_S}</integer>`
        );
        expect(plist).toContain(
            `<key>ExitTimeOut</key><integer>${SERVICE_STOP_TIMEOUT_S}</integer>`
        );
        expect(plist).toContain(
            `<key>StandardOutPath</key><string>${LOG}</string>`
        );
        expect(plist).toContain(
            `<key>StandardErrorPath</key><string>${LOG}</string>`
        );
    });

    it("escapes XML in every value", () => {
        const plist = launchAgentPlist(
            spec({ home: "/Users/R&D <x>", pathEnv: "/a&b:/c<d" })
        );

        expect(plist).toContain("<string>/Users/R&amp;D &lt;x&gt;</string>");
        expect(plist).toContain("<string>/a&amp;b:/c&lt;d</string>");
        expect(plist).not.toContain("R&D");
    });

    it("reads back the Node it wrote, escaped or not", () => {
        expect(serviceNodePath("darwin", launchAgentPlist(spec()))).toBe(NODE);
        expect(
            serviceNodePath(
                "darwin",
                launchAgentPlist(spec({ nodePath: "/opt/a&b/node" }))
            )
        ).toBe("/opt/a&b/node");
    });
});

describe("systemdUserUnit", () => {
    const linux = (overrides: Partial<ServiceSpec> = {}) =>
        spec({
            platform: "linux",
            home: "/home/x/.agent-board-runner",
            nodePath: "/home/x/.nvm/versions/node/v22.12.0/bin/node",
            cliPath: "/home/x/.agent-board-runner/app/src/cli.ts",
            pathEnv: "/home/x/.local/bin:/usr/bin",
            ...overrides,
        });

    it("writes --slots into the unit only above one", () => {
        expect(systemdUserUnit(linux())).not.toContain("--slots");
        expect(systemdUserUnit(linux({ slots: 3 }))).toContain(
            "--home /home/x/.agent-board-runner --slots 3"
        );
    });

    it("restarts always, stops the runner first and the cgroup last, and appends to the log", () => {
        const unit = systemdUserUnit(linux());

        expect(unit).toContain(
            "Description=agent-board runner macbook (a1b2c3)"
        );
        expect(unit).toContain(
            `ExecStart=/home/x/.nvm/versions/node/v22.12.0/bin/node --experimental-strip-types --disable-warning=ExperimentalWarning /home/x/.agent-board-runner/app/src/cli.ts start --runner ${RUNNER_ID} --home /home/x/.agent-board-runner`
        );
        expect(unit).toContain(
            'Environment="PATH=/home/x/.local/bin:/usr/bin"'
        );
        expect(unit).toContain("Restart=always");
        expect(unit).toContain(`RestartSec=${SERVICE_RESTART_DELAY_S}`);
        expect(unit).toContain("KillMode=mixed");
        expect(unit).toContain(`TimeoutStopSec=${SERVICE_STOP_TIMEOUT_S}`);
        expect(unit).toContain(
            "StandardOutput=append:/home/x/.agent-board-runner/logs/service-a1b2c3.log"
        );
        expect(unit).toContain("WantedBy=default.target");
    });

    it("quotes words with spaces and doubles % and $ so systemd keeps them literal", () => {
        const unit = systemdUserUnit(
            linux({
                home: "/home/x/my runner",
                nodePath: "/opt/node 100%/node",
                pathEnv: "/opt/50%:/usr/bin",
                cliPath: "/home/x/$app/cli.ts",
            })
        );

        expect(unit).toContain('ExecStart="/opt/node 100%%/node" ');
        expect(unit).toContain('"/home/x/$$app/cli.ts" start');
        expect(unit).toContain('--home "/home/x/my runner"');
        expect(unit).toContain('Environment="PATH=/opt/50%%:/usr/bin"');
        expect(unit).toContain("WorkingDirectory=/home/x/my runner");
    });

    it("reads back the Node it wrote, quoted or not", () => {
        expect(serviceNodePath("linux", systemdUserUnit(linux()))).toBe(
            "/home/x/.nvm/versions/node/v22.12.0/bin/node"
        );
        expect(
            serviceNodePath(
                "linux",
                systemdUserUnit(linux({ nodePath: '/opt/node 100%/"n"$' }))
            )
        ).toBe('/opt/node 100%/"n"$');
    });
});

describe("pickServiceCredential", () => {
    const credential = (runnerId: string, name: string): RunnerConfig => ({
        apiUrl: "http://localhost:3002",
        runnerId,
        name,
        token: "kbl_x",
        registeredAt: "2026-01-01T00:00:00.000Z",
    });
    const two = [credential("aaa111", "mac"), credential("bbb222", "linux")];

    it("takes the only runner without --runner", () => {
        expect(
            pickServiceCredential([two[0] as RunnerConfig], null)
        ).toMatchObject({ ok: true, credential: { runnerId: "aaa111" } });
    });

    it("asks for --runner when the machine has several", () => {
        expect(pickServiceCredential(two, null)).toEqual({
            ok: false,
            reason: "needs_runner",
        });
    });

    it("finds the runner by name or id prefix, even one already running", () => {
        expect(pickServiceCredential(two, "linux")).toMatchObject({
            ok: true,
            credential: { runnerId: "bbb222" },
        });
        expect(pickServiceCredential(two, "aaa")).toMatchObject({
            ok: true,
            credential: { runnerId: "aaa111" },
        });
    });

    it("refuses an unknown runner and an empty machine", () => {
        expect(pickServiceCredential(two, "zzz")).toEqual({
            ok: false,
            reason: "not_found",
        });
        expect(pickServiceCredential([], null)).toEqual({
            ok: false,
            reason: "none",
        });
    });
});

describe("installService on macOS", () => {
    it("writes the plist, boots out any old job and bootstraps it in the user's GUI domain", async () => {
        const { deps, files, calls, dirs } = fakeDeps({
            answer: launchd(false),
        });

        const report = await installService(spec(), deps);

        expect(report.ok).toBe(true);
        expect(files.get(PLIST)).toBe(launchAgentPlist(spec()));
        expect(dirs).toEqual(["/Users/x/Library/LaunchAgents", `${HOME}/logs`]);
        expect(calls).toEqual([
            `launchctl bootout ${LAUNCHD_SERVICE}`,
            `launchctl print ${LAUNCHD_SERVICE}`,
            `launchctl bootstrap gui/${UID} ${PLIST}`,
        ]);
        expect(report.lines[0]).toBe(
            `serviço agent-board-runner.a1b2c3 instalado para macbook (id a1b2c3); log em ${LOG}. Ele sobe sozinho no login e volta se cair.`
        );
        expect(report.lines).toHaveLength(1);
    });

    it("reinstalls over its own running job and says it restarted", async () => {
        const { deps, calls } = fakeDeps({
            files: { [PLIST]: "old" },
            holder: SERVICE_PID,
            answer: launchd(true),
        });

        const report = await installService(spec(), deps);

        expect(report.ok).toBe(true);
        expect(report.lines).toContain(
            "serviço já existia; reiniciado com esta versão"
        );
        expect(calls).toContain(`launchctl bootout ${LAUNCHD_SERVICE}`);
        expect(calls.at(-1)).toBe(`launchctl bootstrap gui/${UID} ${PLIST}`);
    });

    it("waits for launchd to let go of the old job before bootstrapping", async () => {
        const PRINTS_WHILE_STOPPING = 3;
        let printsWhileStopping = PRINTS_WHILE_STOPPING;
        const base = launchd(true);
        const { deps, calls } = fakeDeps({
            files: { [PLIST]: "old" },
            holder: SERVICE_PID,
            answer: (file, args) => {
                if (
                    args[0] === "print" &&
                    calls.includes(`launchctl bootout ${LAUNCHD_SERVICE}`)
                ) {
                    printsWhileStopping -= 1;
                    if (printsWhileStopping >= 0) {
                        return { stdout: "state = stopping" };
                    }
                }
                return base(file, args);
            },
        });

        await installService(spec(), deps);

        const bootoutAt = calls.indexOf(`launchctl bootout ${LAUNCHD_SERVICE}`);
        const printsAfter = calls
            .slice(bootoutAt)
            .filter((call) => call.startsWith("launchctl print"));
        expect(printsAfter).toHaveLength(PRINTS_WHILE_STOPPING + 1);
        expect(calls.at(-1)).toBe(`launchctl bootstrap gui/${UID} ${PLIST}`);
    });

    it("refuses while the runner runs in a terminal, and writes nothing", async () => {
        const { deps, files, calls } = fakeDeps({
            holder: TERMINAL_PID,
            answer: launchd(false),
        });

        const report = await installService(spec(), deps);

        expect(report.ok).toBe(false);
        expect(report.lines[0]).toContain(
            `está rodando num terminal (pid ${TERMINAL_PID})`
        );
        expect(files.size).toBe(0);
        expect(calls.some((call) => call.includes("bootstrap"))).toBe(false);
    });

    it("refuses a terminal runner even when the service is loaded with another pid", async () => {
        const { deps } = fakeDeps({
            holder: TERMINAL_PID,
            answer: launchd(true, SERVICE_PID),
        });

        const report = await installService(spec(), deps);

        expect(report.ok).toBe(false);
    });

    it("reports a failed bootstrap with launchctl's message", async () => {
        const { deps } = fakeDeps({
            answer: (file, args) =>
                args[0] === "bootstrap"
                    ? {
                          code: 5,
                          stderr: "Bootstrap failed: 5: Input/output error\n",
                      }
                    : launchd(false)(file, args),
        });

        const report = await installService(spec(), deps);

        expect(report).toEqual({
            ok: false,
            lines: [
                `launchctl bootstrap gui/${UID} falhou (código 5): Bootstrap failed: 5: Input/output error`,
            ],
        });
    });
});

describe("installService on Linux", () => {
    const linux = spec({ platform: "linux" });
    const unit = "agent-board-runner-a1b2c3.service";

    it("writes the unit, reloads, enables and restarts it", async () => {
        const { deps, files, calls } = fakeDeps({
            answer: (file) =>
                file === "loginctl" ? { stdout: "Linger=yes\n" } : undefined,
        });

        const report = await installService(linux, deps);

        expect(report.ok).toBe(true);
        expect(files.get(UNIT)).toBe(systemdUserUnit(linux));
        expect(calls).toEqual([
            "systemctl --user show -p Version --value",
            "systemctl --user daemon-reload",
            `systemctl --user enable ${unit}`,
            `systemctl --user restart ${unit}`,
            "loginctl show-user x -p Linger",
        ]);
        expect(report.lines).toHaveLength(1);
    });

    it("prints the linger command when the user has no linger", async () => {
        const { deps } = fakeDeps({
            answer: (file) =>
                file === "loginctl" ? { stdout: "Linger=no\n" } : undefined,
        });

        const report = await installService(linux, deps);

        expect(report.lines).toContain(
            "para o serviço subir sem login, rode uma vez: loginctl enable-linger x"
        );
    });

    it("stops at the first systemctl step that fails", async () => {
        const { deps, calls } = fakeDeps({
            answer: (_file, args) =>
                args[1] === "enable"
                    ? { code: 1, stderr: "Failed to connect to bus" }
                    : undefined,
        });

        const report = await installService(linux, deps);

        expect(report.ok).toBe(false);
        expect(report.lines[0]).toContain(
            `systemctl --user enable ${unit} falhou (código 1): Failed to connect to bus`
        );
        expect(calls.some((call) => call.includes("restart"))).toBe(false);
    });

    it.each([
        {
            name: "no systemd running",
            wsl: false,
            systemdBooted: false,
            message:
                "o systemd não está rodando nesta máquina, então o serviço não foi instalado. Deixe agent-board-runner start aberto num terminal.",
        },
        {
            name: "WSL with systemd off",
            wsl: true,
            systemdBooted: false,
            message:
                "o systemd está desligado neste WSL, então o serviço não foi instalado. Ponha systemd=true na seção [boot] de /etc/wsl.conf, rode wsl --shutdown no PowerShell e abra o Ubuntu de novo.",
        },
        {
            name: "no user bus",
            wsl: false,
            systemdBooted: true,
            message:
                "o systemd do seu usuário não respondeu (Failed to connect to bus: No medium found), então o serviço não foi instalado. Isso acontece em sessão aberta com su ou sudo: entre direto com o seu usuário e rode de novo.",
        },
        {
            name: "WSL with systemd on and no user bus",
            wsl: true,
            systemdBooted: true,
            message:
                "o systemd do seu usuário não respondeu (Failed to connect to bus: No medium found), então o serviço não foi instalado. Isso acontece em sessão aberta com su ou sudo: entre direto com o seu usuário e rode de novo.",
        },
    ])("writes nothing with $name", async ({ wsl, systemdBooted, message }) => {
        const { deps, files, dirs } = fakeDeps({
            answer: (file) =>
                file === "systemctl"
                    ? {
                          code: 1,
                          stderr: "Failed to connect to bus: No medium found\n",
                      }
                    : undefined,
        });

        const report = await installService(linux, {
            ...deps,
            wsl,
            systemdBooted,
        });

        expect(report).toEqual({ ok: false, lines: [message] });
        expect(files.size).toBe(0);
        expect(dirs).toEqual([]);
    });

    it("compares the terminal's pid with the unit's MainPID", async () => {
        const { deps } = fakeDeps({
            holder: SERVICE_PID,
            answer: (_file, args) =>
                args[1] === "show" ? { stdout: `${SERVICE_PID}\n` } : undefined,
        });

        expect((await installService(linux, deps)).ok).toBe(true);
    });
});

describe("uninstallService", () => {
    const target = (platform: ServicePlatform) => ({
        platform,
        runnerId: RUNNER_ID,
        runnerName: "macbook",
        home: HOME,
    });

    it("boots the job out and deletes the plist on macOS", async () => {
        const { deps, files, calls } = fakeDeps({
            files: { [PLIST]: "plist" },
            answer: launchd(true),
        });

        const report = await uninstallService(target("darwin"), deps);

        expect(report.ok).toBe(true);
        expect(files.has(PLIST)).toBe(false);
        expect(calls).toContain(`launchctl bootout ${LAUNCHD_SERVICE}`);
        expect(report.lines[0]).toBe(
            "serviço agent-board-runner.a1b2c3 removido; se o runner estava numa etapa, ela foi reportada como interrompida"
        );
        expect(
            calls.indexOf(`launchctl print ${LAUNCHD_SERVICE}`)
        ).toBeGreaterThan(
            calls.indexOf(`launchctl bootout ${LAUNCHD_SERVICE}`)
        );
    });

    it("still deletes the plist when launchd no longer knows the job", async () => {
        const { deps, files } = fakeDeps({
            files: { [PLIST]: "plist" },
            answer: launchd(false),
        });

        expect((await uninstallService(target("darwin"), deps)).ok).toBe(true);
        expect(files.has(PLIST)).toBe(false);
    });

    it("disables and stops the unit, deletes it and reloads on Linux", async () => {
        const { deps, files, calls } = fakeDeps({ files: { [UNIT]: "unit" } });

        await uninstallService(target("linux"), deps);

        expect(files.has(UNIT)).toBe(false);
        expect(calls).toEqual([
            "systemctl --user disable --now agent-board-runner-a1b2c3.service",
            "systemctl --user daemon-reload",
        ]);
    });

    it("deletes the plist and says so when launchd never lets go of the job", async () => {
        const { deps, files, calls } = fakeDeps({
            files: { [PLIST]: "plist" },
            answer: (file, args) =>
                file === "launchctl" && args[0] === "print"
                    ? { stdout: "state = running\n\tpid = 4242" }
                    : {},
        });

        const report = await uninstallService(target("darwin"), deps);

        expect(report.ok).toBe(true);
        expect(files.has(PLIST)).toBe(false);
        expect(report.lines).toEqual([
            "serviço agent-board-runner.a1b2c3 removido; se o runner estava numa etapa, ela foi reportada como interrompida",
            "o launchd não encerrou o runner em 65 s; confira com agent-board-runner service status",
        ]);
        expect(
            calls.filter(
                (call) => call === `launchctl print ${LAUNCHD_SERVICE}`
            )
        ).toHaveLength(LAUNCHD_POLLS_IN_65_S);
    });

    it("says there is nothing to remove", async () => {
        const { deps, calls } = fakeDeps({ answer: launchd(false) });

        const report = await uninstallService(target("darwin"), deps);

        expect(report.lines[0]).toBe(
            "nenhum serviço instalado para macbook (id a1b2c3)"
        );
        expect(calls.some((call) => call.includes("bootout"))).toBe(false);
    });
});

describe("serviceStatus", () => {
    const target = (platform: ServicePlatform) => ({
        platform,
        runnerId: RUNNER_ID,
        runnerName: "macbook",
        home: HOME,
    });

    it("reports a runner without a service", async () => {
        const { deps } = fakeDeps();

        const report = await serviceStatus(target("darwin"), deps);

        expect(report.lines).toEqual([
            "macbook (id a1b2c3) · sem serviço · parado",
        ]);
    });

    it("reports an installed, loaded and running service with its log", async () => {
        const { deps } = fakeDeps({
            files: { [PLIST]: launchAgentPlist(spec()) },
            holder: SERVICE_PID,
            answer: launchd(true),
            existing: [NODE],
        });

        const report = await serviceStatus(target("darwin"), deps);

        expect(report.lines).toEqual([
            `macbook (id a1b2c3) · serviço instalado · carregado · rodando (pid ${SERVICE_PID}) · log ${LOG}`,
        ]);
    });

    it("warns when the Node written in the service is gone", async () => {
        const { deps } = fakeDeps({
            files: { [PLIST]: launchAgentPlist(spec()) },
            answer: launchd(false),
        });

        const report = await serviceStatus(target("darwin"), deps);

        expect(report.lines[0]).toContain("não carregado · parado");
        expect(report.lines[1]).toBe(
            `o Node gravado no serviço (${NODE}) não existe mais; rode agent-board-runner service install de novo`
        );
    });

    it("reports an inactive unit and the missing linger on Linux", async () => {
        const linuxSpec = spec({ platform: "linux" });
        const { deps } = fakeDeps({
            files: { [UNIT]: systemdUserUnit(linuxSpec) },
            existing: [NODE],
            answer: (file, args) => {
                if (file === "loginctl") {
                    return { stdout: "Linger=no\n" };
                }
                return args[1] === "is-active"
                    ? { code: 3, stdout: "inactive\n" }
                    : undefined;
            },
        });

        const report = await serviceStatus(target("linux"), deps);

        expect(report.lines[0]).toContain("serviço instalado · não carregado");
        expect(report.lines[1]).toContain("loginctl enable-linger x");
    });
});

describe("serviceInputProblem", () => {
    it.each([
        ["um id com barra", spec({ runnerId: "../../evil" })],
        ["um id vazio", spec({ runnerId: "" })],
        [
            "um nome com quebra de linha",
            spec({ runnerName: "mac\nExecStartPre=/bin/sh" }),
        ],
        ["uma pasta com quebra de linha", spec({ home: "/tmp/x\ny" })],
        [
            "um PATH com caractere de controle",
            spec({ pathEnv: "/usr/bin\u0007" }),
        ],
        ["um Node com quebra de linha", spec({ nodePath: "/usr/bin/node\n" })],
    ])(
        "install recusa %s sem escrever arquivo nem chamar exec",
        async (_label, input) => {
            for (const platform of ["darwin", "linux"] as const) {
                const { deps, files, calls, dirs } = fakeDeps();

                const report = await installService(
                    { ...input, platform },
                    deps
                );

                expect(report.ok).toBe(false);
                expect(report.lines).toHaveLength(1);
                expect(files.size).toBe(0);
                expect(calls).toEqual([]);
                expect(dirs).toEqual([]);
            }
        }
    );

    it("uninstall e status recusam um id com barra sem tocar em arquivo nem chamar exec", async () => {
        const target = {
            platform: "darwin" as const,
            runnerId: "a1b2c3/../../x",
            runnerName: "macbook",
            home: HOME,
        };
        const { deps, files, calls } = fakeDeps({
            files: { [PLIST]: "plist" },
        });

        const removed = await uninstallService(target, deps);
        const status = await serviceStatus(target, deps);

        expect(removed.ok).toBe(false);
        expect(status.ok).toBe(false);
        expect(removed.lines[0]).toContain("não serve como nome de serviço");
        expect(files.has(PLIST)).toBe(true);
        expect(calls).toEqual([]);
    });

    it("aceita os valores do caminho normal", () => {
        expect(serviceInputProblem(spec())).toBeNull();
        expect(
            serviceInputProblem(
                spec({ home: "/Users/x/a & <b>", runnerName: "mac book 100%" })
            )
        ).toBeNull();
    });
});
