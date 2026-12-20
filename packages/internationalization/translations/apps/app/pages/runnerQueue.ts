export const runnerQueueTranslations = {
    "pt-br": {
        title: "Fila",
        description:
            "Execuções que você disparou e que esperam um runner local, de todos os seus boards. O próximo runner livre pega a primeira que ele pode rodar.",
        listLabel: "Fila de execuções",
        open: "Abrir",
        moveUp: "Mover {name} para cima",
        moveDown: "Mover {name} para baixo",
        moved: "{name} agora na posição {position} de {total}.",
        kind: {
            discovery: "Descoberta",
            audit: "Auditoria do backlog",
        },
        status: {
            waiting: "Esperando runner",
            retry: "Nova tentativa às {time}",
            usage_hold: "Limite do Claude · volta às {time}",
            held_by_wip: "Na fila da coluna",
        },
        boardBadge: "No board {name}",
        pinned: "Só no runner {name}",
        needsKind: "Precisa de um runner que rode descobertas e auditorias",
        held: {
            title: "Retidas pelo limite da coluna",
            description:
                "Entram no fim da fila quando a coluna liberar uma vaga.",
        },
        empty: {
            title: "Nada esperando runner",
            description:
                "Uma execução aparece aqui quando o board a libera para um runner local e nenhum runner livre a pegou ainda.",
        },
        loadError: "Não foi possível carregar a fila.",
    },
};
