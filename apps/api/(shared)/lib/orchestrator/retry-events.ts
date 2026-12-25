import {
    RUN_RESUME_RUNNER_WAIT_MS,
    type RunEndReason,
} from "@repo/kanban-contract";
import type { AutomaticResume } from "./automatic-resume";

const PREVIOUS_FAILURE: Partial<Record<RunEndReason, string>> = {
    agent: "a execução anterior terminou em falha",
    dispatch_failed: "não foi possível iniciar a execução anterior",
    timeout: "a execução anterior passou do tempo limite",
    no_runner: "nenhum runner pegou a execução anterior",
    runner_lost: "o runner parou de responder na execução anterior",
};

const MINUTES_PER_HOUR = 60;

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

function waitText(waitMs: number): string {
    const seconds = Math.max(0, Math.round(waitMs / MS_PER_SECOND));
    if (seconds === 0) {
        return "agora";
    }
    if (seconds < SECONDS_PER_MINUTE) {
        return `em ${seconds} s`;
    }
    const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
    if (minutes <= MINUTES_PER_HOUR) {
        return `em ${minutes} min`;
    }
    const rest = minutes % MINUTES_PER_HOUR;
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    return rest === 0 ? `em ${hours} h` : `em ${hours} h ${rest} min`;
}

const RESUME_WAIT_MINUTES =
    RUN_RESUME_RUNNER_WAIT_MS / (SECONDS_PER_MINUTE * MS_PER_SECOND);

function retryPlanText(
    waitMs: number,
    resume: AutomaticResume | null | undefined
): string {
    const when = waitText(waitMs);
    if (resume?.ok) {
        const runner = resume.continuation.runnerName;
        return `A etapa continua da mesma sessão${runner === null ? "" : ` no runner ${runner}`} ${when}. Se ele não estiver disponível em ${RESUME_WAIT_MINUTES} min, recomeça do zero em outro runner.`;
    }
    if (resume?.reason === "timeout_ceiling") {
        return `A etapa já continuou uma vez por prazo, então recomeça do zero ${when}.`;
    }
    return `O board dispara a etapa de novo ${when}.`;
}

export const stageRetryText = (input: {
    attempt: number;
    max: number;
    endReason: RunEndReason;
    waitMs: number;
    resume?: AutomaticResume | null;
}): string =>
    `Tentativa ${input.attempt} de ${input.max}: ${PREVIOUS_FAILURE[input.endReason] ?? "a execução anterior falhou"}. ${retryPlanText(input.waitMs, input.resume)}`;

export const abandonedResumeText = (
    claimingRunner: string | null,
    keptOn: string | null
): string =>
    `A etapa recomeçou do zero no runner ${claimingRunner ?? "novo"}: o runner ${keptOn ?? "original"}, que guardou a sessão, não estava disponível ${RESUME_WAIT_MINUTES} min depois da hora marcada.`;

export const usageLimitWaitText = (input: {
    known: boolean;
    waitMs: number;
}): string =>
    input.known
        ? `O limite de uso do Claude acabou. A etapa roda de novo sozinha ${waitText(input.waitMs)}, depois do reset, sem contar como tentativa.`
        : `O limite de uso do Claude acabou e a mensagem não disse quando volta. O board tenta a etapa de novo ${waitText(input.waitMs)}, uma vez, sem contar como tentativa.`;
