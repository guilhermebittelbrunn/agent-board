import type { RunEndReason } from "@repo/kanban-contract";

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

export const stageRetryText = (input: {
    attempt: number;
    max: number;
    endReason: RunEndReason;
    waitMs: number;
}): string =>
    `Tentativa ${input.attempt} de ${input.max}: ${PREVIOUS_FAILURE[input.endReason] ?? "a execução anterior falhou"}. O board dispara a etapa de novo ${waitText(input.waitMs)}.`;

export const usageLimitWaitText = (input: {
    known: boolean;
    waitMs: number;
}): string =>
    input.known
        ? `O limite de uso do Claude acabou. A etapa roda de novo sozinha ${waitText(input.waitMs)}, depois do reset, sem contar como tentativa.`
        : `O limite de uso do Claude acabou e a mensagem não disse quando volta. O board tenta a etapa de novo ${waitText(input.waitMs)}, uma vez, sem contar como tentativa.`;
