/**
 * The commands the person runs on the machine. The CLI lives in the agent-board repository's
 * `apps/runner`; `install-bin` copies it out of the checkout and puts `agent-board-runner` on
 * the PATH, so every other command runs from any folder.
 */
const AGENT_BOARD_REPO_URL =
    "https://github.com/guilhermebittelbrunn/agent-board.git";

export const RUNNER_SETUP_COMMANDS = {
    clone: `git clone ${AGENT_BOARD_REPO_URL} && cd agent-board`,
    install: "pnpm install && pnpm --filter runner install-bin",
    start: "agent-board-runner start",
    service: "agent-board-runner service install",
    list: "agent-board-runner list",
    update: "git pull && pnpm install && pnpm --filter runner install-bin",
} as const;

export function runnerRegisterCommand(code: string, apiUrl: string): string {
    return `agent-board-runner register ${code} --api ${apiUrl}`;
}
