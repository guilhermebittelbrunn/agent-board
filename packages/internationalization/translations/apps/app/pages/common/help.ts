export const commonHelpPageTranslations = {
    "pt-br": {
        title: "Ajuda",
        subtitle: "Perguntas frequentes sobre como o board funciona.",
        faqLabel: "Perguntas frequentes",
        faq: [
            {
                id: "columns",
                question: "O que é cada coluna do board?",
                answer: "Rascunhos guarda as tarefas que você ainda está escrevendo com o agente. Tarefas é a fila das tarefas aprovadas, na ordem em que o board vai pegá-las. Cada etapa do board.yml (análise, desenvolvimento, revisão, teste…) é uma coluna, na ordem do arquivo. Concluído recebe o card depois do merge da PR.",
            },
            {
                id: "movement",
                question: "Como uma tarefa anda de uma etapa para a outra?",
                answer: "Quem move o card é o board, não o agente. Quando uma etapa termina com sucesso, o card vai para a próxima; se a etapa pede retrabalho, ele volta para a etapa indicada no board.yml, até o limite de voltas. Se a etapa falha, o board tenta de novo sozinho algumas vezes, esperando um pouco entre as tentativas. Você também pode mover um card à mão pelo menu dele, sem disparar etapa.",
            },
            {
                id: "agent-asks",
                question: "O que fazer quando o agente faz uma pergunta?",
                answer: "O card fica com o selo de aguardando você e as perguntas aparecem no topo do detalhe. Responda ali mesmo: a etapa volta a rodar com a sua resposta. Quem pode responder é operador ou mais.",
            },
            {
                id: "runner",
                question: "O que é um runner?",
                answer: "É o programa que roda na sua máquina e executa as etapas com o seu login do Claude Code, num worktree da branch do card. Ele pergunta ao board se há trabalho e devolve o resultado. Registre um runner em Minhas credenciais, no menu da barra superior do board.",
            },
            {
                id: "cycle",
                question: "O que é um ciclo?",
                answer: "É um lote de tarefas que o board leva sozinho pelas etapas, uma após a outra, sem esperar você disparar cada uma. Em Ciclos você escolhe as tarefas, acompanha o andamento e vê o que o ciclo decidiu por conta própria.",
            },
            {
                id: "discovery",
                question: "O que é uma descoberta?",
                answer: "É uma busca guiada por ideias de tarefas: o agente olha o código e o backlog, opcionalmente pesquisa na web, e propõe tarefas com as fontes que usou. Você aceita o que fizer sentido e a proposta vira um rascunho.",
            },
            {
                id: "stage-not-started",
                question: "Por que uma etapa não começou?",
                answer: "O detalhe do card diz o motivo em “O que acontece agora”. Os casos mais comuns: nenhum runner seu está online; a etapa chegou ao limite de cards ao mesmo tempo definido na Configuração; ela espera a sua aprovação antes de seguir; o card está bloqueado por uma dependência ou por um erro na spec; ou o board está esperando o tempo entre duas tentativas.",
            },
            {
                id: "roles",
                question: "Quem pode fazer o quê?",
                answer: "O papel que vale é o menor entre o papel da pessoa no board e a permissão dela no repositório do GitHub. Leitor vê o board e comenta. Operador também dispara etapas, responde perguntas, aprova tarefas, sincroniza o backlog e move cards. Mantenedor também convida e muda papéis em Membros e lê a Atividade. Só o dono edita a Configuração do board.",
            },
            {
                id: "how-it-runs",
                question: "Com que credencial cada execução roda?",
                answer: "Cada disparo roda com uma credencial sua: um runner seu que esteja online, se o board.yml deixar a etapa rodar no runner local. Se nenhum servir, o disparo é recusado e o motivo aparece no card.",
            },
            {
                id: "secrets",
                question: "Onde ficam as credenciais e os tokens?",
                answer: "Tokens e URLs de disparo ficam cifrados na API. Em Minhas credenciais você vê só os últimos caracteres e pode remover a qualquer hora.",
            },
        ],
    },
};
