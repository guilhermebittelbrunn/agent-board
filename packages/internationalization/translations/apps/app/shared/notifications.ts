export const notificationsTranslations = {
    "pt-br": {
        title: "Notificações",
        triggerLabel: "Notificações",
        triggerLabelUnread: "Notificações (não lidas: {count})",
        markAllRead: "Marcar todas como lidas",
        markRead: "Marcar como lida",
        unread: "Não lida",
        loadMore: "Carregar mais",
        retry: "Tentar de novo",
        emptyTitle: "Nenhuma notificação",
        emptyDescription:
            "Falhas, perguntas dos agentes e PRs dos seus boards aparecem aqui.",
        preferencesLink: "Escolher o que avisar",
        origin: {
            task: "Tarefa",
            discovery: "Descoberta",
            cycle: "Ciclo",
            runner: "Runner",
            other: "Aviso",
        },
        levelName: {
            info: "informação",
            warning: "alerta",
            error: "crítico",
        },
        iconLabel: "{origin}, {level}",
        lanes: {
            drafts: "Rascunhos",
            tasks: "Tarefas",
            stage: "Etapa",
            done: "Concluído",
            discarded: "Descartados",
        },
        types: {
            stage_failed: {
                title: "Etapa falhou",
                body: "{cardTitle} parou em {stageTitle} no board {boardName}.",
            },
            runner_offline: {
                title: "Runner fora do ar",
                body: "{cardTitle} esperou um runner em {stageTitle} e nenhum seu estava online, no board {boardName}. Suba {runnerName} com agent-board-runner start, ou deixe ele como serviço com agent-board-runner service install.",
            },
            stage_finished: {
                title: "Etapa concluída",
                body: "{cardTitle} terminou {stageTitle} no board {boardName}.",
            },
            waiting_input: {
                title: "O agente tem perguntas",
                body: "{cardTitle} espera a sua resposta em {stageTitle}, no board {boardName}.",
            },
            card_moved: {
                title: "Card mudou de coluna",
                body: "{cardTitle} saiu de {stageTitle} e foi para {toStageTitle}, no board {boardName}.",
            },
            retry_scheduled: {
                title: "Nova tentativa",
                body: "{cardTitle} vai rodar {stageTitle} de novo (tentativa {attempt} de {maxAttempts}), no board {boardName}.",
            },
            pr_opened: {
                title: "PR aberta",
                body: "PR #{prNumber} de {cardTitle} aberta no board {boardName}.",
            },
            pr_conflict: {
                title: "PR em conflito",
                body: "A PR #{prNumber} de {cardTitle} tem conflito com a base, no board {boardName}.",
            },
            pr_reviewed: {
                title: "Review na PR",
                body: "@{reviewerLogin} aprovou a PR #{prNumber} de {cardTitle}, no board {boardName}.",
                changesRequestedBody:
                    "@{reviewerLogin} pediu mudanças na PR #{prNumber} de {cardTitle}, no board {boardName}.",
            },
            pr_merged: {
                title: "PR mergeada",
                body: "A PR #{prNumber} de {cardTitle} foi mergeada, no board {boardName}.",
            },
            base_checks_failed: {
                title: "CI da base falhou",
                body: "Depois do merge da PR #{prNumber} de {cardTitle}, o CI da base falhou ({checkName}), no board {boardName}.",
            },
            discovery_finished: {
                title: "Descoberta concluída",
                body: "A descoberta do board {boardName} trouxe {proposals} propostas.",
                failedBody:
                    "A descoberta do board {boardName} terminou sem concluir.",
            },
            cycle_finished: {
                title: "Ciclo encerrado",
                body: "O ciclo do board {boardName} terminou: {done} de {total} tarefas concluídas.",
                failedBody:
                    "O ciclo do board {boardName} parou com falha: {done} de {total} tarefas concluídas.",
            },
            cycle_schedule_failed: {
                title: "Ciclo agendado não começou",
                body: "O ciclo agendado do board {boardName} não começou. Abra a configuração do board para ver o motivo.",
                ownerLostBody:
                    "A agenda de ciclos do board {boardName} foi desligada: @{ownerLogin} perdeu o papel no board.",
            },
            card_released: {
                title: "Tarefa liberada",
                body: "{cardTitle} não depende de mais nada, no board {boardName}.",
                outcomes: {
                    approval:
                        "{cardTitle} não depende de mais nada e espera a aprovação, no board {boardName}.",
                    approvalMarked:
                        "{cardTitle} não depende de mais nada e começa quando for aprovada, no board {boardName}.",
                    started:
                        "{cardTitle} foi liberada e entrou na primeira etapa, no board {boardName}.",
                    role_lost:
                        "{cardTitle} foi liberada, mas não começou: @{ownerLogin} não pode mais disparar etapas no board {boardName}.",
                    no_executor:
                        "{cardTitle} foi liberada, mas não começou: @{ownerLogin} não tem executor disponível, no board {boardName}.",
                    refused:
                        "{cardTitle} foi liberada, mas o board não conseguiu começar a primeira etapa, no board {boardName}.",
                },
            },
        },
        fallback: {
            title: "Nova notificação",
            body: "Há uma atualização em um dos seus boards.",
        },
        chatTest: {
            title: "Teste do board",
            body: "Os avisos marcados na Configuração do board {boardName} chegam neste canal.",
        },
        reply: {
            body: "{cardTitle} pergunta: {question} Recomendação: {optionLabel}.",
            action: "Aceitar recomendação",
            doneTitle: "Resposta enviada",
            doneBody: 'Você aceitou "{optionLabel}" em {cardTitle}.',
            failedTitle: "Não deu para responder pela notificação",
            failedBody: "Toque para abrir o card e responder por lá.",
        },
        unknownStage: "a etapa",
        unknownRunner: "o seu runner",
    },
};
