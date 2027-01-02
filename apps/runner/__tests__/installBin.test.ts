import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
    mkdtemp,
    readdir,
    readFile,
    realpath,
    rm,
    writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { NATIVE_WINDOWS_REFUSAL } from "../src/hostPlatform.ts";

const INSTALL = path.resolve(import.meta.dirname, "../scripts/install-bin.mjs");
let root = "";

afterEach(async () => {
    if (root !== "") {
        await rm(root, { recursive: true, force: true });
    }
});

describe("install-bin", () => {
    it("installs a copy of the runner that runs from any folder, outside the checkout", async () => {
        root = await mkdtemp(
            path.join(await realpath(os.tmpdir()), "runner-bin-")
        );
        const binDir = path.join(root, "bin");
        const home = path.join(root, "home");
        const env = { PATH: process.env.PATH ?? "", HOME: root };

        const installed = spawnSync(
            process.execPath,
            [INSTALL, "--dir", binDir, "--home", home],
            { encoding: "utf8", env }
        );
        expect(installed.status).toBe(0);
        expect(existsSync(path.join(home, "app", "src", "cli.ts"))).toBe(true);
        const version = (
            await readFile(path.join(home, "app", "VERSION"), "utf8")
        ).trim();
        expect(version).toContain("instalado em");

        const command = path.join(binDir, "agent-board-runner");
        const reported = spawnSync(command, ["version"], {
            encoding: "utf8",
            env,
            cwd: root,
        });
        expect(reported.status).toBe(0);
        expect(reported.stdout.trim()).toBe(version);

        const listed = spawnSync(command, ["list", "--home", home], {
            encoding: "utf8",
            env,
            cwd: root,
        });
        expect(listed.status).toBe(0);
        expect(listed.stdout).toContain("nenhum runner registrado");

        const again = spawnSync(
            process.execPath,
            [INSTALL, "--dir", binDir, "--home", home],
            { encoding: "utf8", env }
        );
        expect(again.status).toBe(0);
        expect(existsSync(path.join(home, "app.previous"))).toBe(false);
    });
});

describe("install-bin without a known folder on PATH", () => {
    const install = async (
        env: Record<string, string>,
        nodeArgs: string[] = []
    ) => {
        root = await mkdtemp(
            path.join(await realpath(os.tmpdir()), "runner-bin-")
        );
        const run = () =>
            spawnSync(process.execPath, [...nodeArgs, INSTALL], {
                encoding: "utf8",
                env: { PATH: "/usr/bin:/bin", HOME: root, ...env },
            });
        return { result: run(), run };
    };
    const localCommand = () =>
        path.join(root, ".local", "bin", "agent-board-runner");

    it.each([
        ["/bin/zsh", "~/.zshrc", 'export PATH="$HOME/.local/bin:$PATH"'],
        [
            "/bin/bash",
            process.platform === "darwin" ? "~/.bash_profile" : "~/.bashrc",
            'export PATH="$HOME/.local/bin:$PATH"',
        ],
        [
            "/usr/bin/fish",
            "~/.config/fish/config.fish",
            "fish_add_path ~/.local/bin",
        ],
        ["", "~/.profile", 'export PATH="$HOME/.local/bin:$PATH"'],
    ])(
        "links into ~/.local/bin and prints the line for %s",
        async (shell, file, line) => {
            const { result } = await install({ SHELL: shell });

            expect(result.status).toBe(0);
            expect(result.stdout).toContain(`Ponha esta linha em ${file} `);
            expect(result.stdout).toContain(`\n  ${line}\n`);
            expect(existsSync(localCommand())).toBe(true);
            // Only the copy and the link: no shell file is created or edited.
            expect((await readdir(root)).sort()).toEqual([
                ".agent-board-runner",
                ".local",
            ]);
        }
    );

    it("prints no line when the folder is already on PATH", async () => {
        root = await mkdtemp(
            path.join(await realpath(os.tmpdir()), "runner-bin-")
        );
        const result = spawnSync(process.execPath, [INSTALL], {
            encoding: "utf8",
            env: {
                PATH: `${path.join(root, ".local", "bin")}:/usr/bin:/bin`,
                HOME: root,
            },
        });

        expect(result.status).toBe(0);
        expect(result.stdout).not.toContain("não está no PATH");
    });

    it("refuses a plain file with the command's name and keeps it", async () => {
        const { run } = await install({});
        await rm(localCommand());
        await writeFile(localCommand(), "mine");

        const result = run();

        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain("já existe e não é um link");
        expect(await readFile(localCommand(), "utf8")).toBe("mine");
    });

    it("refuses native Windows before writing, in the CLI's own words", async () => {
        const { result } = await install({}, [
            "--import",
            'data:text/javascript,Object.defineProperty(process,"platform",{value:"win32"})',
        ]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe(`${NATIVE_WINDOWS_REFUSAL}\n`);
        expect(await readdir(root)).toEqual([]);
    });
});
