import {
    type RunnerExit,
    type RunnerFinishInput,
    shortRunnerId,
} from "@repo/kanban-contract";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import type { RunnerRecord } from "@/(shared)/mappers/runner.mapper";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

const EXIT_NOTE: Record<RunnerExit, string | null> = {
    exited: null,
    interrupted: "Interrompida no runner (Ctrl+C).",
    turn_limit: "Encerrada pelo limite de turnos da etapa.",
    deadline: "Encerrada pelo prazo da etapa.",
    stopped: "Parada no board.",
    error: "Encerrada por um erro no runner.",
    rejected:
        "Recusada pelo runner: o trabalho veio num formato que esta versão do runner não conhece.",
    usage_limited: "Encerrada no limite de uso do Claude.",
    sandbox_unavailable:
        "Recusada pelo runner: a máquina não roda o sandbox que o board pede.",
};

/**
 * A current runner leaves `sandboxed` out only when the session never opened (refused or
 * failed before it), which says nothing about its version.
 */
function sandboxNote(
    input: RunnerFinishInput,
    boardWantsSandbox: boolean
): string | null {
    if (input.sandboxed !== undefined) {
        return input.sandboxed ? "Sessão com sandbox." : "Sessão sem sandbox.";
    }
    const sessionOpened = input.sessionId !== undefined || input.turns > 0;
    return boardWantsSandbox && sessionOpened
        ? "O board pede sandbox, mas este runner não informou se usou: atualize o runner."
        : null;
}

export function formatDuration(durationMs: number): string {
    const seconds = Math.round(durationMs / MS_PER_SECOND);
    if (seconds < SECONDS_PER_MINUTE) {
        return `${seconds} s`;
    }
    return `${Math.round(seconds / SECONDS_PER_MINUTE)} min`;
}

/**
 * The timeline note the API writes when a runner finishes. Built only from numbers and
 * enums the schema checked, so nothing the runner sends is shown as free text.
 */
export function finishMarkdown(
    run: Pick<RunRecord, "command">,
    runner: Pick<RunnerRecord, "id" | "name">,
    input: RunnerFinishInput,
    boardWantsSandbox = false
): string {
    const turnsLabel = input.turns === 1 ? "turno" : "turnos";
    const lines = [
        `Runner \`${runner.name}\` (id \`${shortRunnerId(runner.id)}\`): \`${run.command}\` terminou em ${formatDuration(input.durationMs)} · ${input.turns} ${turnsLabel}.`,
    ];
    const note = EXIT_NOTE[input.exit];
    if (note !== null) {
        lines.push("", note);
    }
    const sandbox = sandboxNote(input, boardWantsSandbox);
    if (sandbox !== null) {
        lines.push("", sandbox);
    }
    const denials = input.permissionDenials ?? 0;
    if (denials > 0) {
        lines.push(
            "",
            denials === 1
                ? "1 permissão negada nesta execução. A lista e a regra de allow sugerida estão em Execuções."
                : `${denials} permissões negadas nesta execução. A lista e as regras de allow sugeridas estão em Execuções.`
        );
    }
    if (input.sessionId !== undefined) {
        lines.push("", `Sessão local: \`${input.sessionId}\``);
    }
    if (input.worktreeKept === true) {
        lines.push(
            "",
            "O worktree ficou nesta máquina para a etapa continuar."
        );
    }
    return lines.join("\n");
}
