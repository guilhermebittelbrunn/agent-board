const delivered = (slugs: readonly string[]) => {
    const list = slugs.map((slug) => `\`${slug}\``).join(", ");
    return slugs.length === 1
        ? `a dependência ${list} foi entregue`
        : `as dependências ${list} foram entregues`;
};

const NOT_STARTED = "Foi liberada, mas não começou";

export const releaseEventText = {
    started: (slugs: readonly string[], login: string) =>
        `Começou sozinho: ${delivered(slugs)}. @${login} tinha marcado "Começar quando liberar".`,
    roleLost: (login: string) =>
        `${NOT_STARTED}: @${login} não tem mais permissão para disparar etapas neste board.`,
    noExecutor: (login: string, column: string) =>
        `${NOT_STARTED}: nenhum executor de @${login} está disponível para a etapa ${column}.`,
    refused: (column: string) =>
        `${NOT_STARTED}: o board não conseguiu começar a etapa ${column}.`,
};
