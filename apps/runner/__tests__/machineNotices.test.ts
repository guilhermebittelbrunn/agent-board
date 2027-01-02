import {
    chmod,
    mkdtemp,
    readFile,
    realpath,
    rm,
    writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    checkGitCredential,
    machineNotices,
    type NoticeDeps,
} from "../src/machineNotices.ts";

const FOUND = "git: credencial para https://github.com encontrada";
const HELPER_TIMEOUT_MS = 2000;
const EXECUTABLE_MODE = 0o755;

const deps = (overrides: Partial<NoticeDeps> = {}): NoticeDeps => ({
    platform: "darwin",
    wsl: false,
    systemdBooted: true,
    exec: () => Promise.resolve({ code: 0, stdout: "", stderr: "" }),
    find: (bin) => `/usr/bin/${path.basename(bin)}`,
    gitCredential: () => Promise.resolve("found"),
    ...overrides,
});

describe("machineNotices", () => {
    it("only reports the credential on a Mac that is ready", async () => {
        expect(await machineNotices(deps())).toEqual([FOUND]);
    });

    it("warns about a missing credential and about one it could not check", async () => {
        expect(
            await machineNotices(
                deps({ gitCredential: () => Promise.resolve("missing") })
            )
        ).toEqual([
            "aviso: git sem credencial para https://github.com; rode gh auth login e gh auth setup-git",
        ]);
        expect(
            await machineNotices(
                deps({ gitCredential: () => Promise.resolve("timeout") })
            )
        ).toEqual(["aviso: não deu para conferir a credencial do git em 5 s"]);
    });

    it("does not ask for a credential without git", async () => {
        const gitCredential = vi.fn();
        const lines = await machineNotices(
            deps({
                find: (bin) => (bin === "git" ? null : bin),
                gitCredential,
            })
        );

        expect(lines).toEqual([]);
        expect(gitCredential).not.toHaveBeenCalled();
    });

    it("warns about the missing sandbox tools on Linux", async () => {
        const lines = await machineNotices(
            deps({
                platform: "linux",
                find: (bin) => (bin === "bwrap" ? null : `/usr/bin/${bin}`),
            })
        );

        expect(lines).toHaveLength(2);
        expect(lines[1]).toContain("aviso: sandbox indisponível. Falta bwrap");
    });

    it("warns about systemd without saying a service was refused", async () => {
        const lines = await machineNotices(
            deps({ platform: "linux", systemdBooted: false })
        );

        expect(lines).toEqual([
            FOUND,
            "aviso: o systemd não está rodando nesta máquina. Deixe agent-board-runner start aberto num terminal.",
        ]);
    });

    it("warns about each Node tool that comes from Windows inside WSL", async () => {
        const lines = await machineNotices(
            deps({
                platform: "linux",
                wsl: true,
                find: (bin) =>
                    bin === "npm"
                        ? "/mnt/c/Program Files/nodejs/npm"
                        : `/usr/bin/${bin}`,
            })
        );

        expect(lines).toEqual([
            FOUND,
            "aviso: npm em uso é o do Windows (/mnt/c/Program Files/nodejs/npm); instale o Node dentro do Ubuntu",
        ]);
    });
});

describe("checkGitCredential", () => {
    let root = "";

    afterEach(async () => {
        await rm(root, { recursive: true, force: true });
    });

    /** A fake `git` first in PATH, so no real credential of this machine is ever read. */
    const withGit = async (script: string) => {
        root = await mkdtemp(
            path.join(await realpath(os.tmpdir()), "runner-git-")
        );
        const git = path.join(root, "git");
        await writeFile(git, `#!/bin/sh\n${script}\n`);
        await chmod(git, EXECUTABLE_MODE);
        return { PATH: `${root}:/usr/bin:/bin`, ROOT: root };
    };

    it("asks without prompts and reads only the exit code", async () => {
        const env = await withGit(
            'cat > "$ROOT/input"; echo "$GIT_TERMINAL_PROMPT|$GIT_ASKPASS|$GCM_INTERACTIVE|$*" > "$ROOT/seen"; echo password=fake-secret'
        );
        const written = vi.spyOn(process.stdout, "write");

        expect(await checkGitCredential(env)).toBe("found");
        expect(await readFile(path.join(root, "input"), "utf8")).toBe(
            "protocol=https\nhost=github.com\n\n"
        );
        expect(await readFile(path.join(root, "seen"), "utf8")).toBe(
            "0||never|credential fill\n"
        );
        expect(JSON.stringify(written.mock.calls)).not.toContain("fake-secret");
        written.mockRestore();
    });

    it("reads a failure as a missing credential", async () => {
        const env = await withGit("exit 128");

        expect(await checkGitCredential(env)).toBe("missing");
    });

    it("kills a helper that does not answer, not only git", async () => {
        const env = await withGit('sleep 30 & echo $! > "$ROOT/helper"; wait');

        expect(await checkGitCredential(env, HELPER_TIMEOUT_MS)).toBe(
            "timeout"
        );
        const helper = Number(
            await readFile(path.join(root, "helper"), "utf8")
        );
        await vi.waitFor(() => expect(() => process.kill(helper, 0)).toThrow());
    });

    it("still answers when the group is already gone at the time limit", async () => {
        const env = await withGit("exec sleep 30");
        const kill = vi.spyOn(process, "kill").mockImplementationOnce(() => {
            throw new Error("ESRCH");
        });

        expect(await checkGitCredential(env, HELPER_TIMEOUT_MS)).toBe(
            "timeout"
        );
        expect(kill).toHaveBeenCalledOnce();
        kill.mockRestore();
    });
});
