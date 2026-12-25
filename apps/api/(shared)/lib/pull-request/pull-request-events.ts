import { escapeMarkdownInline } from "@repo/kanban-contract";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";

/** The board writes these itself: no agent ran, so the author is the board. */
const BOARD_AUTHOR = { kind: "agent", name: "agent-board" } as const;

const escapeLinkText = (text: string) => text.replace(/[\\[\]]/g, "\\$&");

const checkLabel = (item: { check: string; url: string | null }) =>
    item.url === null
        ? item.check
        : `[${escapeLinkText(item.check)}](<${item.url}>)`;

export const pullRequestEventText = {
    opened: (number: number, draft: boolean) =>
        `PR #${number} aberta${draft ? " como rascunho" : ""}.`,
    adopted: (number: number) =>
        `PR #${number} adotada: já havia uma PR aberta para a branch do card.`,
    openedNotDraft: (number: number) =>
        `PR #${number} aberta pronta para review: o GitHub recusou o rascunho neste repositório.`,
    failed: (code: string) => `Não foi possível abrir a PR (\`${code}\`).`,
    merged: (number: number, login: string) =>
        `PR #${number} mergeada por @${login}.`,
    closed: (number: number, login: string) =>
        `PR #${number} fechada sem merge por @${login}.`,
    markedReady: (number: number, login: string) =>
        `@${login} marcou a PR #${number} como pronta para review.`,
    branchUpdated: (number: number, login: string, base: string) =>
        `@${login} atualizou a PR #${number} com ${base}.`,
    mergedByBoard: (number: number, login: string, method: string) =>
        `PR #${number} mergeada por @${login} pelo board (${method}).`,
    approved: (number: number, login: string) =>
        `@${login} aprovou a PR #${number}.`,
    changesRequested: (number: number, login: string) =>
        `@${login} pediu mudanças na PR #${number}.`,
    conflictRun: (number: number, login: string, command: string) =>
        `Resolução de conflitos da PR #${number} disparada por @${login} (${command}).`,
    conflictAuto: (number: number, command: string, base: string) =>
        `A PR #${number} entrou em conflito com ${base}; o board disparou a resolução (${command}).`,
    checksAuto: (
        number: number,
        checks: string,
        run: { command: string; attempt: number; max: number }
    ) =>
        `Checks da PR #${number} falharam (${checks}); o board disparou a correção (${run.command}), tentativa ${run.attempt} de ${run.max}.`,
    checksLimit: (number: number, checks: string, max: number) =>
        `Os checks da PR #${number} continuam falhando (${checks}) depois de ${max} correções automáticas. O card espera você; um push seu zera a contagem.`,
    checksUnfixable: (
        number: number,
        items: {
            check: string;
            reason: string;
            action: string;
            url: string | null;
        }[]
    ) =>
        [
            `Nenhuma falha dos checks da PR #${number} se corrige com código. A tentativa não contou e o card espera você.`,
            ...items.map(
                (item) =>
                    `- **${checkLabel(item)}**: ${item.reason}. O que fazer: ${item.action}.`
            ),
        ].join("\n"),
    baseChecksFailed: (
        number: number,
        base: string,
        check: string,
        url: string
    ) =>
        `O CI de ${base} falhou depois do merge da PR #${number}: [${check}](${url}).`,
    revertOpened: (input: {
        delivery: number;
        revert: number;
        login: string;
        base: string;
        reason: string | null;
    }) =>
        `@${input.login} pediu o revert da PR #${input.delivery}. PR #${input.revert} aberta contra ${input.base}.${input.reason ? ` Motivo: ${escapeMarkdownInline(input.reason)}` : ""}`,
    revertFailed: (delivery: number, login: string, code: string) =>
        `@${login} pediu o revert da PR #${delivery}, mas o GitHub não abriu a PR (\`${code}\`).`,
    revertMerged: (input: {
        delivery: number;
        revert: number;
        login: string;
        requestedBy: string;
    }) =>
        `PR de revert #${input.revert} mergeada por @${input.login}. A entrega da PR #${input.delivery} foi revertida, a pedido de @${input.requestedBy}.`,
    revertClosed: (delivery: number, revert: number, login: string) =>
        `PR de revert #${revert} fechada sem merge por @${login}. A entrega da PR #${delivery} continua valendo.`,
    commentLimit: (limit: number, command: string) =>
        `Limite de ${limit} ${command} por hora atingido; o comentário novo fica esperando.`,
};

export async function appendBoardUpdate(
    card: Pick<CardRecord, "id" | "boardId" | "lane" | "stageKey">,
    markdown: string,
    eventId?: string
): Promise<void> {
    await cardEventRepository.appendAgentEvent(
        card,
        {
            boardId: card.boardId,
            cardId: card.id,
            stageKey: card.stageKey,
            lane: card.lane,
            author: BOARD_AUTHOR,
            type: "update",
            markdown,
        },
        ...(eventId === undefined ? [] : [{ eventId }])
    );
}
