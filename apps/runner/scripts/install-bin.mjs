import { execFileSync } from "node:child_process";
import {
    chmod,
    cp,
    lstat,
    mkdir,
    rename,
    rm,
    symlink,
    writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const COMMAND = "agent-board-runner";
const EXECUTABLE_MODE = 0o755;
const PRIVATE_DIR_MODE = 0o700;
const packageDir = path.resolve(import.meta.dirname, "..");

// The same sentence as NATIVE_WINDOWS_REFUSAL in src/hostPlatform.ts, which this script,
// run without TypeScript stripping, cannot import.
if (process.platform === "win32") {
    process.stderr.write(
        "o runner não roda direto no Windows. Abra o Ubuntu do WSL2 (no PowerShell: wsl ~) e rode o comando lá dentro. Se você já está no WSL, o Node em uso é o do Windows: instale o Node dentro do Ubuntu. Passo a passo na aba Windows da Configuração do board.\n"
    );
    process.exit(1);
}

function option(argv, name) {
    const index = argv.indexOf(name);
    return index !== -1 && argv[index + 1]
        ? path.resolve(argv[index + 1])
        : null;
}

function binDir(argv, env) {
    const chosen = option(argv, "--dir");
    if (chosen !== null) {
        return { dir: chosen, onPath: true };
    }
    const inPath = new Set((env.PATH ?? "").split(path.delimiter));
    const localBin = path.join(os.homedir(), ".local", "bin");
    const found = [
        localBin,
        path.join(os.homedir(), "bin"),
        env.PNPM_HOME,
    ].find((candidate) => candidate && inPath.has(candidate));
    return { dir: found ?? localBin, onPath: found !== undefined };
}

/** What to add, and where, for the shell in use. The file is left for the person to edit. */
function pathHint(env) {
    const shell = path.basename(env.SHELL ?? "");
    const bashFile =
        process.platform === "darwin" ? "~/.bash_profile" : "~/.bashrc";
    const file =
        {
            zsh: "~/.zshrc",
            bash: bashFile,
            fish: "~/.config/fish/config.fish",
        }[shell] ?? "~/.profile";
    const addition =
        shell === "fish"
            ? "fish_add_path ~/.local/bin"
            : 'export PATH="$HOME/.local/bin:$PATH"';
    return [
        `~/.local/bin não está no PATH deste terminal. Ponha esta linha em ${file} e abra um terminal novo:`,
        "",
        `  ${addition}`,
    ];
}

function checkoutVersion() {
    const git = (...args) =>
        execFileSync("git", args, { cwd: packageDir, encoding: "utf8" }).trim();
    try {
        const dirty =
            git("status", "--porcelain", "--", ".") === "" ? "" : "+local";
        return `${git("rev-parse", "--short", "HEAD")}${dirty} (${git("rev-parse", "--abbrev-ref", "HEAD")})`;
    } catch {
        return "sem git";
    }
}

/**
 * The runner only imports Node's own modules at run time, so its sources run on their own. A
 * copy keeps the command independent of the checkout: switching branches or deleting the clone
 * does not change the runners already installed. Installing again swaps the copy whole.
 */
async function installCopy(home) {
    const app = path.join(home, "app");
    const next = `${app}.next`;
    const previous = `${app}.previous`;
    await mkdir(home, { recursive: true, mode: PRIVATE_DIR_MODE });
    await rm(next, { recursive: true, force: true });
    await cp(path.join(packageDir, "src"), path.join(next, "src"), {
        recursive: true,
    });
    await cp(path.join(packageDir, "bin"), path.join(next, "bin"), {
        recursive: true,
    });
    await chmod(path.join(next, "bin", COMMAND), EXECUTABLE_MODE);
    await writeFile(path.join(next, "package.json"), '{ "type": "module" }\n');
    const version = `${checkoutVersion()} · instalado em ${new Date().toISOString()}`;
    await writeFile(path.join(next, "VERSION"), `${version}\n`);
    await rm(previous, { recursive: true, force: true });
    await rename(app, previous).catch(() => null);
    await rename(next, app);
    await rm(previous, { recursive: true, force: true });
    return { app, version };
}

async function link(dir, target) {
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, COMMAND);
    const existing = await lstat(file).catch(() => null);
    if (existing !== null && !existing.isSymbolicLink()) {
        throw new Error(`${file} já existe e não é um link; apague antes`);
    }
    if (existing !== null) {
        await rm(file);
    }
    await symlink(target, file);
    return file;
}

const cliArgs = process.argv.slice(2);
const bin = binDir(cliArgs, process.env);
const runnerHome =
    option(cliArgs, "--home") ??
    (process.env.AGENT_BOARD_RUNNER_HOME ||
        path.join(os.homedir(), ".agent-board-runner"));
const installed = await installCopy(runnerHome);
const linkFile = await link(bin.dir, path.join(installed.app, "bin", COMMAND));
process.stdout.write(
    [
        `${COMMAND} ${installed.version}`,
        `cópia em ${installed.app}; comando em ${linkFile}`,
        "terminais com start já abertos seguem na versão anterior até você reiniciá-los",
        ...(bin.onPath ? [] : pathHint(process.env)),
        "",
    ].join("\n")
);
