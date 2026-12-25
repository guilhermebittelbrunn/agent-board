import os from "node:os";
import type { RunnerExit, RunnerJob } from "@repo/kanban-contract";
import { shortRunnerId } from "./config.ts";

type Labeled = Pick<RunnerJob, "command" | "slug"> & {
    kind?: RunnerJob["kind"];
};

const REASON: Record<RunnerExit, string> = {
    exited: "O agente terminou sem chamar complete_stage.",
    interrupted: "A execução foi interrompida no runner (Ctrl+C).",
    turn_limit: "A sessão passou do limite de turnos da etapa e foi encerrada.",
    deadline: "A sessão chegou ao prazo da etapa e foi encerrada.",
    stopped: "A execução foi parada no board.",
    error: "O runner encerrou a sessão por um erro.",
    rejected:
        "O runner recusou o trabalho: ele veio num formato que esta versão do runner não conhece. Atualize o runner com `pnpm --filter runner install-bin`.",
    usage_limited:
        "A assinatura do Claude chegou ao limite de uso e a sessão parou.",
    sandbox_unavailable:
        "O board pede o sandbox do Claude Code e o runner não abriu a sessão.",
};

export type RunnerIdentity = { name: string; id: string };

/** The runner as the card names it: the host name alone repeats across runners of one machine. */
export const runnerLabel = (runner: RunnerIdentity): string =>
    `\`${runner.name}\` (id \`${shortRunnerId(runner.id)}\`)`;

/** Whether the runner closes the stage itself: a stop and a deadline are closed by the board. */
export function runnerClosesStage(exit: RunnerExit): boolean {
    return exit !== "stopped" && exit !== "deadline";
}

/** What a run is called in the runner's log and in its reports: a discovery and an audit have no slug. */
export function jobLabel(job: Labeled): string {
    if (job.kind === "audit") {
        return `${job.command} (auditoria)`;
    }
    if (job.kind === "setup") {
        return `${job.command} (preparo)`;
    }
    return job.kind === "discovery"
        ? `${job.command} (descoberta)`
        : `${job.command} ${job.slug}`;
}

function denialNote(denials: number): string {
    if (denials === 0) {
        return "";
    }
    const count =
        denials === 1 ? "1 permissão negada" : `${denials} permissões negadas`;
    return ` ${count} nesta execução: a lista, com a regra de allow sugerida, está em Execuções no card.`;
}

function pendency(job: Labeled, denials = 0): string {
    return `${basePendency(job)}${denialNote(denials)}`;
}

function basePendency(job: Labeled): string {
    if (job.kind === "setup") {
        return '**Pendências:** usar "Seguir sem adaptar" no board ou abrir o preparo de novo depois de ver o log local do runner.';
    }
    if (job.kind === "audit") {
        return "**Pendências:** disparar a auditoria de novo depois de ver o log local do runner.";
    }
    return job.kind === "discovery"
        ? "**Pendências:** começar a descoberta de novo depois de ver o log local do runner."
        : `**Pendências:** rodar \`${job.command} ${job.slug}\` de novo depois de ver o log local do runner.`;
}

/** The stage report the runner sends when the agent could not, in the contract's template. */
export function failureSummary(
    job: Labeled,
    runner: RunnerIdentity,
    exit: RunnerExit,
    extra: { detail?: string | null; denials?: number } = {}
): string {
    const { detail = null, denials = 0 } = extra;
    const heading =
        exit === "usage_limited"
            ? `### ${job.command} — parou no limite de uso do Claude`
            : `### ${job.command} — falhou no runner ${runnerLabel(runner)}`;
    return [
        heading,
        "",
        `**O que foi feito:** ${REASON[exit]}${detail ? ` ${detail}` : ""}`,
        "**Decisões tomadas sem você:** nenhuma.",
        "**Commits:** nenhum registrado pelo runner.",
        "**Verificação:** não executada.",
        pendency(job, denials),
    ].join("\n");
}

export type SecretScanState =
    | { state: "on" }
    | { state: "off" }
    | { state: "unavailable"; reason: string };

function secretScanNote(secretScan: SecretScanState): string {
    if (secretScan.state === "off") {
        return " Varredura de segredo desligada no `board.yml`.";
    }
    if (secretScan.state === "unavailable") {
        return ` Varredura de segredo desligada nesta etapa: ${secretScan.reason}.`;
    }
    return "";
}

export function startNote(
    job: Pick<RunnerJob, "command" | "slug" | "branch" | "resume">,
    runner: RunnerIdentity,
    sandboxed = false,
    secretScan: SecretScanState = { state: "on" }
): string {
    const where = sandboxed ? " com sandbox" : "";
    const verb = job.resume ? "continuou a sessão de" : "começou";
    return `Runner ${runnerLabel(runner)} ${verb} \`${job.command} ${job.slug}\` na branch \`${job.branch}\`${where}.${secretScanNote(secretScan)}`;
}

/** The card is read by every board member: paths go there without this machine's user folder. */
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export function formatElapsed(ms: number): string {
    const seconds = Math.round(ms / MS_PER_SECOND);
    return seconds < SECONDS_PER_MINUTE
        ? `${seconds} s`
        : `${Math.floor(seconds / SECONDS_PER_MINUTE)} min ${seconds % SECONDS_PER_MINUTE} s`;
}

export function redactHome(text: string, home = os.homedir()): string {
    return home === "" ? text : text.replaceAll(home, "~");
}
