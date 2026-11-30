import type { RunEndReason } from "@repo/kanban-contract";

const PREVIOUS_FAILURE: Partial<Record<RunEndReason, string>> = {
    agent: "a execução anterior terminou em falha",
    dispatch_failed: "não foi possível iniciar a execução anterior",
};

export const stageRetryText = (
    attempt: number,
    max: number,
    endReason: RunEndReason
): string =>
    `Tentativa ${attempt} de ${max}: ${PREVIOUS_FAILURE[endReason] ?? "a execução anterior falhou"}. O board disparou a etapa de novo.`;
