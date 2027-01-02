import type { globalTranslations } from "@repo/internationalization/translations/global";
import type { MachineSystem } from "./machineSystem";
import { RUNNER_SETUP_COMMANDS } from "./runnerCommands";

type RegisterCopy =
    (typeof globalTranslations)[keyof typeof globalTranslations]["apps"]["app"]["pages"]["common"]["boards"]["credentials"]["register"];

export type MachineTerminal = keyof RegisterCopy["terminals"];

export type GuideCommand = { command: string; terminal?: MachineTerminal };

export type GuideItem<Id extends string> = {
    id: Id;
    commands: GuideCommand[];
    link?: string;
};

export type RunnerProblemId = keyof RegisterCopy["problems"]["items"];

export type RunnerProblem = GuideItem<RunnerProblemId>;

export type RunnerGuide = {
    /** Absent where the runner runs natively. */
    wsl?: GuideItem<keyof RegisterCopy["wsl"]["items"]>[];
    prerequisites: GuideItem<keyof RegisterCopy["prerequisites"]["items"]>[];
    /** The terminal of every command the three systems share. */
    terminal?: MachineTerminal;
    clone: string;
    linger?: string;
    problems: RunnerProblem[];
};

const LINKS = {
    brew: "https://brew.sh",
    githubCli: "https://cli.github.com",
    nvm: "https://github.com/nvm-sh/nvm",
    claudeSetup: "https://code.claude.com/docs/en/setup",
    claudeInstallTroubleshoot:
        "https://code.claude.com/docs/en/troubleshoot-install",
    sandbox: "https://code.claude.com/docs/en/sandboxing",
    sandboxTroubleshoot:
        "https://code.claude.com/docs/en/sandbox-troubleshooting",
    wslInstall: "https://learn.microsoft.com/en-us/windows/wsl/install",
    wslSystemd: "https://learn.microsoft.com/en-us/windows/wsl/systemd",
};

const NVM_INSTALL =
    "curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash";
const NODE_INSTALL = "nvm install 22 && npm install -g pnpm@10";
const CLAUDE_INSTALL = "curl -fsSL https://claude.ai/install.sh | bash";
const CLAUDE_LOGIN = "claude auth login";
const GITHUB_LOGIN =
    "gh auth login --hostname github.com --git-protocol https --web && gh auth setup-git";
const APT_TOOLS = "sudo apt-get update && sudo apt-get install -y git curl gh";
const APT_SANDBOX = "sudo apt-get install -y bubblewrap socat";
const LINGER = 'sudo loginctl enable-linger "$USER"';
// Ubuntu 24.04 denies user namespaces through AppArmor; this profile lifts it for bwrap alone.
const APPARMOR_PROFILE = `sudo tee /etc/apparmor.d/bwrap > /dev/null <<'EOF'
abi <abi/4.0>,
include <tunables/global>

profile bwrap /usr/bin/bwrap flags=(unconfined) {
  userns,
  include if exists <local/bwrap>
}
EOF
sudo systemctl reload apparmor`;
const addToPath = (shellFile: string) =>
    `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ${shellFile} && source ${shellFile}`;
// Claude's installer leaves PATH alone, so without the middle command the login is not found.
const claudeSetup = (shellFile: string) => [
    CLAUDE_INSTALL,
    addToPath(shellFile),
    CLAUDE_LOGIN,
];
const WINDOWS_CLONE = `cd ~ && ${RUNNER_SETUP_COMMANDS.clone}`;

const on = (
    terminal: MachineTerminal | undefined,
    ...commands: string[]
): GuideCommand[] => commands.map((command) => ({ command, terminal }));

const accountItems = (
    shellFile: string,
    terminal?: MachineTerminal
): RunnerGuide["prerequisites"] => [
    {
        id: "claude",
        commands: on(terminal, ...claudeSetup(shellFile)),
        link: LINKS.claudeSetup,
    },
    {
        id: "github",
        commands: on(terminal, GITHUB_LOGIN),
        link: LINKS.githubCli,
    },
];

const linuxPrerequisites = (
    toolsId: "toolsLinux" | "toolsWindows",
    terminal?: MachineTerminal
): RunnerGuide["prerequisites"] => [
    {
        id: toolsId,
        commands: on(terminal, APT_TOOLS),
        link: LINKS.githubCli,
    },
    {
        id: "node",
        commands: on(terminal, NVM_INSTALL, NODE_INSTALL),
        link: LINKS.nvm,
    },
    ...accountItems("~/.bashrc", terminal),
    {
        id: "sandbox",
        commands: on(terminal, APT_SANDBOX),
        link: LINKS.sandbox,
    },
];

const commonProblems = (
    shellFile: string,
    terminal?: MachineTerminal
): RunnerProblem[] => [
    {
        id: "commandNotFound",
        commands: on(terminal, addToPath(shellFile)),
    },
    { id: "gitCredential", commands: on(terminal, GITHUB_LOGIN) },
    {
        id: "claudeCode",
        commands: on(terminal, ...claudeSetup(shellFile)),
        link: LINKS.claudeInstallTroubleshoot,
    },
    {
        id: "oldNode",
        commands: on(terminal, "nvm install 22 && nvm alias default 22"),
    },
    { id: "expiredCode", commands: [] },
    {
        id: "runnerInTerminal",
        commands: on(terminal, RUNNER_SETUP_COMMANDS.service),
    },
    {
        id: "serviceStaleNode",
        commands: on(terminal, RUNNER_SETUP_COMMANDS.service),
    },
];

export const RUNNER_GUIDES: Record<MachineSystem, RunnerGuide> = {
    macos: {
        prerequisites: [
            {
                id: "toolsMacos",
                commands: on(undefined, "brew install git gh"),
                link: LINKS.brew,
            },
            {
                id: "node",
                // The nvm script only edits a shell file that already exists.
                commands: on(
                    undefined,
                    `touch ~/.zshrc && ${NVM_INSTALL}`,
                    NODE_INSTALL
                ),
                link: LINKS.nvm,
            },
            ...accountItems("~/.zshrc"),
        ],
        clone: RUNNER_SETUP_COMMANDS.clone,
        problems: commonProblems("~/.zshrc"),
    },
    linux: {
        prerequisites: linuxPrerequisites("toolsLinux"),
        clone: RUNNER_SETUP_COMMANDS.clone,
        linger: LINGER,
        problems: [
            {
                id: "userSystemd",
                commands: on(undefined, RUNNER_SETUP_COMMANDS.start),
            },
            { id: "linger", commands: on(undefined, LINGER) },
            { id: "sandboxTools", commands: on(undefined, APT_SANDBOX) },
            {
                id: "apparmor",
                commands: on(undefined, APPARMOR_PROFILE),
                link: LINKS.sandboxTroubleshoot,
            },
            ...commonProblems("~/.bashrc"),
        ],
    },
    windows: {
        wsl: [
            {
                id: "install",
                commands: on("powershell", "wsl --install"),
                link: LINKS.wslInstall,
            },
            { id: "check", commands: on("powershell", "wsl -l -v") },
            { id: "open", commands: on("powershell", "wsl ~") },
        ],
        prerequisites: linuxPrerequisites("toolsWindows", "wsl"),
        terminal: "wsl",
        clone: WINDOWS_CLONE,
        problems: [
            { id: "outsideWsl", commands: on("powershell", "wsl ~") },
            {
                id: "wslVersion",
                commands: on("powershell", "wsl --set-version Ubuntu 2"),
            },
            {
                id: "wslSystemd",
                commands: [
                    ...on("wsl", "sudo nano /etc/wsl.conf"),
                    ...on("powershell", "wsl --shutdown"),
                ],
                link: LINKS.wslSystemd,
            },
            {
                id: "windowsNode",
                commands: on("wsl", NVM_INSTALL, NODE_INSTALL),
            },
            {
                id: "mountedClone",
                commands: on(
                    "wsl",
                    `${WINDOWS_CLONE} && ${RUNNER_SETUP_COMMANDS.install}`
                ),
            },
            { id: "wslClosed", commands: on("powershell", "wsl ~") },
            ...commonProblems("~/.bashrc", "wsl"),
        ],
    },
};
