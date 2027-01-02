export const sharedUtilsTranslations = {
    "pt-br": {
        error: {
            unexpected: "Um erro inesperado aconteceu",
            requestIdLabel: "Código do erro",
        },
        apiErrors: {
            AUTH_INVALID_TOKEN: "Sessão inválida ou expirada.",
            AUTH_PROFILE_NOT_FOUND:
                "Sua conta não tem perfil neste app. Saia e entre de novo.",
            AUTH_INVALID_CREDENTIALS: "E-mail ou senha incorretos.",
            AUTH_SIGN_IN_METHOD_DISABLED:
                "Este método de entrada não está disponível. Entre com o GitHub.",
            AUTH_GITHUB_PROFILE_UNAVAILABLE:
                "Não foi possível ler seu perfil do GitHub. Tente entrar novamente.",
            AUTH_MISSING_TOKEN: "Token de autenticação ausente.",
            AUTH_FORBIDDEN_ORIGIN: "Origem da requisição não permitida.",
            AUTH_NO_SESSION: "Nenhuma sessão ativa.",
            AUTH_SESSION_EXPIRED:
                "Sua sessão atingiu o tempo máximo. Entre novamente.",
            USERS_NOT_FOUND: "Usuário não encontrado.",
            ACCOUNT_NOTHING_TO_UPDATE: "Nada para atualizar.",
            ACCOUNT_AVATAR_INVALID:
                "A imagem informada não pode ser usada como foto de perfil.",
            ACCOUNT_UPDATE_FAILED:
                "Não foi possível salvar a sua conta. Tente de novo.",
            AUTH_SESSION_REVOKED:
                "Esta sessão foi encerrada. Entre novamente para continuar.",
            VALIDATION_FAILED: "Dados inválidos.",
            USERS_AUTH_WEAK_PASSWORD: "Senha muito fraca.",
            AUTH_PASSWORD_TOO_SHORT:
                "A senha deve ter pelo menos 8 caracteres.",
            USERS_AUTH_RATE_LIMITED:
                "Muitas tentativas. Tente novamente em instantes.",
            ROUTE_NOT_FOUND: "Este endereço não existe na API.",
            AUTH_RATE_LIMITED:
                "Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.",
            STORAGE_NOT_CONFIGURED:
                "O envio de arquivos não está configurado. Fale com o suporte.",
            UPLOAD_FILE_MISSING: "Nenhum arquivo foi enviado.",
            UPLOAD_FILE_TOO_LARGE: "O arquivo excede o tamanho máximo de 4 MB.",
            UPLOAD_FILE_TYPE_NOT_ALLOWED:
                "Formato não aceito. Envie JPG, PNG ou WebP.",
            UPLOAD_FAILED:
                "Não foi possível enviar o arquivo agora. Tente de novo em instantes.",
            GITHUB_APP_NOT_CONFIGURED:
                "A integração com o GitHub não está configurada. Fale com o suporte.",
            GITHUB_WEBHOOK_SIGNATURE_INVALID:
                "Assinatura do webhook do GitHub inválida.",
            GITHUB_WEBHOOK_PAYLOAD_TOO_LARGE:
                "O evento do GitHub excede o tamanho máximo aceito.",
            GITHUB_WEBHOOK_PAYLOAD_INVALID:
                "O evento do GitHub chegou num formato inesperado.",
            GITHUB_REPOSITORY_NOT_ACCESSIBLE:
                "O GitHub App do board não tem acesso a este repositório.",
            REPO_SETUP_PRESET_NOT_CONFIGURED:
                "O preparo de repositórios não está configurado neste ambiente. Aplique o kit no repositório e continue pelo passo seguinte.",
            REPO_SETUP_PRESET_UNAVAILABLE:
                "Não foi possível ler o preset do pipeline agora. Tente de novo em instantes.",
            REPO_SETUP_ROLE_TOO_LOW:
                "Você precisa ser admin ou maintain no repositório.",
            REPO_SETUP_ALREADY_CONFIGURED:
                "Este repositório já tem um .kanban/board.yml. Volte e crie o board.",
            REPO_SETUP_IN_PROGRESS:
                "Já existe um preparo em andamento para este repositório.",
            REPO_SETUP_NOT_FOUND: "Não encontramos este preparo.",
            REPO_SETUP_CONFIG_INVALID:
                "As opções escolhidas geram um board.yml inválido. Revise o formulário.",
            REPO_SETUP_NOT_READY:
                "O preparo não está num estado que permita esta ação.",
            REPO_SETUP_BRANCH_EXISTS:
                "A branch chore/agent-board-setup já existe no repositório. Apague-a ou use a PR que ela já tem.",
            REPO_SETUP_SKILL_UNAVAILABLE:
                "Não foi possível baixar uma das skills do pipeline. Tente de novo em instantes.",
            REPO_SETUP_ADAPTATION_FAILED:
                "A adaptação do pipeline terminou sem sucesso.",
            GITHUB_RATE_LIMITED:
                "O GitHub limitou as chamadas do board por alguns minutos. Tente de novo em instantes.",
            GITHUB_UNAVAILABLE:
                "Não foi possível falar com o GitHub agora. Tente de novo em instantes.",
            FIRESTORE_QUOTA_EXCEEDED:
                "A cota diária de leituras do banco acabou. O board volta quando ela zerar.",
            GITHUB_APP_PERMISSION_MISSING:
                "O GitHub App do board não tem permissão para fazer isso neste repositório. Peça a quem administra o App para conceder Contents e Pull requests em Read and write e aceitar o pedido na instalação.",
            GITHUB_PULL_REQUEST_REJECTED:
                "O GitHub recusou a PR. Confira se a branch do card está no repositório e tem commits que a base não tem.",
            DELIVERY_NOT_REVERTIBLE:
                "Só dá para reverter um card concluído pelo merge da PR.",
            DELIVERY_ALREADY_REVERTED: "Esta entrega já foi revertida.",
            DELIVERY_REVERT_IN_PROGRESS:
                "O board já está abrindo a PR de revert deste card. Aguarde e confira de novo.",
            DELIVERY_REVERT_REJECTED:
                "O GitHub não conseguiu criar o revert. O motivo mais comum é conflito com mudanças que entraram depois. Reverta pela PR original.",
            DELIVERY_REVERT_PERMISSION_MISSING:
                "O GitHub App do board não tem permissão para criar este revert. Confira Contents e Pull requests em Read and write. Se a PR mexeu em .github/workflows/, o App pode precisar também de Workflows.",
            PULL_REQUEST_NOT_OPEN: "A PR do card não está aberta.",
            PULL_REQUEST_HEAD_CHANGED:
                "A PR recebeu commits novos desde a última leitura. Confira e tente de novo.",
            PULL_REQUEST_NOT_MERGEABLE:
                "O GitHub não aceita o merge desta PR agora.",
            PULL_REQUEST_CHECKS_NOT_PASSING:
                "Os checks da PR ainda não passaram.",
            PULL_REQUEST_NOT_BEHIND: "A PR já está em dia com a branch base.",
            PULL_REQUEST_UPDATE_REJECTED:
                "O GitHub recusou atualizar a PR. Sincronize e tente de novo.",
            PULL_REQUEST_NOT_IN_CONFLICT: "A PR não está em conflito.",
            PULL_REQUEST_CONFLICT_COMMAND_MISSING:
                "O board.yml não declara um comando para resolver conflitos.",
            GITHUB_WEBHOOK_PROCESSING_FAILED:
                "O evento do GitHub chegou, mas o board não conseguiu registrá-lo agora. O GitHub pode reenviá-lo.",
            BOARD_NOT_FOUND: "Board não encontrado.",
            BOARD_ALREADY_EXISTS: "Este repositório já tem um board.",
            BOARD_CONFIG_NOT_FOUND:
                "O repositório não tem .kanban/board.yml na branch padrão.",
            BOARD_CONFIG_INVALID:
                "O .kanban/board.yml tem erros. Corrija no repositório e leia de novo.",
            BOARD_IMPORT_FORBIDDEN:
                "Só quem é admin no repositório do GitHub pode criar ou recarregar o board.",
            BOARD_GITHUB_ACCOUNT_REQUIRED:
                "Entre com a sua conta do GitHub para criar um board.",
            BOARD_ROLE_INSUFFICIENT:
                "Seu papel neste board não permite esta ação.",
            BOARD_REPOSITORY_ACCESS_LOST:
                "Você não tem mais acesso a este repositório no GitHub, então não pode abrir o board.",
            BOARD_MEMBER_NOT_FOUND: "Membro não encontrado neste board.",
            BOARD_MEMBER_ALREADY_EXISTS:
                "Esta pessoa já é membro ou já tem convite neste board.",
            BOARD_MEMBER_ROLE_NOT_ALLOWED:
                "Você não pode dar um papel acima do seu.",
            BOARD_MEMBER_CHANGE_FORBIDDEN:
                "Você não pode mudar o dono, a si mesmo nem quem tem papel acima do seu.",
            BOARD_BACKLOG_SOURCE_MANUAL:
                "Este board usa backlog manual; não há tarefas para sincronizar.",
            BOARD_BACKLOG_INDEX_NOT_FOUND:
                "O índice do backlog não foi encontrado na branch base do repositório.",
            BOARD_RELOAD_STAGE_HAS_CARDS:
                "A nova configuração remove uma coluna que ainda tem cards. Mova os cards antes de recarregar.",
            CARD_NOT_FOUND: "Card não encontrado neste board.",
            CARD_INFRA_PENDING_NOT_FOUND:
                "Essa pendência não está mais no relatório da etapa.",
            CARD_SUGGESTION_NOT_FOUND:
                "Essa sugestão não está mais no relatório da etapa.",
            CARD_SUGGESTION_ALREADY_DECIDED:
                "Alguém já decidiu essa sugestão. A lista foi atualizada.",
            CARD_START_ON_RELEASE_UNAVAILABLE:
                "Só dá para marcar uma tarefa bloqueada apenas por dependência. Atualize a página e confira o card.",
            CARD_NOT_READY:
                "Este card ainda não está pronto para sair de Tarefas.",
            AGENT_DISCARD_NOT_ALLOWED:
                "Este board não deixa o agente descartar cards (discard.byAgent no board.yml).",
            CARD_ALREADY_DISCARDED:
                "Este card já foi descartado. Reabra para mexer nele.",
            CARD_NOT_DISCARDED: "Este card não está descartado.",
            CARD_NOT_DISCARDABLE:
                "Só dá para descartar um card em Tarefas ou numa etapa.",
            CARD_HAS_OPEN_PULL_REQUEST:
                "Este card tem uma PR aberta. Feche a PR no GitHub antes de descartar.",
            CARD_STAGE_OUT_OF_ORDER:
                "Este card ainda não pode ir para essa coluna: as etapas anteriores a ela precisam terminar antes. Voltar para uma etapa anterior continua livre.",
            CARD_STAGE_NOT_FOUND: "Esta coluna não existe mais no board.",
            CARD_ORDER_STALE:
                "O quadro mudou enquanto você reordenava. Ele foi atualizado; tente de novo.",
            CARD_QUESTIONS_NOT_PENDING:
                "Estas perguntas já foram respondidas ou foram substituídas. A tela foi atualizada.",
            CARD_ANSWERS_MISMATCH:
                "As respostas não batem com as perguntas. Recarregue o card e responda de novo.",
            CARD_EVENT_NOT_FOUND: "Este item não está mais na linha do tempo.",
            CARD_EVENT_NOT_EDITABLE:
                "Só quem escreveu o comentário pode editá-lo ou apagá-lo.",
            CARD_ARTIFACT_PATH_INVALID:
                "O caminho do artefato precisa apontar para um arquivo dentro do repositório.",
            ARTIFACT_NOT_FOUND:
                "Este arquivo não está no commit que a etapa registrou.",
            ARTIFACT_TOO_LARGE:
                "O arquivo passa de 1 MB, o limite da leitura no board. Abra no GitHub para ver.",
            ARTIFACT_TYPE_NOT_PREVIEWABLE:
                "Este tipo de arquivo não tem leitura no board. Abra no GitHub para ver.",
            CARD_RUN_ACTIVE:
                "Este card já está rodando uma etapa. Pare a execução ou espere ela terminar.",
            CARD_INTEGRATED_IN_CYCLE:
                "Esta tarefa já está na branch de um ciclo. Para mexer nela, retire a tarefa do ciclo.",
            CARD_RUN_NOT_ACTIVE: "Este card não está rodando nenhuma etapa.",
            LIVE_COMMENT_CLOUD_RUN:
                "Esta etapa roda na nuvem e não recebe mensagens. Publique como comentário.",
            LIVE_COMMENT_RUNNER_OUTDATED:
                "O runner desta etapa não recebe mensagens. Atualize o runner ou publique como comentário.",
            LIVE_COMMENT_LIMIT_REACHED:
                "Já há 5 mensagens esperando o agente. Aguarde ou publique como comentário.",
            CARD_CONTINUE_UNAVAILABLE:
                "Esta etapa não tem sessão guardada para continuar. Rode de novo.",
            CARD_CONTINUE_LIMIT_REACHED:
                "Esta etapa já continuou uma vez. Rode de novo para começar do zero.",
            CARD_CONTINUE_EXPIRED:
                "A sessão guardada expirou no runner. Rode de novo para começar do zero.",
            CARD_CONTINUE_NOT_OWNED:
                "Só quem disparou a etapa pode continuar, porque a sessão roda no runner e na assinatura dessa pessoa.",
            CARD_CONTINUE_RUNNER_UNAVAILABLE:
                "O runner que guardou a sessão está offline ou foi removido. Inicie o runner ou rode de novo.",
            CARD_RUN_NOT_WAITING:
                "Esta etapa já começou ou não está esperando a hora dela.",
            CARD_RUN_NOT_OWNED:
                "Só quem disparou a etapa pode rodar agora, porque ela usa a assinatura dessa pessoa.",
            CARD_NOT_IN_PULL_REQUEST_STAGE:
                "Este card não está na etapa de PR do board.",
            CARD_BRANCH_INVALID:
                "Não foi possível montar uma branch válida para este card. Confira o branchPattern do board.yml.",
            CARD_DRAFT_NOT_APPROVED:
                "Este card ainda é um rascunho. Aprove a tarefa para ele entrar em Tarefas.",
            CARD_NOT_DRAFT: "Este card não está mais em Rascunhos.",
            CARD_DRAFT_FEEDBACK_REQUIRED:
                "Esta tarefa já está pronta. Escreva o que mudar para rodar de novo.",
            CARD_SPEC_NOT_READY:
                "A tarefa ainda não está pronta: espere a rodada terminar e responda às perguntas abertas.",
            CARD_SPLIT_NOT_READY:
                "Não há divisão pronta neste rascunho. Espere a rodada terminar e tente de novo.",
            CARD_SPLIT_CHANGED:
                "A divisão mudou desde que você abriu o card. Confira as partes de novo.",
            CARD_SPLIT_ALREADY_DECIDED:
                "Os rascunhos desta divisão já foram criados.",
            CARD_SPLIT_NOT_REOPENABLE:
                "Este pedido foi dividido em outras tarefas e não reabre. Abra uma das partes ou crie uma tarefa nova.",
            CARD_SPEC_DRAFT_MISSING:
                "O rascunho da tarefa não está na branch do card. Rode a escrita de novo.",
            CARD_SPEC_DRAFT_INVALID:
                "O rascunho da tarefa não tem um cabeçalho válido com o id deste card. Rode a escrita de novo.",
            CARD_NOT_IN_TASKS:
                "Este card já saiu de Tarefas; não há o que aprovar.",
            CARD_SPEC_ORPHAN:
                "A tarefa saiu do índice do backlog. Sincronize depois de devolvê-la ao índice.",
            CARD_SPEC_ALREADY_APPROVED: "Esta tarefa já foi aprovada.",
            CARD_SPEC_FRONTMATTER_INVALID:
                "O frontmatter da tarefa não abre. Corrija o arquivo no repositório e sincronize.",
            CARD_SPEC_STATUS_BLOCKED:
                "O status desta tarefa não pode ser aprovado pelo painel. Mude o status no repositório.",
            CARD_SPEC_DEPENDENCY_PENDING:
                "Uma dependência desta tarefa ainda não foi entregue.",
            CARD_SPEC_DEPENDENCY_MISSING:
                "Uma dependência desta tarefa não está no índice do backlog.",
            CARD_SPEC_STATUS_NOT_APPROVABLE:
                "Só tarefas com o status aprovável do board podem ser aprovadas pelo painel.",
            CARD_COMMENT_ATTACHMENT_INVALID:
                "Uma das imagens não pôde ser anexada. Remova e envie de novo, em PNG, JPEG ou WebP.",
            SPEC_DRAFT_ATTACHMENT_INVALID:
                "Um dos anexos não foi encontrado ou não é seu. Remova e envie de novo.",
            SPEC_DRAFT_ATTACHMENT_TYPE_NOT_ALLOWED:
                "Formato não aceito. Anexe imagem (PNG, JPEG, WebP), PDF ou texto (.txt, .md).",
            SPEC_DRAFT_ATTACHMENT_TOO_LARGE:
                "O anexo passa do tamanho máximo de 3 MB.",
            SPEC_DRAFT_SLUG_UNAVAILABLE:
                "Já existem tarefas com nomes parecidos com este pedido. Mude o começo do texto e tente de novo.",
            CYCLE_NOT_FOUND: "Ciclo não encontrado.",
            CYCLE_SPECS_INVALID:
                "Alguma tarefa escolhida não está aprovada em Tarefas ou já está rodando. Atualize a página e escolha de novo.",
            CYCLE_SPEC_BUSY: "Alguma tarefa escolhida já está em outro ciclo.",
            CYCLE_RUNNERS_UNAVAILABLE:
                "Duas tarefas ao mesmo tempo precisam de duas vagas de runner online: dois runners, ou um iniciado com --slots 2.",
            CYCLE_NOT_ACTIVE: "Este ciclo já terminou.",
            CYCLE_NOT_STARTED: "Este ciclo ainda está na fila.",
            CYCLE_ITEM_NOT_FOUND: "Esta tarefa não está neste ciclo.",
            CYCLE_ITEM_STARTED: "Esta tarefa já começou a rodar.",
            CYCLE_ITEM_LEFT: "Esta tarefa já saiu da fila deste ciclo.",
            CYCLE_FINISH_FAILED:
                "O ciclo terminou, mas a branch não passou na verificação final.",
            CYCLE_ITEM_CONFLICT:
                "O conflito com a branch do ciclo não foi resolvido.",
            CYCLE_ITEM_GATE_FAILED:
                "A verificação falhou depois de juntar a tarefa ao ciclo.",
            CYCLE_ITEM_PULL_REQUEST_FAILED:
                "O GitHub recusou o merge da tarefa na branch do ciclo.",
            CYCLE_ORDER_CHANGED:
                "A ordem da fila mudou. Confira a ordem atual e tente de novo.",
            CYCLE_DECISION_NOT_FOUND: "Decisão não encontrada neste ciclo.",
            CYCLE_DECISION_ALREADY_APPLIED:
                "A mudança desta decisão já foi aplicada.",
            CYCLE_DECISION_STAGE_NOT_FOUND:
                "A etapa desta decisão não existe mais no board.",
            CYCLE_DECISION_CARD_DONE: "A tarefa já está em Concluídas.",
            RUN_NOT_FOUND: "Execução não encontrada neste card.",
            RUN_EXECUTOR_UNAVAILABLE:
                "Nenhum runner seu está online e pronto. Inicie o runner ou veja em Minhas credenciais o que falta, e tente de novo.",
            RUN_EXECUTOR_CHOICE_UNAVAILABLE:
                "O executor escolhido não está disponível para esta etapa agora. Escolha outra opção.",
            RUN_NO_CREDENTIAL_FOR_STAGE:
                "Nenhuma credencial sua serve a esta etapa. Veja Minhas credenciais.",
            CREDENTIALS_ENCRYPTION_NOT_CONFIGURED:
                "O cadastro de credenciais da nuvem está desligado neste ambiente.",
            CREDENTIAL_STAGE_NOT_FOUND: "Esta etapa não existe no board.",
            CREDENTIAL_STAGE_NOT_CLOUD:
                "O board.yml não permite nuvem nesta etapa.",
            CREDENTIAL_FIRE_URL_INVALID:
                "Use a Fire URL do gatilho de API da tarefa agendada.",
            CREDENTIAL_NOT_FOUND: "Credencial não encontrada.",
            CHAT_WEBHOOK_URL_INVALID:
                "Use a URL de um webhook do Discord, no formato https://discord.com/api/webhooks/<id>/<token>.",
            CHAT_WEBHOOK_URL_REQUIRED:
                "Cole a URL do webhook para configurar o canal.",
            CHAT_WEBHOOK_NOT_FOUND: "Este board não tem webhook do Discord.",
            CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED:
                "O webhook do Discord está desligado neste ambiente: falta a chave que cifra a URL.",
            RUNNER_TOKEN_INVALID: "Token do runner inválido.",
            RUNNER_REVOKED: "Este runner foi revogado. Registre de novo.",
            RUNNER_CODE_INVALID:
                "Código inválido ou vencido. Gere outro no board.",
            RUNNER_NOT_FOUND: "Runner não encontrado.",
            RUNNER_QUEUE_STALE:
                "A fila mudou enquanto você reordenava. Ela foi recarregada; tente de novo.",
            CRON_NOT_CONFIGURED:
                "O relógio da agenda de ciclos está desligado neste ambiente.",
            CRON_UNAUTHORIZED: "Chamada do relógio sem o segredo correto.",
            WEB_PUSH_NOT_CONFIGURED:
                "Os avisos no celular estão desligados neste ambiente.",
            PUSH_ENDPOINT_NOT_ALLOWED:
                "Este navegador usa um serviço de avisos que o painel não aceita.",
            PUSH_SUBSCRIPTION_LIMIT_REACHED:
                "Você já tem 10 dispositivos. Remova um para ativar outro.",
            PUSH_SUBSCRIPTION_NOT_FOUND: "Dispositivo não encontrado.",
            PUSH_REPLY_TOKEN_INVALID:
                "Este link de resposta não vale. Abra o card para responder.",
            PUSH_REPLY_TOKEN_EXPIRED:
                "Esta notificação venceu. Abra o card para responder.",
            PUSH_REPLY_TOKEN_USED:
                "Esta notificação já foi usada para responder.",
            PUSH_REPLY_UNAVAILABLE:
                "Não deu para falar com o board agora. Abra o card para responder.",
            RUNNER_RUN_MISMATCH: "Esta execução não pertence a este runner.",
            AGENT_TOKEN_INVALID: "Token de execução inválido.",
            AGENT_TOKEN_EXPIRED: "O token desta execução expirou.",
            AGENT_TOOL_NOT_FOUND: "Ferramenta desconhecida.",
            AGENT_CARD_MISMATCH: "Este token não vale para este card.",
            AGENT_STAGE_MISMATCH: "Este token não vale para esta etapa.",
            AGENT_RUN_CLOSED: "Esta execução já terminou.",
            AGENT_ASK_IN_CYCLE:
                "Dentro de um ciclo o agente não pergunta: decida pela política do repositório e registre a decisão.",
            AGENT_ATTACHMENT_NOT_FOUND: "Este anexo não pertence a este card.",
            AGENT_ARTIFACT_TOO_LARGE:
                "O print passa de 3 MB. Envie uma captura menor.",
            AGENT_ARTIFACT_TYPE_NOT_ALLOWED:
                "Só dá para enviar print em PNG, JPEG ou WebP.",
            AGENT_ARTIFACT_LIMIT_REACHED:
                "Esta etapa já enviou 12 prints, o máximo por execução.",
            AGENT_VERIFICATION_PENDING:
                "O runner ainda não mediu a verificação desta etapa. Chame complete_stage de novo pela ferramenta do board.",
            AGENT_TOOL_NOT_AVAILABLE:
                "Esta ferramenta ainda não está disponível.",
            AGENT_DISCOVERY_MISMATCH:
                "Este token não vale para esta descoberta.",
            AGENT_PROPOSAL_LIMIT_REACHED:
                "A descoberta já recebeu todas as propostas pedidas.",
            AGENT_PROPOSAL_REPEATED:
                "Esta proposta repete outra já enviada ou decidida neste board.",
            AGENT_PROPOSAL_EVIDENCE_NOT_ALLOWED:
                "Esta descoberta não pesquisa na web, então a proposta não pode citar fontes de fora.",
            AGENT_SPEC_DRAFT_MISSING:
                "O rascunho não está na branch do card. Faça commit e push do arquivo antes de encerrar a escrita.",
            AGENT_SPEC_DRAFT_INVALID:
                "O cabeçalho do rascunho não abre, não traz o id deste card ou não lista em depends_on as partes de que ele depende. Corrija o arquivo, faça commit e push e encerre de novo.",
            AGENT_SPLIT_NOT_ALLOWED:
                "A divisão só vale no fim com sucesso da escrita de um rascunho, fora de ciclo e de proposta aceita sem refinamento.",
            AGENT_SPLIT_NOT_CONFIRMED:
                "Ninguém respondeu se o pedido deve ser dividido. Pergunte no card antes de mandar as partes.",
            AGENT_SPLIT_INVALID:
                "As partes se repetem ou estão fora de ordem. Cada dependência precisa apontar para uma parte anterior.",
            BACKLOG_AUDIT_ALREADY_ACTIVE:
                "Já existe uma auditoria do backlog na fila, rodando ou com PR aberta.",
            BACKLOG_AUDIT_KIT_OUTDATED:
                "O comando /spec deste repositório ainda não sabe auditar pelo board. Atualize a seção de modo board dele com a do kit do agent-board.",
            BACKLOG_AUDIT_NOT_FOUND: "Auditoria do backlog não encontrada.",
            DISCOVERY_NOT_FOUND: "Descoberta não encontrada.",
            DISCOVERY_PROPOSAL_NOT_FOUND: "Proposta não encontrada.",
            DISCOVERY_ALREADY_RUNNING:
                "Já tem uma descoberta rodando neste board. Espere ela terminar.",
            DISCOVERY_WEB_SEARCH_DISABLED:
                "A pesquisa na web está desligada na configuração deste board.",
            DISCOVERY_PROPOSAL_ALREADY_DECIDED:
                "Esta proposta já foi decidida. Atualize a página.",
            HEALTH_DEPENDENCY_UNAVAILABLE:
                "O serviço está indisponível no momento.",
            PAGINATION_CURSOR_INVALID:
                "A navegação expirou. Recarregue a lista.",
            PAGINATION_INDEX_MISSING:
                "A listagem está indisponível no momento. Tente de novo em instantes.",
            FLOW_METRICS_INDEX_MISSING:
                "Os números estão indisponíveis no momento. Tente de novo em instantes.",
            STAGE_ESTIMATES_INDEX_MISSING:
                "A duração típica das etapas está indisponível no momento. Tente de novo em instantes.",
            NOTIFICATION_NOT_FOUND: "Notificação não encontrada.",
            NOTIFICATIONS_INDEX_MISSING:
                "As notificações estão indisponíveis no momento. Tente de novo em instantes.",
        },
    },
};
