import type { RunEndReason } from "@repo/kanban-contract";

const PREVIOUS_FAILURE: Partial<Record<RunEndReason, string>> = {
    agent: "a execução anterior terminou em falha",
    dispatch_failed: "não foi possível iniciar a execução anterior",
    timeout: "a execução anterior passou do tempo limite",
    no_runner: "nenhum runner pegou a execução anterior",
    runner_lost: "o runner parou de responder na execução anterior",
};

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

function waitText(waitMs: number): string {
    const seconds = Math.max(0, Math.round(waitMs / MS_PER_SECOND));
    if (seconds === 0) {
        return "agora";
    }
    return seconds < SECONDS_PER_MINUTE
        ? `em ${seconds} s`
        : `em ${Math.round(seconds / SECONDS_PER_MINUTE)} min`;
}

export const stageRetryText = (input: {
    attempt: number;
    max: number;
    endReason: RunEndReason;
    waitMs: number;
}): string =>
    `Tentativa ${input.attempt} de ${input.max}: ${PREVIOUS_FAILURE[input.endReason] ?? "a execução anterior falhou"}. O board dispara a etapa de novo ${waitText(input.waitMs)}.`;
