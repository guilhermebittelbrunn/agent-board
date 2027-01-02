export const commonBoardsPageTranslations = {
    "pt-br": {
        notFound: {
            board: {
                title: "Board não encontrado",
                description:
                    "O board não existe ou você não tem acesso ao repositório dele no GitHub.",
                action: "Voltar aos boards",
            },
            card: {
                title: "Card não encontrado",
                description:
                    "O card não está mais neste board ou o endereço está errado.",
                action: "Voltar ao quadro",
            },
        },
        list: {
            title: "Meus boards",
            subtitle:
                "Um board por repositório. Seu papel em cada um nunca passa da sua permissão no GitHub.",
            newBoard: "Novo board",
            stagesCount: "{count} etapas",
            readFrom: "lido de {ref} em {sha}",
            loadError: "Não foi possível carregar os seus boards.",
            waiting: {
                waitingInput: "{count} aguardando você",
                waitingInputLabel: "{count} cards esperando resposta",
                waitingInputLabelOne: "1 card esperando resposta",
                failed: "{count} com falha",
                failedLabel: "{count} cards com falha",
                failedLabelOne: "1 card com falha",
                pullRequest: "{count} em {column}",
                pullRequestLabel: "{count} cards em {column}",
                pullRequestLabelOne: "1 card em {column}",
            },
        },
        firstAccess: {
            title: "Comece pelo seu primeiro board",
            subtitle:
                "Cada board aponta para um repositório do GitHub. São três passos: os dois primeiros acontecem no GitHub e no repositório, o último aqui.",
            installApp: {
                title: "Instale o GitHub App do board",
                body: "Ele deixa o board ler o board.yml e as tarefas, conferir a permissão de cada membro e abrir as PRs. Instale na sua conta ou na organização, escolhendo os repositórios.",
            },
            applyKit: {
                title: "Aplique o kit no repositório",
                body: "O kit cria o .kanban/board.yml e a regra do modo board. Rode numa branch de feature, revise e abra a PR.",
                command: "node kit/apply.mjs ../meu-repositorio",
                copy: "Copiar",
                copyAria: "Copiar o comando do kit",
                copied: "Copiado",
                copyFailed: "Não foi possível copiar",
            },
            createBoard: {
                title: "Crie o board",
                body: "Escolha o repositório. O board lê o board.yml na branch base, mostra o que estiver errado e monta as colunas.",
                action: "Novo board",
            },
        },
        wizard: {
            steps: {
                label: "Etapas da importação",
                repository: "Repositório",
                readConfig: "Ler o board.yml",
                prepare: "Preparar repositório",
                create: "Criar board",
                progress: "Passo {current} de {total}",
            },
            kitHint:
                "O repositório precisa ter o kit aplicado: .kanban/board.yml na branch base.",
            repository: {
                title: "Escolha o repositório",
                subtitle:
                    "Aparecem os repositórios com o GitHub App instalado em que você é admin.",
                choose: "Escolher",
                openBoard: "Abrir board",
                taken: "Já tem board",
                private: "Privado",
                empty: "Nenhum repositório em que você é admin tem o GitHub App instalado.",
                loadError: "Não foi possível listar os repositórios.",
                tabs: {
                    withApp: "Com o App ({count})",
                    withAppNoCount: "Com o App",
                    link: "Colar link",
                },
            },
            link: {
                label: "Link do repositório",
                placeholder: "github.com/dono/repositorio ou dono/repositorio",
                verify: "Verificar",
                invalid:
                    "Cole o link do repositório no GitHub ou escreva dono/repositorio.",
                ready: "GitHub App instalado · acesso confirmado",
                choose: "Escolher",
                appMissing: {
                    title: "O GitHub App ainda não está neste repositório",
                    description:
                        "Instale o App para o board ler o repositório. Ao terminar, o GitHub traz você de volta aqui. Se o repositório não existir ou for privado e você não tiver acesso, ele também aparece como sem o App.",
                    install: "Instalar o App",
                    installUnavailable:
                        "Instale o GitHub App do board neste repositório pelo GitHub e verifique de novo.",
                },
            },
            adminRequired: {
                title: "Criar o board",
                subtitle:
                    "O repositório está pronto. Quem cria o board precisa ser admin no GitHub.",
                alertTitle: "Um admin precisa criar o board",
                alertDescription:
                    "Você é maintain neste repositório, e só um admin cria o board. Envie este link para um admin do repositório.",
                copy: "Copiar link",
                copied: "Link copiado",
                copyFailed: "Não foi possível copiar",
                copyAria: "Copiar o link do wizard para um admin",
            },
            readConfig: {
                title: "Ler o board.yml",
                subtitle:
                    "As colunas do board saem deste arquivo. Corrija o que estiver errado no repositório e leia de novo.",
                repositoryLine:
                    "GitHub App instalado · você é admin no repositório · vira dono do board",
                changeRepository: "Trocar repositório",
                fileAt: "em {ref} · commit {sha}",
                errorCountOne: "1 erro",
                errorCountOther: "{count} erros",
                readAgain: "Ler de novo",
                openOnGithub: "Abrir o arquivo no GitHub",
                missing:
                    "Este repositório ainda não tem .kanban/board.yml na branch {ref}. Aplique o kit e leia de novo.",
                alreadyHasBoard: "Este repositório já tem um board.",
                loadError: "Não foi possível ler o board.yml.",
            },
            columns: {
                title: "Colunas que o board vai montar",
                backlog: {
                    title: "Tarefas",
                    body: "Tarefas com o status {status} em {index}",
                },
                done: {
                    title: "Concluído",
                    body: "Quando a PR é mergeada",
                },
                approvalOptional: "Aprovação do plano: opcional",
                approvalRequired: "Aprovação do plano: sempre",
                reworkTo: "Retrabalho volta para {column}",
                prComment: "Cada comentário roda {command}",
                prConflict: "Conflito com a base roda {command}",
                prChecks: "CI vermelho na PR roda {command}",
                stageError: "Esta etapa tem um erro",
                untitledStage: "Etapa sem título",
            },
            rules: {
                title: "Regras do repositório",
                baseBranch: "Branch base",
                branchPattern: "Branch de cada card",
                reworkLoops: "Voltas de retrabalho",
                reworkLoopsValue: "até {count}, depois para e pergunta",
                stageRetries: "Novas tentativas",
                stageRetriesValue: "até {count} por etapa que falhar",
                turns: "Turnos por etapa",
                turnsValue: "até {count}",
                protectedBranches: "Branches protegidas",
                setup: "Preparo do ambiente",
                none: "—",
                sandbox: "Sandbox das sessões",
                sandboxOff: "Desligado",
                sandboxOnNone: "Ligado",
                sandboxOnOne: "Ligado · 1 domínio extra",
                sandboxOn: "Ligado · {count} domínios extras",
            },
            footer: {
                cancel: "Cancelar",
                fixToContinue: "Corrija o erro para continuar",
                addFileToContinue: "Aplique o kit para continuar",
                create: "Criar board",
            },
            prepare: {
                title: "Preparar o repositório",
                subtitle:
                    "Falta o que o board precisa para disparar as etapas. Ajuste as opções e confira o resultado ao lado.",
                unavailable:
                    "Não foi possível ler o preset de preparo agora. Siga com o fluxo de importação: aplique o kit no repositório e leia o board.yml.",
                preset: "Preset agent-board {ref}",
                detection: {
                    title: "O que o board encontrou",
                    readFrom: "lido de {branch}",
                    found: "Encontrado",
                    partial: "Parcial",
                    missing: "Não encontrado",
                    items: {
                        boardYml:
                            "Contrato com o board: colunas, modelos, branch base.",
                        setupScript: "Preparo do ambiente de nuvem.",
                        boardModeRule:
                            "Como os comandos rodam sem ninguém no teclado.",
                        commands: "Os comandos que cada coluna dispara.",
                        commandsWithSection: "Todos com a seção “Modo board”.",
                        commandsWithoutSection:
                            "Existem, mas sem a seção “Modo board”.",
                        agents: "{found} de {total} subagents do pipeline.",
                        skills: "{found} de {total} skills do pipeline.",
                        docs: "O que a revisão cobra e o roteiro do plano.",
                        backlog:
                            "Opcional: fonte dos cards. Sem ele, o backlog é manual.",
                    },
                },
                form: {
                    boardCard: "Board",
                    name: "Nome",
                    baseBranch: "Branch base",
                    baseBranchHelp: "Padrão do repositório.",
                    branchPattern: "Branch de cada card",
                    branchPatternHelp: "Precisa conter {slug}.",
                    backlogSource: "De onde vêm os cards",
                    backlogManual: "Manual: você cria os cards no board",
                    backlogSpecs:
                        "Specs: arquivos em specs/, com specs/BACKLOG.md",
                    specAuthoring:
                        "Escrever specs pelo board (coluna Rascunhos, comando /spec)",
                    adapt: "Adaptar à stack lendo o código",
                    adaptHelp:
                        "Um runner roda /adapt-pipeline na branch da PR antes de você revisar. Desligado, as skills de stack vão como estão no agent-board.",
                    install: "Comando de instalação",
                    installPlaceholder: "ex.: npm ci",
                    installDetected: "Detectado pelo lockfile.",
                    installMissing: "Nenhum lockfile encontrado.",
                    stagesCard: "Etapas",
                    stageEnabled: "Ligar a etapa {column}",
                    model: "Modelo",
                    effort: "Esforço",
                    planApproval: "Aprovação do plano",
                    approvalNone: "Nunca",
                    approvalOptional: "Opcional (você liga no board)",
                    approvalRequired: "Sempre",
                    reworkLoops: "Voltas de retrabalho",
                },
                preview: {
                    label: "Prévia do preparo",
                    tabs: {
                        yaml: "board.yml",
                        skills: "Skills",
                        files: "Arquivos ({count})",
                        columns: "Colunas",
                    },
                    valid: "Válido",
                    errorCountOne: "1 erro",
                    errorCountOther: "{count} erros",
                    skillGroups: {
                        base: "Base",
                        design: "Design",
                        stack: "Stack",
                        own: "Do pipeline",
                    },
                    skillsEmpty: "Nenhuma skill neste preset.",
                    skillExisting: "{name} (já existe, fica como está)",
                    filesNote:
                        "Arquivo que já existe não é sobrescrito sem você escolher. Comando que já existe só ganha a seção “Modo board”.",
                    choiceLabel: "O que fazer com {path}",
                },
                files: {
                    new: "novo",
                    section: "+ seção",
                    adapted: "adaptado",
                    existing: "existe",
                    replaced: "do preset",
                    divergent: "divergente",
                    keepMine: "Manter o meu",
                    usePreset: "Usar o do preset",
                },
                issues: {
                    nameRequired: "Informe o nome do board.",
                    baseBranchRequired: "Informe a branch base.",
                    slugRequired: "Inclua {slug} no padrão da branch.",
                    stageRequired: "Deixe pelo menos uma etapa ligada.",
                },
                footer: {
                    back: "Voltar",
                    open: "Abrir PR de preparo",
                    opening: "Abrindo…",
                    summary:
                        "{created} novos · {sections} com seção adicionada · {kept} mantidos",
                },
                progress: {
                    title: "Preparando o repositório",
                    status: {
                        writing: "Escrevendo os arquivos na branch de preparo",
                        adapting: "Adaptando o pipeline ao repositório",
                        checking: "Conferindo as referências de skills",
                        ready: "A PR está pronta para o merge",
                        merged: "PR mergeada",
                        checkFailed: "A checagem de referências reprovou",
                        failed: "O preparo falhou",
                        closed: "A PR foi fechada sem merge",
                    },
                    skills: "{done} de {total} skills",
                    viewPr: "Ver PR no GitHub",
                    merge: "Fazer merge",
                    merging: "Fazendo merge…",
                    retry: "Tentar de novo",
                    continue: "Continuar para criar o board",
                    backToPrepare: "Voltar ao formulário",
                    failureDetail: "Detalhe: {detail}",
                    noRunner:
                        "Nenhum runner seu pegou a adaptação. Ligue o runner nesta máquina ou siga sem adaptar: o pipeline fica como veio do preset.",
                    skipAdaptation: "Seguir sem adaptar",
                    skipping: "Seguindo…",
                },
            },
        },
        roles: {
            owner: "Dono",
            maintainer: "Mantenedor",
            operator: "Operador",
            viewer: "Leitor",
        },
        nav: {
            label: "Seções do board",
            board: "Quadro",
            cycles: "Ciclos",
            discoveries: "Descobertas",
            metrics: "Números",
            settings: "Configuração",
            credentials: "Minhas credenciais",
            mobileMenu: {
                open: "Abrir menu",
                title: "Menu",
                description:
                    "Lista de boards, seções do board e itens da sua conta.",
                sections: "Seções do board",
                you: "Sua conta",
            },
        },
        detailMode: {
            label: "Como abrir os detalhes",
            title: "Detalhes",
            page: "Página inteira",
            modal: "Janela",
            panel: "Painel lateral",
            close: "Fechar detalhes",
            history: {
                collapse: "Recolher histórico",
                expand: "Mostrar histórico",
            },
        },
        search: {
            trigger: "Buscar",
            triggerAria: "Buscar cards, descobertas e ciclos deste board",
            shortcutMac: "⌘ K",
            shortcutOther: "Ctrl K",
            dialogTitle: "Buscar no board",
            dialogDescription:
                "Digite parte do título de um card, do foco ou do contexto de uma descoberta, ou de uma tarefa de um ciclo.",
            placeholder: "Buscar cards, descobertas e ciclos…",
            resultsLabel: "Resultados da busca",
            groups: {
                cards: "Cards",
                discoveries: "Descobertas",
                cycles: "Ciclos",
            },
            loading: "Carregando…",
            empty: 'Nada encontrado para "{query}".',
            emptyBoard:
                "Este board ainda não tem cards, descobertas nem ciclos.",
            partialError:
                "Parte dos resultados não carregou. Feche e abra a busca para tentar de novo.",
        },
        board: {
            loadError: "Não foi possível carregar o quadro.",
            syncedAt: "Backlog sincronizado em {date}",
            neverSynced: "Backlog ainda não sincronizado",
            sync: "Sincronizar backlog",
            syncing: "Sincronizando…",
            syncSummary:
                "Backlog sincronizado: {created} criados, {updated} atualizados, {orphaned} órfãos.",
            syncSummaryWithSuspects:
                "Backlog sincronizado: {created} criados, {updated} atualizados, {orphaned} órfãos. {suspects} specs parecem entregues e não foram arquivadas.",
            syncSummaryWithOneSuspect:
                "Backlog sincronizado: {created} criados, {updated} atualizados, {orphaned} órfãos. 1 spec parece entregue e não foi arquivada.",
            backlogAudit: {
                title: "{count} specs parecem entregues e não foram arquivadas",
                titleOne: "1 spec parece entregue e não foi arquivada",
                description:
                    "O card chegou a Concluído pela PR mergeada, mas a spec continua no backlog com outro status. Enquanto ela não for arquivada, quem depende dela fica em Não prontas.",
                blocks: "bloqueia",
                blocksNone: "não bloqueia nenhum card",
                blocksMore: "e mais {count}",
                more: "E mais {count} specs.",
                action: "Auditar backlog",
                starting: "Enfileirando…",
                noPermission: "Só quem dispara etapas pode auditar o backlog.",
                noRunner:
                    "Nenhum runner seu está online. A auditoria roda só no runner local.",
                noRunnerLink: "Registre ou inicie um runner",
                requestedBy: "Pedida por {login} em {date}.",
                status: {
                    queued: "Auditoria na fila, esperando um runner.",
                    running: "Auditoria rodando no seu runner.",
                    prOpen: "A auditoria abriu a PR #{number}. Revise e faça o merge no GitHub, depois sincronize o backlog.",
                    merged: "A PR #{number} foi mergeada. Sincronize o backlog para liberar os cards.",
                    closed: "A PR #{number} foi fechada sem merge.",
                    empty: "A última auditoria não encontrou nada para arquivar.",
                    failed: "A última auditoria falhou.",
                    failedRunnerOutdated:
                        "A última auditoria falhou: seu runner é anterior à auditoria. Atualize o runner e tente de novo.",
                    failedPullRequest:
                        "A auditoria terminou, mas o board não conseguiu abrir a PR da branch {branch}.",
                },
                openPullRequest: "Abrir PR #{number}",
                report: "Ver relatório",
                reportTitle: "Relatório da auditoria",
                started: "Auditoria na fila.",
                confirm: {
                    title: "Auditar o backlog?",
                    description:
                        "A auditoria roda {command} --sync no seu runner, com a sua assinatura do Claude, e leva alguns minutos. O que ela arquivar chega numa PR para você revisar e mergear.",
                    confirm: "Auditar",
                    cancel: "Cancelar",
                },
            },
            columnsLabel: "Colunas do quadro",
            columnColors: {
                names: {
                    slate: "Ardósia",
                    blue: "Azul",
                    violet: "Violeta",
                    teal: "Petróleo",
                    green: "Verde",
                    amber: "Âmbar",
                    orange: "Laranja",
                    rose: "Rosa",
                },
            },
            noExecutor:
                "Nenhum runner seu está online, então as etapas não podem ser disparadas.",
            noExecutorLink: "Registre ou inicie um runner",
            notices: {
                title: "Avisos do board",
                open: "Ver aviso",
                openMany: "Ver os {count} avisos",
            },
            dispatchPause: {
                pause: "Pausar disparos",
                resume: "Retomar",
                banner: "Disparos pausados por {login} em {date}. As etapas novas esperam na fila até alguém retomar.",
                paused: "Disparos pausados.",
                resumed: "Disparos retomados.",
                dialog: {
                    title: "Pausar os disparos deste board?",
                    description:
                        "Nada novo começa enquanto o board estiver pausado: arrastos, novas tentativas, comentários de PR e ciclos entram na fila e esperam você retomar.",
                    stopRuns: "Parar também as execuções em andamento",
                    stopRunsHintOne:
                        "1 rodando agora. Ela para como se você parasse o card.",
                    stopRunsHint:
                        "{count} rodando agora. Elas param como se você parasse cada card.",
                    cancel: "Cancelar",
                    confirm: "Pausar disparos",
                },
            },
            skipped: {
                title: "Arquivos do backlog que não viraram card",
                more: "e mais {count}",
                reasons: {
                    notFound: "arquivo não encontrado",
                    slugInvalid: "id inválido",
                    slugDuplicated: "id repetido",
                    limit: "acima do limite de arquivos",
                },
            },
            columns: {
                drafts: "Rascunhos",
                draftsHint: "Tarefas sendo escritas com você",
                addDraft: "Nova tarefa",
                tasks: "Tarefas",
                tasksHint: "Tarefas aprovadas, na ordem do board",
                notReadyHint: "Tarefas fora da fila de Tarefas",
                done: "Concluído",
                doneHint: "Depois do merge",
                outOfOrder: "Termine {column} antes",
                removedStage: "Etapa removida",
                removedStageHint: "Etapa que saiu do board.yml",
                discarded: "Descartados",
                discardedHint: "Fora do fluxo",
                discardedExpand: "Mostrar descartados ({count})",
                discardedCollapse: "Recolher descartados",
                countOne: "1 card",
                countOther: "{count} cards",
                countFiltered: "{count} de {total}",
                countFilteredLabel: "{count} de {total} cards",
                empty: {
                    filtered: "Nenhum card neste filtro.",
                    drafts: "Nenhum rascunho. Use Nova tarefa para descrever o que você quer construir.",
                    tasks: "As tarefas aprovadas aparecem aqui, na ordem do backlog.",
                    firstStage: "Arraste um card de Tarefas para cá.",
                    other: "Os cards chegam aqui quando a etapa anterior termina.",
                    discarded: "Nenhum card descartado.",
                },
            },
            discardDialog: {
                title: "Descartar {title}",
                description:
                    "O card sai do fluxo e vai para Descartados. Dá para reabrir depois.",
                descriptionVia:
                    "Antes de ir para Descartados, o board roda {stage} para registrar o descarte.",
                reason: {
                    label: "Motivo",
                    placeholder: "Por que este card não deve seguir?",
                    required: "Escreva o motivo.",
                    tooLong: "O motivo passa de {max} caracteres.",
                },
                titleMany: "Descartar {count} tarefas",
                descriptionMany:
                    "As tarefas saem do fluxo e vão para Descartados, todas com o mesmo motivo. Dá para reabrir cada uma depois.",
                descriptionViaMany:
                    "Antes de ir para Descartados, o board roda {stage} uma vez por tarefa: serão {count} execuções de agente.",
                partial:
                    "{discarded} de {total} foram para Descartados. Estas ficaram:",
                refusedItem: "{title}: {reason}",
                confirm: "Descartar",
                cancel: "Cancelar",
            },
            reopenDialog: {
                title: "Reabrir {title}",
                description:
                    "A branch e os artefatos ficam como estão; retrabalho e tentativas voltam a zero.",
                target: {
                    label: "Para onde",
                    stage: "Voltar para {stage}, parado",
                    tasks: "Voltar para Tarefas",
                },
                noStage:
                    "A etapa de onde ele saiu não existe mais no board.yml; ele volta para Tarefas.",
                confirm: "Reabrir",
                cancel: "Cancelar",
            },
            emptyBacklog: {
                title: "Nenhuma tarefa pronta ainda",
                body: "O board lê {index} e cria um card para cada tarefa com o status {readyStatus}.",
                foundNone: "Não encontrou nenhuma tarefa.",
                foundOne: "Encontrou 1 tarefa, nenhuma pronta.",
                foundOther: "Encontrou {count} tarefas, nenhuma pronta.",
                more: "e mais {count}",
                neverSyncedTitle: "Backlog ainda não sincronizado",
                neverSyncedBody:
                    "Sincronize para trazer as tarefas de {index}. Cada tarefa com o status {readyStatus} vira um card em Tarefas.",
            },
            notReady: {
                title: "Não prontas",
                countOne: "1 tarefa",
                count: "{count} tarefas",
                groups: {
                    approvable: "Aguardando aprovação",
                    dependency: "Dependências não entregues",
                    frontmatter: "Frontmatter inválido",
                    status: "Status fora do fluxo",
                    orphan: "Fora do índice",
                    delivered: "Entregues",
                },
                approve: "Aprovar",
                approveAria: "Aprovar {title}",
                discard: "Descartar",
                discardAria: "Descartar {title}",
                discardAll: "Descartar todas",
                discardAllAria:
                    "Descartar todas as tarefas com status fora do fluxo ({count})",
                discardReason: "Status {status} fora do fluxo do board",
                discardAllReason: "Status fora do fluxo do board",
            },
            startOnRelease: {
                mark: "Começar quando liberar",
                markAria: "Começar quando liberar: {title}",
                undo: "Desfazer",
                undoAria: "Desfazer o início automático: {title}",
                waiting: "Começa quando liberar · @{login}",
                waitingApproval: "Começa ao ser aprovada · @{login}",
                hint: "Usa a sua credencial.",
            },
            blockers: {
                frontmatterInvalid: "Frontmatter inválido na linha {line}",
                frontmatterInvalidNoLine: "Frontmatter inválido",
                frontmatterReason: "{message}: {reason}",
                frontmatterErrors: {
                    yamlInvalid: "o YAML não pôde ser lido",
                    notAMapping: "o cabeçalho não é uma lista de campos",
                    idMissing: "falta o campo id",
                    statusMissing: "falta o campo status",
                },
                statusBlocked: "Bloqueada: status {status}",
                dependencyPending: "Depende de {slug} ({status})",
                dependencyUnreadable:
                    "Depende de {slug} (frontmatter inválido)",
                dependencyMissing: "Depende de {slug}, que não está no backlog",
            },
            specStatus: {
                proposed: "Proposta",
                approved: "Aprovada",
                "in-progress": "Em andamento",
                done: "Concluída",
                deferred: "Adiada",
                rejected: "Rejeitada",
                superseded: "Substituída",
            },
            filters: {
                label: "Filtros do quadro",
                selected: "{field}, {count} selecionados",
                selectedOne: "{field}, 1 selecionado",
                showing: "{count} de {total} cards",
                none: "Nenhum card corresponde aos filtros.",
                clear: "Limpar filtros",
                turn: {
                    label: "Vez",
                    you: "Sua vez",
                    runner: "Vez do runner",
                },
                status: {
                    label: "Estado",
                    running: "Rodando",
                    waiting: "Aguardando você",
                    failed: "Falhou",
                    pullRequestOpen: "PR aberta",
                },
                cycle: {
                    label: "Ciclo",
                    startedAt: "Ciclo de {date}",
                    queuedAt: "Ciclo na fila desde {date}",
                    ended: "Ciclo encerrado",
                },
            },
            view: {
                label: "Modo de exibição do quadro",
                kanban: "Kanban",
                list: "Lista",
                sort: {
                    label: "Ordem da lista",
                    board: "Ordem do quadro",
                    result: "Resultado",
                },
            },
            card: {
                liveActivity: {
                    label: "Última ação:",
                    now: "agora",
                    minutes: "há {minutes} min",
                    hours: "há {hours} h",
                },
                result: {
                    stagePrefix: "Resultado de {stage}:",
                    title: "{stage}: {label}",
                },
                actions: "Ações de {title}",
                position: "Posição {position}",
                moveTo: "Mover para {column}",
                moveTop: "Mover para o topo",
                moveUp: "Subir",
                moveDown: "Descer",
                moved: "{title} movido para {column}.",
                discard: "Descartar…",
                reopen: "Reabrir…",
                discarding: "Descartando",
                discardedReason: "Motivo: {reason}",
                discarded: "{title} foi para Descartados.",
                discardStarted:
                    "O board vai rodar {stage} para registrar o descarte.",
                discardedMany: "Tarefas que foram para Descartados: {count}.",
                discardStartedMany:
                    "O board vai rodar {stage} uma vez por tarefa descartada ({count}).",
                reopened: "{title} voltou para {column}.",
                reordered: "{title} agora está na posição {position}.",
                orphan: "Tarefa removida",
                doneBySync: "Entregue no repositório",
                baseChecksFailed: "CI da base falhou",
                reverted: "Revertida",
                cycleBadge: "Ciclo",
                cycleBadgePending: "Ciclo · na fila",
                cycleBadgePaused: "Ciclo pausado",
                cover: "Capa de {title}",
                reworkLoop: "Volta {loop} de {max}",
                retryAttempt: "Tentativa {attempt} de {max}",
                triggered: "{title}: {column} disparada.",
                queued: "{title} entrou na fila de {column}.",
                stopped: "{title}: execução parada.",
                startedNow: "{title} vai rodar agora.",
                continued: "{title} vai continuar de onde parou.",
                runReason: {
                    timeout: "O agente não respondeu em {minutes} min.",
                    turnLimit: "A sessão passou do limite de {turns} turnos.",
                    dispatchFailed: "Não foi possível iniciar a etapa.",
                    stopped: "Parado por {login}.",
                    noRunner:
                        "Nenhum runner seu pegou esta etapa. Inicie o runner e rode de novo.",
                    runnerLost:
                        "O runner parou de responder no meio da etapa. Confira se a máquina está ligada e rode de novo.",
                    noCredential:
                        "Você não tem credencial que sirva a {column}.",
                    runnerOutdated:
                        "O runner desta máquina está desatualizado. Rode `pnpm --filter runner install-bin`.",
                    cloudUnauthorized:
                        "A tarefa agendada de {column} recusou o disparo. Troque o token dela.",
                    cloudRateLimited:
                        "A tarefa agendada de {column} passou do limite de disparos por hora. Rode de novo mais tarde.",
                    usageLimited:
                        "O limite de uso do Claude não voltou depois da espera. Rode de novo quando ele voltar.",
                    sandboxUnavailable:
                        "Esta máquina não roda o sandbox que o board pede. O motivo está na linha do tempo do card.",
                    claudeUnavailable:
                        "O serviço do Claude falhou durante a etapa. Costuma ser passageiro: rode de novo.",
                    outputLimit:
                        "A resposta do Claude passou do tamanho máximo. Veja no registro onde a sessão parou antes de rodar de novo.",
                    claudeLogin:
                        "O Claude Code do runner está sem login válido. A etapa falha de novo até você entrar com claude auth login.",
                    claudeError:
                        "O Claude Code encerrou a sessão com o erro {code}. Veja o registro antes de rodar de novo.",
                    claudeErrorUnnamed:
                        "O Claude Code encerrou a sessão com um erro que ele não identificou. Veja o registro antes de rodar de novo.",
                    unknown:
                        "O board não registrou por que esta execução falhou.",
                    ownedByOther:
                        "Quem disparou foi {login}. O ajuste é no runner ou na credencial dessa pessoa.",
                    awaitingApproval: "Plano pronto · aguarda sua aprovação",
                    continueOn:
                        "Continuar retoma a sessão no runner {runner}, de {login}.",
                    continueLimit:
                        "Esta etapa já continuou uma vez. Rode de novo para começar do zero.",
                    continueExpired:
                        "O runner descarta a sessão guardada depois de {hours} h. Rode de novo para começar do zero.",
                },
                pullRequest: {
                    open: "PR #{number}",
                    closed: "PR #{number} fechada sem merge",
                    checks: {
                        pending: "checks pendentes",
                        success: "checks passando",
                        failure: "checks falhando",
                    },
                    review: {
                        prefix: "Review da PR:",
                        approved: "Aprovada",
                        changes_requested: "Mudanças pedidas",
                    },
                    preview: {
                        label: "Preview",
                        more: "+{count}",
                        open: "Abrir {environment} em nova aba",
                        state: {
                            pending: "preview em andamento",
                            success: "preview pronto",
                            failure: "preview falhou",
                        },
                    },
                },
                failureActions: {
                    openLog: "Ver registro da sessão",
                    openLogAria: "Ver registro da sessão: {title}",
                    openRunners: "Ver meus runners",
                    openRunnersAria: "Ver meus runners: {title}",
                    openScheduledTasks: "Ver tarefas agendadas",
                    openScheduledTasksAria: "Ver tarefas agendadas: {title}",
                    openSettings: "Ver configuração do board",
                    openSettingsAria: "Ver configuração do board: {title}",
                },
                runActions: {
                    rerun: "Rodar de novo",
                    rerunAria: "Rodar de novo: {title}",
                    stop: "Parar",
                    stopAria: "Parar: {title}",
                    approve: "Aprovar e seguir",
                    approveAria: "Aprovar e seguir: {title}",
                    runNow: "Rodar agora",
                    runNowAria: "Rodar agora: {title}",
                    continue: "Continuar",
                    continueAria: "Continuar de onde parou: {title}",
                    cancelWait: "Cancelar espera",
                    cancelWaitAria: "Cancelar espera: {title}",
                },
                states: {
                    idle: "Parado",
                    queued: "Na fila",
                    running: "Rodando",
                    waiting_input: "Aguardando você",
                    failed: "Falhou",
                },
                turn: {
                    running: "Rodando em {runner}",
                    waitingRunner: "Esperando runner",
                    retry: "Nova tentativa {when}",
                    usageLimit: "Limite do Claude · volta às {time}",
                    inSeconds: "em {seconds} s",
                    inMinutes: "em {minutes} min",
                    yourTurn: "Sua vez",
                    dispatchPaused: "Board pausado",
                    pullRequestOpen: "PR aberta",
                },
            },
        },
        imageAttachments: {
            attach: "Anexar imagem",
            hint: "Até {count} imagens PNG, JPEG ou WebP de {size} MB cada. Também dá para colar ou arrastar.",
            tooMany: "No máximo {count} imagens.",
            typeNotAllowed: "{name} não é PNG, JPEG nem WebP.",
            dropHint: "Solte para anexar",
            expired: "Imagem expirada",
            unavailable: "O link da imagem expirou. Recarregue a página.",
            attachedBy: "Anexada por {login}",
        },
        drafts: {
            status: {
                writing: "Escrevendo",
                waiting: "Aguardando você",
                ready: "Tarefa pronta",
                split: "Divisão proposta",
                failed: "Falhou",
                idle: "Parado",
            },
            card: {
                origin: "Escrita a partir de texto",
                originWithOneAttachment: "Escrita a partir de texto e 1 anexo",
                originWithAttachments:
                    "Escrita a partir de texto e {count} anexos",
                answer: "Responder",
                approve: "Aprovar tarefa",
                read: "Ler tarefa",
                seeParts: "Ver partes",
                partOf: "Parte {part} de {total}",
                partOfDepending:
                    "Parte {part} de {total} · depende de {titles}",
            },
            split: {
                title: "Divisão do pedido",
                description:
                    "O agente separou o pedido em {count} partes, na ordem de entrega. Marque as que viram rascunho; as outras ficam dispensadas.",
                readOnlyDescription:
                    "O agente separou o pedido em {count} partes, na ordem de entrega.",
                dependsOn: "Depende de: {titles}",
                showRequest: "Ver pedido completo",
                warningTitle: "Dependência fora da seleção",
                warning:
                    "{part} depende de {dependency}, que não está marcada.",
                create: "Criar {count} rascunhos",
                createOne: "Criar 1 rascunho",
                runs: "A escrita de cada tarefa começa em seguida: {count} execuções.",
                runsOne: "A escrita da tarefa começa em seguida: 1 execução.",
                noneSelected:
                    "Marque pelo menos uma parte. Para não seguir com nenhuma, descarte o rascunho.",
                created:
                    "{count} rascunhos criados. A escrita já entrou na fila.",
                createdOne: "1 rascunho criado. A escrita já entrou na fila.",
                createdNotQueued:
                    "Rascunhos criados, mas a escrita não começou em {count}. Abra o rascunho e rode de novo.",
                resultTitle: "O pedido virou estas tarefas",
                draftCreated: "Rascunho criado",
                dismissed: "Dispensada",
                origin: "Parte {part} de {total} de {title}",
                originDependsOn: "Depende de:",
                originMissing: "Ficou fora da divisão: {titles}",
            },
            newSpec: {
                open: "Nova tarefa",
                title: "Nova tarefa",
                description:
                    "Conte o que você quer, do seu jeito. Um agente lê o código, pergunta o que faltar e escreve a tarefa no formato do repositório.",
                textLabel: "O que você quer construir?",
                textPlaceholder:
                    "Ex.: quero ser avisado quando um card parar esperando resposta.",
                textRequired: "Descreva o que você quer construir.",
                textTooLong: "O pedido passa de {max} caracteres.",
                similar: {
                    title: "Tarefas parecidas",
                    hint: "Veja se alguma já cobre o que você quer. Se não, crie assim mesmo.",
                    open: "Abrir {title} em nova aba",
                    countOne: "1 tarefa parecida neste board.",
                    count: "{count} tarefas parecidas neste board.",
                },
                attachments: "Anexos",
                attach: "Anexar print, PDF ou texto",
                attachHint: "Até {count} arquivos de {size} MB cada.",
                removeAttachment: "Remover {name}",
                attachmentsOff:
                    "Anexos estão desligados neste ambiente: o armazenamento de arquivos não está configurado.",
                tooMany: "No máximo {count} anexos por tarefa.",
                tooLarge: "{name} passa de {size} MB.",
                typeNotAllowed:
                    "{name} não é imagem (PNG, JPEG, WebP), PDF nem texto (.txt, .md).",
                uploading: "Enviando…",
                uploaded: "Enviado",
                retry: "Tentar de novo",
                dropHint: "Solte para anexar",
                cancel: "Cancelar",
                discardDraft: "Descartar rascunho",
                attachmentsNotKept:
                    "Os anexos não ficam guardados; o texto sim.",
                submit: "Criar",
                submitting: "Criando…",
                created:
                    "Rascunho criado. O agente começou a escrever a tarefa.",
                createdNotQueued:
                    "Rascunho criado, mas a escrita não começou. Abra o card e rode de novo.",
            },
            detail: {
                request: "Seu pedido",
                attachments: "Anexos",
                inDrafts: "em Rascunhos",
                round: "{round}ª rodada de perguntas",
                requestedBy: "pedida por {login} em {date}",
                followupFrom: "Sugerida no card {title}",
                draftTitle: "Rascunho da tarefa",
                draftMissing:
                    "O agente ainda não gravou o rascunho na branch {branch}.",
                approve: "Aprovar tarefa e mandar para Tarefas",
                revise: "Pedir mudança",
                approveHint: "Libera quando não houver perguntas abertas",
                approveWritingHint: "Libera quando a rodada atual terminar",
                approveFailedHint:
                    "A última rodada falhou. Rode de novo antes de aprovar.",
                approveIdleHint:
                    "A escrita ainda não terminou uma rodada. Rode de novo para começar.",
                approved: "Tarefa aprovada. O card está em Tarefas.",
                approvedStarted:
                    "Tarefa aprovada. O card entrou na primeira etapa.",
                approvedBy: "Aprovada por {login} em {date}",
                discard: "Descartar rascunho",
                discardTitle: "Descartar este rascunho?",
                discardDescription:
                    "O card sai do quadro. A branch {branch} continua no GitHub com o que o agente já gravou.",
                discardConfirm: "Descartar",
                discardCancel: "Manter rascunho",
                discarded: "Rascunho descartado.",
            },
        },
        executorChoice: {
            label: "Onde roda",
            auto: "Automático",
            autoDescription:
                "Runner local se algum estiver online; senão, a nuvem.",
            local: "Runner local",
            localDescription: "Roda num runner seu.",
            localBusy: "Seus runners estão ocupados: a etapa espera uma vaga.",
            cloud: "Nuvem",
            cloudDescription: "Roda na sua tarefa agendada desta etapa.",
            loading: "Carregando onde a etapa pode rodar…",
        },
        trigger: {
            title: "Disparar a etapa {column}?",
            rerunTitle: "Rodar {column} de novo?",
            approveTitle: "Aprovar e seguir para {column}?",
            description:
                "“{title}” entra em {column}. O agente roda a etapa na branch do card e escreve o resultado no card.",
            rerunDescription:
                "O agente roda {column} de novo em “{title}”, na branch do card, e escreve o resultado no card.",
            approveDescription:
                "O agente roda {column} em “{title}”, na branch do card, e escreve o resultado no card.",
            command: "Comando",
            modelAndEffort: "Modelo e esforço",
            branch: "Branch do card",
            limit: "Limite",
            turns: "{count} turnos",
            estimate: {
                label: "Duração típica",
                rangeMinutes: "costuma levar {from}–{to} min",
                range: "costuma levar {from} a {to}",
                about: "costuma levar cerca de {value}",
                note: "Mediana e p80 das últimas {count} execuções com sucesso.",
                units: {
                    minutes: "{m} min",
                    hours: "{h} h",
                    hoursMinutes: "{h} h {m} min",
                },
            },
            cyclePending:
                "Esta tarefa está na fila de um ciclo. Rodar agora tira ela do fluxo do ciclo: quando chegar a vez dela, o ciclo dispara a primeira etapa de novo ou conta a tarefa como falha.",
            wipFull:
                "A coluna {column} já tem o máximo de cards rodando ({wip}). O card entra na fila e começa quando uma vaga abrir.",
            fakeExecutor: "Executor de teste: o resultado é simulado.",
            localExecutor: "Roda no seu runner local.",
            cloudExecutor: "Roda na sua tarefa agendada, na nuvem.",
            cancel: "Cancelar e voltar o card",
            cancelRerun: "Cancelar",
            feedbackLabel: "O que mudar (opcional)",
            feedbackDescription:
                "O agente recebe este texto como contexto da execução, junto dos comentários feitos desde a última vez que esta etapa rodou.",
            feedbackTooLong: "O pedido passa de {max} caracteres.",
            revise: {
                title: "Pedir mudança nesta tarefa",
                description:
                    "O agente faz mais uma rodada em “{title}” e escreve no card o que mudou. A tarefa volta a ser aprovável quando a rodada terminar sem perguntas.",
                confirm: "Pedir mudança",
                feedbackLabel: "O que mudar",
                feedbackDescription:
                    "O agente parte da tarefa que já está na branch. Os comentários feitos desde a última rodada vão junto.",
                feedbackRequired: "Escreva o que mudar.",
            },
            confirm: "Disparar {column}",
            confirmRerun: "Rodar de novo",
            confirmApprove: "Aprovar e seguir",
            modelChoice: {
                toggle: "Trocar modelo e esforço",
                model: "Modelo",
                effort: "Esforço",
                hint: "Vale só para esta execução. O padrão da etapa continua no board.yml.",
                stageDefault: "padrão da etapa: {model} · {effort}",
            },
        },
        cycles: {
            loadError: "Não foi possível carregar os ciclos.",
            list: {
                title: "Ciclos",
                description:
                    "Um ciclo leva as tarefas escolhidas da Análise até Testando ou até a PR, sem parar para perguntar. As decisões que o agente tomar sozinho ficam anotadas no ciclo.",
                newCycle: "Novo ciclo",
                empty: "Nenhum ciclo ainda. Use Novo ciclo para escolher as tarefas.",
                specsCount: "{count} tarefas",
                specsCountOne: "1 tarefa",
                columns: {
                    startedAt: "Início",
                    specs: "Tarefas",
                    status: "Status",
                    startedBy: "Iniciado por",
                },
                queuedAt: "Na fila desde {date}",
            },
            status: {
                queued: "Na fila",
                running: "Rodando",
                paused: "Pausado",
                finished: "Concluído",
                stopped: "Parado",
            },
            endReason: {
                completed: "Todas as tarefas saíram do ciclo.",
                stopped: "Parado por {login}.",
                item_failed: "Parou porque uma tarefa falhou.",
            },
            itemStatus: {
                pending: "Aguardando a vez",
                running: "Rodando",
                done: "Pronta",
                waiting_input: "Aguardando você",
                failed: "Falhou",
                skipped: "Pulada",
                stopped: "Parada",
                removed: "Tirada por {login}",
            },
            until: {
                testing: "até Testando",
                pull_request: "até abrir a PR",
            },
            concurrency: {
                one: "uma por vez",
                two: "até 2 ao mesmo tempo",
            },
            origin: {
                schedule: "Iniciado pela agenda de @{login}",
            },
            new: {
                title: "Novo ciclo",
                description:
                    "Leva cada tarefa escolhida da Análise até a PR sem parar para perguntar. Quando precisa decidir, o agente segue a política do repositório e anota a decisão no relatório do ciclo.",
                queuedNotice:
                    "Já existe um ciclo rodando. Este entra na fila e começa quando ele terminar.",
                viewCurrent: "Ver ciclo atual",
                specs: {
                    title: "Tarefas do ciclo",
                    hint: "Escolha as tarefas na ordem em que devem rodar.",
                    empty: "Nenhuma tarefa pronta em Tarefas. Só entram tarefas aprovadas que não estão rodando nem em outro ciclo.",
                    position: "{position}ª no ciclo",
                },
                until: {
                    label: "Até onde vai",
                    testing: "Até Testando",
                    pull_request: "Até abrir a PR",
                },
                executor: {
                    planTitle: "Onde cada etapa roda",
                    fallback: {
                        stage_not_accepted:
                            "o board.yml não aceita esse executor nesta etapa: roda em Automático",
                        no_cloud_task:
                            "você não tem tarefa agendada para esta etapa: roda em Automático",
                    },
                },
                concurrency: {
                    label: "Tarefas ao mesmo tempo",
                    one: "Uma por vez",
                    two: "Até 2",
                    runnersWarning:
                        "Duas tarefas ao mesmo tempo precisam de duas vagas de runner online: dois runners, ou um iniciado com --slots 2. Agora você tem {count}.",
                },
                onFailure: {
                    label: "Se uma tarefa falhar",
                    skip: "Pular para a próxima",
                    stop: "Parar o ciclo",
                },
                footer: "As PRs abrem como o board.yml manda; o merge é seu.",
                submit: "Iniciar ciclo com {count} tarefas",
                submitOne: "Iniciar ciclo com 1 tarefa",
                submitNone: "Escolha ao menos uma tarefa",
                dependencies: {
                    title: "Dependências fora da main",
                    same_cycle:
                        "{spec} depende de {dependency}, que está neste ciclo. A branch de {spec} sai da main sem o código de {dependency}.",
                    not_delivered:
                        "{spec} depende de {dependency}, que ainda não está na main.",
                    unknown:
                        "{spec} depende de {dependency}, que não está no board.",
                },
                cancel: "Cancelar",
                created: "Ciclo iniciado.",
                queued: "Ciclo na fila.",
                validation: {
                    specsRequired: "Escolha pelo menos uma tarefa.",
                    specsMax: "Um ciclo leva no máximo {max} tarefas.",
                },
            },
            detail: {
                executor: "Onde roda: {executor}",
                title: "Ciclo de {date}",
                queuedTitle: "Ciclo na fila desde {date}",
                summary:
                    "{count} tarefas · {concurrency} · {until} · iniciado por {login}",
                summaryOne:
                    "1 tarefa · {concurrency} · {until} · iniciado por {login}",
                notFound: "Ciclo não encontrado.",
                counters: {
                    pullRequests: "tarefas com PR aberta",
                    done: "tarefas prontas",
                    decisions: "decisões tomadas sem você",
                    review: "decisões de produto para revisar",
                    elapsed: "rodando até agora",
                    total: "duração",
                },
                elapsed: {
                    minutes: "{minutes} min",
                    hours: "{hours} h {minutes} min",
                },
                pause: {
                    button: "Pausar",
                    resume: "Retomar",
                    pausing:
                        "Pausando: {count} etapas em andamento terminam e nenhuma outra começa.",
                    pausingOne:
                        "Pausando: a etapa em andamento termina e nenhuma outra começa.",
                    pausedBy: "Pausado por {login} em {date}.",
                    done: "Ciclo pausado. O que está rodando termina e nada novo começa.",
                    resumed: "Ciclo retomado.",
                },
                stop: {
                    button: "Parar o ciclo",
                    title: "Parar o ciclo?",
                    description:
                        "As etapas em andamento são interrompidas e as tarefas que ainda não começaram ficam de fora. Os cards ficam onde estão, e o que os agentes já enviaram para as branches continua lá.",
                    cancel: "Continuar rodando",
                    confirm: "Parar o ciclo",
                    done: "Ciclo parado.",
                },
                progress: {
                    title: "Andamento",
                    spec: "Tarefa",
                    done: "feita",
                    pending: "—",
                    pullRequest: "#{number}",
                    pullRequestDraft: "#{number} rascunho",
                    reworkLoop: "volta {loop}",
                    queuedHint: "O andamento aparece quando o ciclo começar.",
                    forecast: {
                        range: "Previsão de término: entre {from} e {to}",
                        about: "Previsão de término: por volta de {time}",
                        hint: "Soma o tempo típico das etapas que faltam, uma tarefa depois da outra. Com dois runners termina antes, e uma volta de retrabalho atrasa.",
                    },
                    contention: "Espera por {list}: mexem nos mesmos arquivos.",
                    queue: {
                        column: "Fila",
                        up: "Subir",
                        down: "Descer",
                        remove: "Tirar do ciclo",
                        upAria: "Subir {title}",
                        downAria: "Descer {title}",
                        removeAria: "Tirar {title} do ciclo",
                        moved: "{title} agora está na posição {position}.",
                        removed: "{title} saiu do ciclo.",
                    },
                },
                removeItem: {
                    title: "Tirar {title} do ciclo?",
                    description:
                        "O card fica onde está e pode entrar em outro ciclo. As outras tarefas seguem na mesma ordem.",
                    dependentOne: "{list} depende dela e continua no ciclo.",
                    dependentMany: "{list} dependem dela e continuam no ciclo.",
                    cancel: "Manter no ciclo",
                    confirm: "Tirar do ciclo",
                },
                decisions: {
                    title: "Decisões tomadas sem você",
                    empty: "Nenhuma decisão registrada ainda.",
                    where: "{spec} · {stage}",
                    rule: {
                        policy: "Política do repositório",
                        spec: "Recomendação da tarefa",
                        repo_pattern: "Padrão do repositório",
                        least_impact: "Menor impacto",
                    },
                    review: {
                        agree: "Concordo",
                        change: "Mudar",
                        agreedBy: "{login} concordou.",
                        changedBy: "Mudança de {login}:",
                        pending: "Volta para {stage} quando o ciclo terminar.",
                        applied: "Voltou para {stage} em {date}.",
                        notApplied: "Não aplicada: {reason}",
                        notAppliedStopped:
                            "Não aplicada porque o ciclo foi parado. Use Mudar para aplicar agora.",
                        agreedToast: "Decisão confirmada.",
                        changedToast: "Mudança registrada.",
                    },
                },
                changeDecision: {
                    title: "Mudar a decisão",
                    original: "Decisão do agente",
                    answerLabel: "Nova resposta",
                    answerPlaceholder: "O que o agente deve fazer no lugar",
                    returnLater:
                        "Quando o ciclo terminar, {spec} volta para {stage}.",
                    returnNow: "{spec} volta para {stage} agora.",
                    redo: "Etapas que rodam de novo: {stages}.",
                    earlier:
                        "Outra mudança já leva {spec} de volta para {stage}, que vem antes.",
                    cancel: "Cancelar",
                    confirm: "Mudar decisão",
                    validation: {
                        required: "Escreva a nova resposta.",
                        max: "Use no máximo {max} caracteres.",
                    },
                },
                infra: {
                    title: "Pendências de infraestrutura",
                    description:
                        "O que os agentes anotaram como trabalho fora do código: variável de ambiente, credencial, regra a publicar.",
                    empty: "Nenhuma pendência de infraestrutura anotada.",
                },
                review: {
                    title: "Para revisar",
                    description:
                        "Decisões de produto que o agente tomou sozinho e marcou para você conferir.",
                    empty: "Nenhuma decisão de produto para revisar.",
                },
                tabs: {
                    label: "Seções do ciclo",
                    decisions: "Decisões ({count})",
                    review: "Para revisar ({count})",
                },
                activity: {
                    title: "Atividade",
                    empty: "Nenhuma atividade ainda.",
                    where: "{time} · {spec} · {stage}",
                    whereQueue: "{time} · {spec}",
                    queueMove: "{login} mudou da {from}ª para a {to}ª posição.",
                    queueRemove: "{login} tirou do ciclo.",
                },
            },
        },
        stop: {
            title: "Parar {column}?",
            description:
                "A execução atual é interrompida e o card fica parado nesta coluna. O que o agente já enviou para a branch continua lá.",
            cancel: "Continuar rodando",
            confirm: "Parar execução",
        },
        discoveries: {
            loadError: "Não foi possível carregar as descobertas.",
            title: "Descobrir tarefas",
            subtitle:
                "Um agente lê o código e o backlog, olha o que ferramentas parecidas oferecem e propõe tarefas novas, com as fontes. Nada entra no board sem você aceitar.",
            new: {
                title: "Nova descoberta",
                sources: {
                    label: "Onde procurar",
                    code: "Código do repositório",
                    backlog: "Backlog e tarefas atuais",
                    web: "Pesquisa na web",
                    webOff: "A pesquisa na web está desligada na configuração do board.",
                    required: "Escolha ao menos um lugar para procurar.",
                },
                focus: {
                    label: "Foco",
                    balanced: "Equilibrado",
                    product: "Produto",
                    dx: "Experiência de dev",
                    trust: "Confiança",
                },
                context: {
                    label: "Contexto",
                    optional: "(opcional)",
                    placeholder:
                        "O que está acontecendo agora? Por exemplo: vamos usar o board com mais 2 pessoas a partir de janeiro.",
                    tooLong: "O contexto passa de {max} caracteres.",
                },
                count: { label: "Quantas propostas" },
                submit: "Começar descoberta",
                submitting: "Começando…",
                runsOn: "Roda {command} no seu runner {runner}",
                runsOnFake: "Roda no executor de teste, sem agente real.",
                runsOnCloud:
                    "Roda {command} na nuvem, na sua tarefa agendada de Rascunhos.",
                noRunner:
                    "Nenhum runner seu está online. Inicie o runner para começar uma descoberta.",
                alreadyRunning: "Já tem uma descoberta rodando neste board.",
                started: "Descoberta na fila. As propostas aparecem aqui.",
            },
            history: {
                title: "Descobertas deste board",
                empty: "Nenhuma descoberta ainda.",
                now: "Agora",
                focusLine: "Foco em {focus}",
                separator: " · ",
                counts: {
                    proposals: "{count} propostas",
                    proposalsOne: "1 proposta",
                    accepted: "{count} aceitas",
                    acceptedOne: "1 aceita",
                    discarded: "{count} descartadas",
                    discardedOne: "1 descartada",
                },
                openAria: "Abrir a descoberta de {when}",
            },
            focusInline: {
                balanced: "equilíbrio",
                product: "produto",
                dx: "experiência de dev",
                trust: "confiança",
            },
            sourcesInline: {
                code: "código",
                backlog: "backlog",
                web: "web",
            },
            status: {
                running: "Pesquisando",
                pending: "{count} para decidir",
                failed: "Falhou",
                done: "Concluída",
            },
            detail: {
                executor: "Onde roda: {executor}",
                title: "Descoberta de {when}",
                sources: "{list}",
                listSeparator: ", ",
                listAnd: " e ",
                focus: "Foco em {focus}",
                intro: "{count} propostas. Aceitar manda a tarefa para Rascunhos, pronta para aprovar; refinar faz o agente perguntar antes.",
                introOne:
                    "1 proposta. Aceitar manda a tarefa para Rascunhos, pronta para aprovar; refinar faz o agente perguntar antes.",
                waiting:
                    "O agente está lendo o repositório. As propostas aparecem aqui conforme ficam prontas.",
                empty: "Esta descoberta não trouxe propostas.",
                notFound: "Descoberta não encontrada.",
                failedTitle: "A descoberta não terminou.",
                failed: {
                    timeout: "Passou do tempo limite da etapa.",
                    no_runner:
                        "Nenhum runner seu pegou a descoberta a tempo. Inicie o runner e comece de novo.",
                    runner_lost:
                        "O runner parou de responder no meio da descoberta. Confira se a máquina está ligada e comece de novo.",
                    turn_limit: "A sessão passou do limite de turnos.",
                    agent: "O agente encerrou sem concluir.",
                    stopped: "A descoberta foi parada.",
                    usage_limited:
                        "A assinatura do Claude chegou ao limite de uso. Comece a descoberta de novo depois que ele voltar.",
                    dispatch_failed:
                        "O board não conseguiu entregar a descoberta ao runner.",
                    no_credential:
                        "Nenhuma credencial sua serve a esta etapa. Veja Minhas credenciais.",
                    runner_outdated:
                        "O runner desta máquina está desatualizado. Rode `pnpm --filter runner install-bin`.",
                    cloud_unauthorized:
                        "A tarefa agendada recusou o disparo. Troque o token em Minhas credenciais.",
                    cloud_rate_limited:
                        "A tarefa agendada passou do limite de disparos por hora. Rode de novo mais tarde.",
                    sandbox_unavailable:
                        "A máquina do runner não roda o sandbox que o board pede. Veja o motivo e comece de novo.",
                },
                decided: "Já decididas",
                hideStarted: "Ocultar tarefas já iniciadas",
                hideStartedEmpty:
                    "Nenhuma proposta aceita fora das tarefas já iniciadas.",
            },
            proposal: {
                status: {
                    pending: "Para decidir",
                    accepted: "Aceita · em Rascunhos",
                    discarded: "Descartada",
                },
                evidence: {
                    code: "No código",
                    backlog: "No backlog",
                    web: "Fora daqui",
                    sources: "{count} fontes",
                    sourcesOne: "1 fonte",
                },
                value: "Valor {value}",
                effort: "esforço {effort}",
                valueEffortSeparator: " · ",
                values: { high: "alto", medium: "médio", low: "baixo" },
                efforts: { small: "pequeno", medium: "médio", large: "grande" },
                dependsOn: "Depende de: {list}",
                accept: "Aceitar",
                acceptRefine: "Aceitar e refinar com perguntas",
                discard: "Descartar",
                accepting: "Aceitando…",
                accepted: "Proposta aceita. O rascunho está em Rascunhos.",
                acceptedNotQueued:
                    "Proposta aceita. O rascunho está em Rascunhos; rode a escrita de novo pela página do card.",
                openCard: "Abrir o rascunho {title}",
                discarded: "Proposta descartada.",
            },
            discard: {
                title: "Descartar proposta",
                description:
                    "A proposta não volta nas próximas descobertas deste board.",
                reason: {
                    label: "Motivo",
                    placeholder: "Por que esta proposta não entra?",
                    required: "Escreva o motivo do descarte.",
                    tooLong: "O motivo passa de {max} caracteres.",
                },
                confirm: "Descartar",
                cancel: "Cancelar",
            },
        },
        metrics: {
            title: "Números",
            description:
                "O que passou pelo board no período: entregas, quantas vezes alguém precisou intervir, falhas e tempo de cada etapa.",
            loadError: "Não foi possível carregar os números.",
            period: { label: "Período", days7: "7 dias", days30: "30 dias" },
            range: "De {from} a {to} · calculado às {time}",
            truncated:
                "O período tem mais registros do que a página lê de uma vez. Os números podem estar abaixo do real.",
            empty: "Nada passou pelo board neste período.",
            summary: {
                label: "Resumo do período",
                reachedPullRequest: "Chegaram a {column}",
                reachedPullRequestFallback: "Chegaram à PR",
                noPullRequestStage: "Este board não tem etapa de PR.",
                noValue: "—",
                done: "Concluídas",
                interventions: "Intervenções",
                daysWithoutIntervention: "Dias sem intervenção",
                daysOf: "{count} de {total}",
                todayIncluded: "Conta o dia de hoje até agora.",
                answers: "Respostas a perguntas",
                approvals: "Aprovações e descartes",
            },
            interventions: {
                title: "Intervenções por tipo",
                columns: { kind: "Tipo", count: "Quantidade" },
                kind: {
                    move: "Movimentos manuais",
                    trigger: "Etapas disparadas à mão",
                    rerun: "Rodar de novo",
                    continue_stage: "Continuar",
                    stop: "Paradas",
                    cycle_start: "Ciclos iniciados à mão",
                },
            },
            stages: {
                title: "Por etapa",
                columns: {
                    stage: "Etapa",
                    succeeded: "Com sucesso",
                    failed: "Falhas",
                    retries: "Novas tentativas que deram certo",
                    averageDuration: "Tempo médio",
                },
                retriesValue: "{succeeded} de {total}",
                noDuration: "Sem dado",
                empty: "Nenhuma execução no período.",
            },
            stalled: {
                title: "Cards sem movimento",
                description:
                    "O que está parado agora em Rascunhos e nas etapas. O período acima não muda esta lista.",
                limit: "Mínimo de dias sem movimento",
                dayOne: "1 dia",
                dayOther: "{count} dias",
                total: "{cards} sem movimento há {limit} ou mais.",
                empty: "Nenhum card sem movimento há {limit} ou mais.",
                loading: "Carregando os cards…",
                since: "há {days}",
                approval: "Aguardando aprovação",
            },
            deliveries: {
                title: "Entregas do período",
                copy: "Copiar como markdown",
                copied: "Lista copiada como markdown.",
                copyFailed: "Não foi possível copiar a lista.",
                empty: "Nenhum card concluído neste período.",
                truncated:
                    "O período tem mais entregas do que a página lista. Aparecem as {count} mais recentes.",
                deliveredAt: "Concluído em {when}",
                pullRequest: "PR #{number}",
                pullRequestAria: "Abrir a PR #{number} no GitHub",
                noPullRequest: "Sem PR",
                doneBySync: "Concluído pela sincronização do backlog",
                noObservation: "Sem observação de negócio.",
                markdownHeading: "Entregas de {from} a {to}",
                reverted: "Revertida",
                revertedNote: "(revertida)",
            },
            failures: {
                title: "Falhas por motivo",
                columns: {
                    stage: "Etapa",
                    reason: "Motivo",
                    count: "Quantidade",
                },
                empty: "Nenhuma falha no período.",
            },
        },
        cardDetail: {
            columnNav: {
                previous: "Card anterior nesta coluna",
                next: "Próximo card nesta coluna",
            },
            unpushedWork: {
                title: "Parte do trabalho não subiu para a branch",
                commitOne:
                    "1 commit não estava no remoto quando a etapa fechou.",
                commitMany:
                    "{count} commits não estavam no remoto quando a etapa fechou.",
                files: "Arquivos sem commit:",
                moreOne: "e mais 1 arquivo",
                moreMany: "e mais {count} arquivos",
                uncheckedTitle: "Envio do trabalho não conferido",
                unchecked:
                    "O runner não conseguiu conferir se o trabalho subiu para a branch. Confira a branch antes de seguir.",
            },
            infraPending: {
                title: "Pendências de infraestrutura",
                markDone: "Marcar como feita",
                reopen: "Reabrir",
                doneBy: "Feita por {login} em {when}",
                markedToast: "Pendência marcada como feita.",
                reopenedToast: "Pendência reaberta.",
            },
            verification: {
                title: "Verificação do runner",
                passed: "Passou",
                failed: "Falhou",
                timed_out: "Passou do tempo",
                notMeasured: "Não medido",
                failures: "Falha {count} de {max}",
                passedAfterFailure: "Falhou uma vez antes de passar.",
                exitCode: "código de saída {code}",
                output: "Final da saída",
                outputLabel: "Final da saída do comando de verificação",
                noOutput: "O comando não escreveu nada.",
                reasons: {
                    no_runner:
                        "A etapa não rodou em um runner local, então ninguém executou o comando.",
                    sandbox:
                        "O board usa sandbox, e o comando rodaria fora dele.",
                    runner_outdated:
                        "Este runner é anterior à verificação. Atualize o runner para medir.",
                },
            },
            suggestions: {
                title: "Tarefas sugeridas",
                draft: "Criar rascunho",
                dismiss: "Dispensar",
                draftedBy: "Rascunho criado por {login} em {when}",
                dismissedBy: "Dispensada por {login} em {when}",
                openDraft: "Abrir rascunho",
                draftedToast: "Rascunho criado em Rascunhos.",
                draftedNotQueuedToast:
                    "Rascunho criado, mas a escrita não começou. Abra o rascunho e rode de novo.",
                dismissedToast: "Sugestão dispensada.",
            },
            stageResults: {
                title: "Resultados",
            },
            nextStep: {
                title: "O que acontece agora",
                running:
                    "O runner {runner} está rodando {column}. Não precisa fazer nada: o card muda sozinho quando a etapa terminar.",
                runningBoard:
                    "O board está rodando {column}. O card muda sozinho quando a etapa terminar.",
                waitingRunner:
                    "Agora é com o runner: {column} começa quando um runner seu pegar a etapa, em até 2 minutos.",
                waitingRunnerBusy:
                    "Agora é com o runner: seus runners estão ocupados, e {column} começa quando um deles terminar.",
                waitingRunnerOffline:
                    "{column} está esperando um runner, mas nenhum runner seu está online. Inicie um no terminal:",
                queued: "O card está na fila de {column} e começa quando abrir uma vaga na coluna.",
                retry: "Nova tentativa de {column} {when}. Um runner seu pega a etapa quando chegar a hora.",
                retryOffline:
                    "Nova tentativa de {column} {when}, mas nenhum runner seu está online. Inicie um no terminal:",
                usageLimit:
                    "O limite de uso do Claude acabou. {column} roda de novo sozinha em {when}, e isso não conta como tentativa. Se o limite já voltou, use Rodar agora.",
                usageLimitOffline:
                    "O limite de uso do Claude acabou. {column} roda de novo em {when}, mas nenhum runner seu está online. Inicie um no terminal:",
                usageLimitContinues:
                    "O limite de uso do Claude acabou. {column} continua de onde parou em {when}, no runner {runner}, e isso não conta como tentativa. Se ele não estiver disponível 15 minutos depois, a etapa recomeça em outro runner seu.",
                retryContinues:
                    "{column} passou do prazo e continua de onde parou {when}, no runner {runner}. Se ele não estiver disponível 15 minutos depois, a etapa recomeça em outro runner seu.",
                waitingRunnerContinues:
                    "Agora é com o runner {runner}, que guardou a sessão: {column} continua de onde parou. Se ele não estiver disponível em 15 minutos, a etapa recomeça em outro runner seu.",
                answer: "Sua vez: o agente fez perguntas. Responda abaixo para a etapa continuar.",
                review: "Sua vez: há mudanças pedidas na PR. Leia a review no GitHub, corrija e dê push. Se já corrigiu, peça uma nova review a quem pediu.",
                failed: "Sua vez: {column} falhou. A causa e o próximo passo estão no topo do card.",
                rerun: "Sua vez: a etapa parou esperando você. Rode de novo para continuar.",
                checks: "Sua vez: os checks da PR continuam falhando depois das correções automáticas. Veja na linha do tempo quais falharam, corrija e dê push; o push zera a contagem.",
                approve:
                    "Sua vez: {column} terminou. Revise o resultado e aprove para seguir para {next}.",
                merge: "Sua vez: a pull request está pronta. Revise e faça o merge.",
                dispatchPaused:
                    "Os disparos deste board estão pausados. {column} começa quando alguém retomar.",
                pullRequestOpen:
                    "A PR está aberta e espera os checks e o merge. O card vai para Concluído depois do merge.",
                pullRequestOpenDiscard:
                    "A PR registra o descarte e espera os checks e o merge. O card vai para Descartados depois do merge.",
                none: "Nada pendente agora.",
                unknownStage: "a etapa",
            },
            doneBySync:
                "A tarefa já estava entregue no repositório quando o backlog foi sincronizado. Nenhuma etapa rodou no board.",
            changes: {
                title: "Mudanças",
                summary: "{files} arquivos · em {sha}",
                summaryOne: "1 arquivo · em {sha}",
                linesLabel:
                    "{additions} linhas adicionadas, {deletions} removidas",
                openOnGithub: "Ver no GitHub",
                empty: "Nenhuma mudança em relação a {base}.",
                missing:
                    "A branch ainda não está no GitHub. Ela aparece aqui depois do primeiro push.",
                truncatedExact:
                    "Mostrando {shown} de {total} arquivos. Veja a lista completa no GitHub.",
                truncatedPartial:
                    "A branch mudou mais de {shown} arquivos. A lista e os totais contam só os {shown} primeiros; veja tudo no GitHub.",
                retry: "Tentar de novo",
                renamedFrom: "{from} → {to}",
                statuses: {
                    added: "Novo",
                    modified: "Alterado",
                    removed: "Removido",
                    renamed: "Renomeado",
                },
            },
            sensitiveChanges: {
                label: "Aviso de mudança na configuração do agente ou do CI",
                title: "Esta branch muda o que governa o agente ou o CI",
                note: "No runner local, as etapas deste card usam a configuração do agente que está em {base}; a versão da branch só vale depois do merge.",
                incompleteTitle:
                    "Não deu para conferir todos os arquivos da branch",
                incomplete:
                    "A branch mudou mais arquivos do que o board lê. Pode haver outros arquivos desse tipo: confira no GitHub.",
                mergeNote:
                    "O merge segue liberado. Confira estes arquivos antes de confirmar.",
                mergeLoading: "Conferindo as mudanças da branch…",
                mergeError:
                    "Não deu para conferir se a branch muda a configuração do agente ou do CI. Veja os arquivos no GitHub antes de confirmar.",
            },
            pullRequest: {
                title: "Pull request",
                openOnGithub: "Abrir PR no GitHub",
                draft: "Rascunho",
                states: {
                    open: "Aberta",
                    merged: "Mergeada",
                    closed: "Fechada sem merge",
                },
                branches: "{head} → {base}",
                commitsOne: "1 commit",
                commitsOther: "{count} commits",
                openedByBoard: "aberta pelo board em {when}",
                adoptedByBoard: "adotada pelo board em {when}",
                closedBy: "Fechada sem merge por @{login}",
                mergedBy: "Mergeada por @{login}",
                baseChecks: {
                    title: "CI da base",
                    failed: "O CI de {base} falhou depois do merge.",
                    checkLink: "Ver {name} no GitHub",
                    openFix: "Abrir card de correção",
                    fixDraftText:
                        "Corrigir o CI de {base} que quebrou depois do merge de {cardTitle} ({cardSlug}, PR #{prNumber}).\n\nCheck que falhou: {checkName}\n{checkUrl}",
                },
                checks: {
                    title: "Checks",
                    empty: "Nenhum check concluído ainda",
                    none: "Sem checks",
                    open: "Abrir o check {name} em {host}",
                    summary: {
                        pending: "Checks pendentes",
                        success: "Checks passando",
                        failure: "Checks falhando",
                    },
                    conclusion: {
                        success: "Passou",
                        failure: "Falhou",
                        neutral: "Neutro",
                        cancelled: "Cancelado",
                        skipped: "Pulado",
                        timed_out: "Tempo esgotado",
                        action_required: "Ação necessária",
                        stale: "Desatualizado",
                        startup_failure: "Falhou ao iniciar",
                        in_progress: "Em andamento",
                        other: "{conclusion}",
                    },
                },
                previews: {
                    title: "Preview",
                    open: "Abrir {environment} em nova aba",
                    state: {
                        pending: "Em andamento",
                        success: "Pronto",
                        failure: "Falhou",
                    },
                },
                reviews: {
                    title: "Reviews",
                    empty: "Nenhuma review ainda",
                    state: {
                        approved: "Aprovou",
                        changes_requested: "Pediu mudanças",
                        commented: "Comentou",
                    },
                },
                pendingComment: "Comentário novo esperando o {command}",
                revert: {
                    action: "Reverter entrega",
                    title: "PR de revert",
                    requested: "Pedido por @{login} em {when}",
                    reason: "Motivo: {reason}",
                    requesting: "Abrindo a PR de revert…",
                    stalled:
                        "A abertura da PR de revert não terminou. Tente de novo.",
                    errorTitle: "Não foi possível abrir a PR de revert",
                    originalLink: "Abrir a PR #{number} no GitHub",
                    reverted: "A entrega da PR #{number} foi revertida.",
                    closed: "A PR de revert foi fechada sem merge. A entrega continua valendo.",
                    mergeNote:
                        "O board nunca mergeia sozinho. Depois do merge do revert, o card continua em Concluído, marcado como Revertida.",
                    mergeDescription:
                        "O GitHub faz o {method} de {head} em {base} e desfaz a entrega da PR #{number}. O card continua em Concluído.",
                    dialog: {
                        title: "Reverter a PR #{number}?",
                        description:
                            "O board abre no GitHub uma PR que desfaz a PR #{number} em {base}. O merge dela continua manual.",
                        dependentsTitle:
                            "Cards que declaram depender deste ({count})",
                        dependentsNote:
                            "Eles podem quebrar depois do merge do revert.",
                        dependentsEmpty: "Nenhum card declara depender deste.",
                        dependentsLoading:
                            "Procurando cards que dependem deste…",
                        dependentsError:
                            "Não foi possível conferir quais cards dependem deste.",
                        reasonLabel: "Motivo (opcional)",
                        reasonPlaceholder:
                            "Ex.: o login parou de funcionar em produção.",
                        reasonTooLong: "O motivo passa de {max} caracteres.",
                        confirm: "Abrir PR de revert",
                        cancel: "Cancelar",
                    },
                },
                errorTitle: "Não foi possível abrir a PR",
                retry: "Tentar de novo",
                retrying: "Abrindo…",
                mergeNote:
                    "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Concluído.",
                mergeNoteDiscard:
                    "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Descartados.",
                mergeability: {
                    clean: "Em dia com {base}",
                    behindOne: "Atrás de {base} por 1 commit",
                    behindOther: "Atrás de {base} por {count} commits",
                    conflict: "Em conflito com {base}",
                    unknown: "Calculando se dá para mergear…",
                    blocked: "Bloqueada pelas regras do repositório",
                },
                syncedAt: "Conferido às {when}",
                neverSynced: "Ainda não conferido no GitHub",
                syncNow: "Sincronizar agora",
                syncing: "Sincronizando…",
                actions: {
                    ready: "Marcar como pronta para review",
                    readyPending: "Marcando…",
                    updateBranch: "Atualizar com {base}",
                    updateBranchPending: "Atualizando…",
                    resolveConflicts: "Resolver conflitos",
                    resolveConflictsPending: "Disparando…",
                    merge: "Fazer merge",
                    mergePending: "Fazendo merge…",
                },
                mergeConfirm: {
                    title: "Fazer merge da PR #{number}?",
                    description:
                        "O GitHub faz o {method} de {head} em {base}. O card vai para Concluído.",
                    descriptionDiscard:
                        "O GitHub faz o {method} de {head} em {base}. O card vai para Descartados.",
                    openInfraPending: "Pendências abertas ({count})",
                    openInfraPendingNote:
                        "O merge segue liberado. Confira se cada uma já foi feita no ambiente de destino.",
                    changesRequestedOne: "{logins} pediu mudanças nesta PR.",
                    changesRequestedOther:
                        "{logins} pediram mudanças nesta PR.",
                    changesRequestedNote:
                        "O merge segue liberado, a menos que o GitHub recuse.",
                    confirm: "Fazer merge",
                    cancel: "Cancelar",
                    method: {
                        merge: "merge",
                        squash: "squash",
                        rebase: "rebase",
                    },
                },
            },
            blockers: "Bloqueio",
            approval: "Aprovação",
            loadError: "Não foi possível carregar o card.",
            specLoadError: "Não foi possível ler a tarefa no GitHub.",
            details: "Detalhes",
            discard: {
                title: "Descartado",
                pendingTitle: "Descartando",
                pending: "O board está registrando o descarte em {stage}.",
                byPerson: "Descartado por @{login} em {date}.",
                byAgent: "Descartado pelo agente de {stage} em {date}.",
                notRecorded:
                    "A PR de registro fechou sem merge; o descarte não entrou na base.",
                reason: "Motivo: {reason}",
                reopen: "Reabrir",
            },
            inColumnLabel: "em",
            column: "Coluna",
            state: "Estado",
            branch: "Branch",
            spec: "Tarefa",
            specAt: "em {ref} · {sha}",
            openOnGithub: "Abrir no GitHub",
            specMissing: "A tarefa não está mais no repositório.",
            specMissingHint:
                "O arquivo {path} não existe mais em {ref}. O card continua no board.",
            imageLink: "Imagem: {alt}",
            imageLinkNoAlt: "Imagem",
            taskDone: "Concluído",
            taskOpen: "Pendente",
            tabs: {
                label: "Seções do card",
                spec: "Tarefa",
                request: "Pedido",
                artifacts: "Artefatos",
                runs: "Execuções",
            },
            runs: {
                resume: {
                    continued: "Continuou a sessão anterior",
                    worktree_gone:
                        "Recomeçou do zero: a pasta não existia mais",
                    session_unavailable:
                        "Recomeçou do zero: a sessão não abriu",
                    runner_unavailable:
                        "Recomeçou do zero: o runner original não estava disponível",
                },
                modelOverride:
                    "{model} · esforço {effort} (trocado no disparo)",
                empty: "Nenhuma execução neste card ainda.",
                attempt: "Tentativa {n}",
                cloud: "Nuvem",
                fake: "Executor de teste",
                runner: "Runner {name}",
                runnerUnknown: "Runner {id}",
                noRunner: "Sem runner",
                startedAt: "Início {date}",
                notStarted: "Não começou",
                turns: "{count} turnos",
                turnsOne: "1 turno",
                permissionDenials: "{count} permissões negadas",
                permissionDenialsOne: "1 permissão negada",
                durationUnits: {
                    seconds: "{s} s",
                    minutes: "{m} min {s} s",
                    hours: "{h} h {m} min",
                },
                status: {
                    queued: "Na fila",
                    running: "Rodando",
                },
                outcome: {
                    success: "Concluída",
                    failed: "Falhou",
                    needs_input: "Parou com perguntas",
                    needs_rework: "Pediu retrabalho",
                    discarded: "Descartou o card",
                },
                endReason: {
                    agent: "Fechada pelo agente",
                    timeout: "Passou do prazo",
                    dispatch_failed: "Não deu para disparar",
                    stopped: "Parada no board",
                    no_runner: "Nenhum runner pegou",
                    no_credential: "Sem credencial",
                    turn_limit: "Limite de turnos",
                    runner_outdated: "Runner desatualizado",
                    cloud_unauthorized: "Nuvem sem autorização",
                    cloud_rate_limited: "Limite da nuvem",
                    runner_lost: "Runner parou de responder",
                    usage_limited: "Limite de uso do Claude",
                    sandbox_unavailable: "Sandbox indisponível",
                    stage_failed: "Etapa terminou em falha",
                    claude_unavailable: "Serviço do Claude indisponível",
                    output_limit: "Resposta passou do limite",
                    claude_login: "Login do Claude recusado",
                    claude_error: "Erro do Claude Code",
                    unknown: "Motivo não registrado",
                },
                session: {
                    title: "Registro da sessão",
                    subagent: "subagente",
                    deniedEvent: "Permissão negada",
                    message: "Mensagem de {login}",
                    denials: {
                        title: "Permissões negadas",
                        intro: "Chamadas que a política de permissões recusou nesta execução. Para liberar uma delas, copie a regra para permissions.allow no .claude/settings.json do repositório. A regra vale quando estiver na branch base.",
                        blockedBy: {
                            runner: "Bloqueio do runner.",
                            repository: "Bloqueio do repositório.",
                        },
                        blockedByHint: {
                            runner: "O runner nunca libera este acesso: credenciais, chaves SSH e os tokens das execuções ficam fora do alcance da sessão.",
                            repository:
                                "O permissions.deny do repositório recusa esta chamada, e uma regra de allow não passa por cima dele.",
                        },
                        noRule: "Sem regra sugerida: o comando é complexo demais para uma regra exata ou continha um segredo.",
                        copy: "Copiar regra",
                        copied: "Copiada",
                        copyFailed:
                            "Não foi possível copiar. Selecione a regra e copie à mão.",
                        copyAria: "Copiar a regra {rule}",
                        missing:
                            "{count} negações mais antigas saíram do registro para caber no limite.",
                    },
                    truncated:
                        "Os {count} eventos mais antigos saíram do registro para caber no limite.",
                    live: "Atualiza a cada 15 s enquanto a etapa roda.",
                    empty: {
                        cloud: "Execuções na nuvem não enviam registro da sessão.",
                        notSent: "Esta execução não enviou registro da sessão.",
                        waiting:
                            "Aguardando o primeiro lote do runner, enviado a cada 30 s.",
                        expired:
                            "O registro desta execução expirou: ele fica guardado por 30 dias.",
                        none: "Nenhum registro para esta execução.",
                    },
                },
            },
            questions: {
                titleOne: "A etapa {stage} parou com 1 pergunta",
                titleOther: "A etapa {stage} parou com {count} perguntas",
                subtitle:
                    "O agente recebe as suas respostas na próxima execução desta etapa. A opção recomendada já vem marcada.",
                recommended: "Recomendado",
                other: "Escrever outra resposta",
                otherHint:
                    "O texto vai para o agente como resposta a esta pergunta.",
                otherLabel: "Sua resposta para a pergunta {number}",
                required: "Escolha uma opção ou escreva uma resposta.",
                textRequired: "Escreva a resposta ou escolha uma opção.",
                textTooLong: "A resposta passa de {max} caracteres.",
                submit: "Enviar respostas",
                submitAndResume: "Responder e retomar a etapa {column}",
                resumed: "Resposta enviada. {column} roda de novo com ela.",
                sent: "Respostas enviadas.",
                readOnly: "Só quem pode disparar etapas responde às perguntas.",
            },
            timeline: {
                title: "Atividade",
                modelOverride:
                    "{model} · esforço {effort}, fora do padrão da etapa",
                commentLabel: "Comentar no card",
                commentPlaceholder:
                    "Visível para todos os membros. Agentes leem como contexto, não como instrução.",
                commentOrImageRequired:
                    "Escreva o comentário ou anexe uma imagem.",
                deleteBodyWithImages:
                    "O comentário e as imagens dele somem da linha do tempo para todos.",
                commentRequired: "Escreva o comentário.",
                commentTooLong: "O comentário passa de {max} caracteres.",
                commentSubmit: "Publicar comentário",
                commentSent: "Comentário publicado.",
                commentEdited: "Comentário atualizado.",
                commentDeleted: "Comentário apagado.",
                liveComment: {
                    submit: "Enviar ao agente agora",
                    hint: "O agente recebe quando terminar a ferramenta em curso.",
                    runnerOutdated:
                        "Atualize o runner para enviar mensagens à sessão.",
                    sent: "Mensagem enviada. Ela entra na sessão em instantes.",
                    sentUndelivered:
                        "A sessão já terminou. O agente recebe na próxima execução.",
                    status: {
                        pending: "Aguardando o agente",
                        delivered: "Entregue ao agente às {time}",
                        undelivered: "Não entregue: vai na próxima execução",
                    },
                },
                commented: "{login} comentou",
                requested: "{login} pediu nesta execução",
                answered: "{login} respondeu",
                edited: "(editado)",
                commentActions: "Ações do comentário",
                editLabel: "Editar comentário",
                save: "Salvar",
                cancel: "Cancelar",
                delete: "Apagar",
                deleteTitle: "Apagar comentário?",
                deleteBody: "O comentário some da linha do tempo para todos.",
                questionAnswered: "Respondida",
                questionPending: "Aguardando resposta",
                questionUnanswered: "Sem resposta",
                artifactAttached: "Artefato anexado",
                answerText: "Resposta escrita",
                discarded: "{login} descartou o card",
                discardedVia:
                    "{login} descartou o card; o registro roda em {stage}",
                reopenedStage: "{login} reabriu o card em {stage}",
                reopenedTasks: "{login} reabriu o card em Tarefas",
                groups: {
                    tasks: "Tarefas",
                    done: "Concluído",
                    discarded: "Descartados",
                    removedStage: "Etapa removida ({key})",
                    rework: "{column} · volta {count}",
                },
                types: {
                    update: "Atualização",
                    question: "Perguntas",
                    answer: "Respostas",
                    artifact: "Artefato",
                    report: "Relatório da etapa",
                    comment: "Comentário",
                    action: "Ação",
                    discarded: "Descarte",
                    reopened: "Reabertura",
                },
                actionsOn: {
                    trigger: {
                        local: "{login} disparou a etapa no runner local",
                        cloud: "{login} disparou a etapa na nuvem",
                    },
                    rerun: {
                        local: "{login} rodou a etapa de novo no runner local",
                        cloud: "{login} rodou a etapa de novo na nuvem",
                    },
                    approve_stage: {
                        local: "{login} aprovou a etapa para rodar no runner local",
                        cloud: "{login} aprovou a etapa para rodar na nuvem",
                    },
                },
                actions: {
                    move: "{login} moveu para {lane}",
                    trigger: "{login} disparou a etapa",
                    rerun: "{login} rodou a etapa de novo",
                    continue_stage: "{login} continuou a etapa",
                    approve_stage: "{login} aprovou a etapa",
                    stop: "{login} parou a etapa",
                    approve_spec: "{login} aprovou a tarefa",
                    discard_spec: "{login} descartou a tarefa",
                    spec_split: "{login} dividiu o pedido em tarefas",
                    infra_pending_done:
                        "{login} marcou uma pendência de infraestrutura como feita",
                    infra_pending_reopened:
                        "{login} reabriu uma pendência de infraestrutura",
                    suggestion_drafted:
                        "{login} criou um rascunho a partir de uma sugestão",
                    suggestion_dismissed: "{login} dispensou uma sugestão",
                },
                outcomes: {
                    success: "Concluída",
                    needs_input: "Precisa de resposta",
                    needs_rework: "Pediu retrabalho",
                    failed: "Falhou",
                    discarded: "Descartou",
                },
                empty: {
                    title: "Nada aconteceu neste card ainda",
                    body: "Quando uma etapa rodar, o que o agente fizer aparece aqui.",
                },
                loadError: "Não foi possível carregar a linha do tempo.",
            },
            artifacts: {
                title: "Artefatos",
                empty: {
                    title: "Nenhum artefato ainda",
                    body: "O plano aparece aqui, ligado ao commit, quando a Análise terminar.",
                },
                openOnGithub: "Abrir {path} no GitHub",
                openPreview: "Ler {path} no board",
                stage: "Etapa: {stage}",
                noSummary: "Sem resumo",
                groups: {
                    noStage: "Sem etapa",
                    beforeReopen: "Antes da reabertura de {date}",
                },
                preview: {
                    htmlFrame: "Prévia de {path}",
                    back: "Voltar",
                    copyLink: "Copiar link",
                    copied: "Copiado",
                    copyFailed: "Não foi possível copiar",
                    openOnGithub: "Abrir no GitHub",
                    meta: "Commit {sha} · {date}",
                    loading: "Carregando o arquivo",
                    empty: "Arquivo vazio",
                    csvTruncated: "Mostrando {shown} de {total} linhas.",
                    newer: {
                        title: "Há uma versão mais nova deste arquivo",
                        body: "A etapa {stage} anexou o commit {sha} em {date}.",
                        action: "Ver a mais nova",
                    },
                },
                images: {
                    open: "Ampliar {label}",
                    untitled: "Print da etapa {stage}",
                    unavailable:
                        "O link do print expirou. Recarregue a página.",
                    expired: "Print expirado",
                },
            },
        },
        activity: {
            title: "Atividade",
            subtitle:
                "Mudanças de configuração, membros, credenciais e recargas do board.yml. Cada registro fica guardado por {days} dias.",
            loadError: "Não foi possível carregar a atividade.",
            loadMore: "Carregar mais",
            listLabel: "Registros de atividade",
            empty: {
                title: "Nenhuma mudança registrada",
                body: "Quando alguém mudar a configuração, os membros ou as credenciais deste board, aparece aqui.",
            },
            kinds: {
                stage_settings: "{login} mudou a configuração das etapas",
                flow_settings: "{login} mudou o fluxo do board",
                discovery_settings_on:
                    "{login} ligou a busca na web das descobertas",
                discovery_settings_off:
                    "{login} desligou a busca na web das descobertas",
                config_reload: "{login} recarregou o board.yml ({sha})",
                member_invite: "{login} convidou {member} como {role}",
                member_role:
                    "{login} mudou o papel de {member}: {before} → {after}",
                member_remove: "{login} removeu {member} ({role})",
                member_cancel_invite: "{login} cancelou o convite de {member}",
                credential_save: "{login} salvou a tarefa agendada de {column}",
                credential_remove:
                    "{login} removeu a tarefa agendada de {column}",
                spec_discard: '{login} descartou a tarefa "{title}"',
                dispatch_pause: "{login} pausou os disparos do board",
                dispatch_pause_stopped_one:
                    "{login} pausou os disparos e parou 1 execução",
                dispatch_pause_stopped:
                    "{login} pausou os disparos e parou {count} execuções",
                dispatch_resume: "{login} retomou os disparos do board",
                cycle_schedule_on: "{login} ligou a agenda de ciclos",
                cycle_schedule_off: "{login} desligou a agenda de ciclos",
                chat_webhook_created: "{login} configurou o webhook do Discord",
                chat_webhook_replaced: "{login} trocou o webhook do Discord",
                chat_webhook_events:
                    "{login} mudou os avisos do webhook do Discord",
                chat_webhook_remove: "{login} removeu o webhook do Discord",
                unknown:
                    "{login} fez uma mudança que esta versão não sabe mostrar",
            },
            fields: {
                wipLimit: "Limite de WIP de {column}",
                approvalGate: "Aprovação antes de {column}",
                color: "Cor de {column}",
                maxStageRetries: "Novas tentativas por etapa",
                autoResolveConflicts: "Resolver conflitos sozinho",
                change: "{field}: {before} → {after}",
            },
            values: {
                noLimit: "sem limite",
                fromYml: "o valor do board.yml",
                on: "ligado",
                off: "desligado",
                automatic: "automática",
            },
            reload: {
                added: "Etapas adicionadas: {stages}",
                removed: "Etapas removidas: {stages}",
                changed: "Etapas alteradas: {stages}",
                moved: "A ordem das colunas mudou",
            },
        },
        members: {
            title: "Membros",
            subtitle:
                "O papel que vale é o menor entre o papel no board e a permissão da pessoa no repositório. O board confere no GitHub ao abrir o board e antes de cada disparo.",
            loadError: "Não foi possível carregar os membros.",
            invite: {
                title: "Convidar pelo login do GitHub",
                login: "Login",
                loginPlaceholder: "por exemplo, joao-pm",
                loginInvalid:
                    "Use o login do GitHub: letras, números e hífen, até 39 caracteres.",
                role: "Papel no board",
                submit: "Convidar",
                hint: "O convite fica pendente até a pessoa entrar no agent-board pela primeira vez. Ninguém convida para um papel acima do próprio.",
                success: "Convite criado para {login}.",
            },
            table: {
                member: "Membro",
                boardRole: "Papel no board",
                githubRole: "Permissão no GitHub",
                effectiveRole: "Papel que vale",
                checkedAt: "Conferido",
                actions: "Ações",
                you: "você",
                checksOnJoin: "confere ao entrar",
                pending: "Convite pendente",
                invitedAt: "convidado em {date}",
                limitedByGithub: "limitado pelo GitHub",
                noAccess: "Sem acesso",
                leftRepository: "saiu do repositório",
                noActions: "—",
                actionsAria: "Ações de {login}",
                avatarAria: "Avatar de {login}",
            },
            actions: {
                changeRole: "Mudar papel",
                remove: "Remover",
                removeConfirmTitle: "Remover {login} do board?",
                removeConfirmDescription:
                    "A pessoa deixa de ver o board. O que ela fez continua no histórico.",
                cancelInvite: "Cancelar convite",
                keepInvite: "Manter convite",
                cancelInviteConfirmTitle: "Cancelar o convite de {login}?",
                removed: "{login} saiu do board.",
                inviteCanceled: "Convite de {login} cancelado.",
            },
            changeRole: {
                title: "Mudar o papel de {login}",
                role: "Papel no board",
                save: "Salvar",
                cancel: "Cancelar",
                success: "Papel de {login} atualizado.",
            },
            guide: {
                title: "O que cada papel pode fazer",
                requires: "Exige {role} no GitHub",
                viewer: "Vê o board, os cards, os ciclos e os relatórios. Comenta.",
                operator:
                    "Escreve, descobre e aprova tarefas, arrasta cards e roda ciclos com a própria credencial.",
                maintainer:
                    "Convida e remove membros, edita o ciclo agendado e os limites das colunas.",
                owner: "Tudo, mais a API key do board, a aprovação de planos e excluir o board.",
            },
        },
        effort: {
            low: "baixo",
            medium: "médio",
            high: "alto",
            xhigh: "muito alto",
            max: "máximo",
        },
        runners: {
            local: "local",
            cloud: "nuvem",
            githubActions: "GitHub Actions",
            onlyLocal: "só local",
        },
        approval: {
            none: "Não exige",
            optional: "Opcional",
            required: "Sempre",
        },
        issues: {
            alertAria: "Erro no board.yml",
            required: "O campo é obrigatório.",
            wrongType: "O valor tem o tipo errado.",
            tooSmall: "O valor é menor que o mínimo ({minimum}).",
            tooBig: "O valor é maior que o máximo ({maximum}).",
            badFormat: "O valor não está no formato esperado.",
            notAllowed: "Valor não permitido. Use um destes: {allowed}.",
            stageKeyDuplicated: "A chave {key} aparece em mais de uma etapa.",
            stageKeyReserved:
                "A chave {key} é reservada para a escrita de tarefas. Use outra chave nesta etapa.",
            reworkTargetInvalid:
                "A etapa {stageColumn} devolve o card para {target}, que não existe antes dela. Aponte para uma etapa anterior, como {suggestion}.",
            reworkTargetInvalidNoSuggestion:
                "A etapa {stageColumn} devolve o card para {target}, que não existe antes dela.",
            baseBranchUnprotected:
                "A branch base {baseBranch} precisa estar em protectedBranches.",
            pullRequestStageDuplicated:
                "Só uma etapa pode abrir a PR. Tire pullRequest da etapa {stageColumn}.",
            discardViaInvalid:
                "discard.via aponta para {target}, que não é uma etapa do board.",
            pullRequestStageNotLast:
                "A etapa {stageColumn} abre a PR e precisa ser a última do board: o merge leva o card direto para Concluído.",
            yamlSyntax:
                "O arquivo não é um YAML válido (linha {line}, coluna {column}).",
            yamlSyntaxNoPosition:
                "O arquivo não é um YAML válido ou usa referências demais.",
            rootNotMapping:
                "O arquivo precisa começar com as chaves do board (version, name, stages).",
            other: "O valor deste campo é inválido.",
            wholeFile: "arquivo inteiro",
        },
        settings: {
            title: "Configuração",
            subtitle:
                "Colunas, comandos e modelos vêm do board.yml do repositório.",
            readAt: "Lido de {ref} em {sha}, {date}.",
            reload: "Recarregar configuração",
            sourceTitle: "Arquivo do board",
            kit: {
                title: "Kit do repositório desatualizado",
                missing:
                    "Não achamos .kanban/kit-version na branch {ref}. O kit foi instalado antes de ter versão; a atual é a {current}. Os comandos podem estar seguindo uma regra do modo board que não bate mais com o board.",
                outdated:
                    "O repositório está com o kit na versão {found}; a atual é a {current}. Os comandos podem estar seguindo uma regra do modo board que não bate mais com o board.",
                command: "node kit/apply.mjs <pasta do {name}> --update",
                next: "Rode o comando no checkout do agent-board, revise o diff, faça o commit na {ref} e clique em Recarregar configuração.",
            },
            stagesTitle: "Etapas",
            sandbox: {
                title: "Sandbox das sessões",
                status: "Situação",
                on: "Ligado",
                off: "Desligado",
                domains: "Domínios liberados além dos padrões",
            },
            loadError: "Não foi possível carregar o board.",
            table: {
                column: "Coluna",
                commandAndAgent: "Comando e agente",
                model: "Modelo",
                runners: "Onde roda",
                reworkTo: "Retrabalho volta para",
                approval: "Aprovação",
                empty: "Nenhuma etapa no board.yml.",
                verify: "Verificação: {command} (até {minutes} min)",
            },
            stageSettings: {
                title: "Limites, aprovação e cores",
                description:
                    "Quantos cards cada etapa roda ao mesmo tempo, onde o board pede aprovação antes de seguir e a cor de cada coluna.",
                colors: {
                    title: "Cor das colunas",
                    description:
                        "A cor marca o título da coluna no quadro e o nome do status na lista, no detalhe e na busca.",
                },
                stage: "Etapa",
                wipLimit: "Limite de cards",
                wipLimitLabel: "Limite de cards em {column}",
                wipLimitHint: "Sem limite",
                approvalGate: "Pedir aprovação antes da próxima etapa",
                approvalGateLabel:
                    "Pedir aprovação antes da etapa seguinte a {column}",
                approval: "Aprovação",
                approvalAlways: "Sempre",
                approvalNever: "Não exige",
                save: "Salvar alterações",
                saved: "Alterações salvas.",
                wipLimitInvalid: "Use um número inteiro de 1 a 20.",
                readOnly: "Só o dono do board muda limites, aprovação e cores.",
            },
            specs: {
                title: "Tarefas",
                path: "A tarefa é escrita em {path} na branch do card. Ela vai para a mesma PR do código.",
                webSearch: "Descobertas podem pesquisar na web",
                webSearchHint:
                    "Cada proposta traz as fontes que usou. Desligado, a descoberta olha só o código e o backlog.",
                save: "Salvar",
                saved: "Configuração das descobertas salva.",
                readOnly: "Só o dono do board muda esta opção.",
            },
            menu: {
                label: "Categoria",
                source: "Arquivo do board",
                stages: "Etapas",
                flow: "Fluxo",
                cycle: "Ciclo e agenda",
                discovery: "Descoberta",
                members: "Membros",
                runners: "Runners",
                scheduled: "Tarefas agendadas",
                chat: "Discord",
                activity: "Atividade",
            },
            chatWebhook: {
                title: "Avisos no Discord",
                configured: "Há um webhook configurado neste board.",
                notConfigured: "Nenhum webhook configurado.",
                disabled:
                    "O webhook do Discord está desligado neste ambiente: falta a chave que cifra a URL.",
                url: "URL do webhook",
                urlPlaceholder: "https://discord.com/api/webhooks/…",
                urlKeepHint: "Deixe em branco para manter a URL atual.",
                urlRequired: "Cole a URL do webhook.",
                urlInvalid:
                    "Use a URL de um webhook do Discord, sem nada depois do token.",
                events: "Avisos que vão ao canal",
                eventsRequired: "Marque ao menos um aviso.",
                privacy:
                    "O nome do board e o título dos cards vão para o canal. Quem lê o canal lê os dois.",
                save: "Salvar",
                saved: "Webhook do Discord salvo.",
                test: "Enviar teste",
                testHint: "O teste usa o webhook salvo.",
                testAccepted: "O Discord aceitou a mensagem de teste.",
                testRefused:
                    "A mensagem de teste não chegou. Veja o erro nesta seção.",
                remove: "Remover webhook",
                removed: "Webhook do Discord removido.",
                removeDialog: {
                    title: "Remover o webhook do Discord?",
                    description:
                        "O canal para de receber os avisos deste board. Para voltar, cole a URL de novo.",
                    cancel: "Cancelar",
                    confirm: "Remover",
                    removing: "Removendo…",
                },
                lastError: {
                    title: "O último envio falhou",
                    http: "O Discord respondeu HTTP {status} em {date}.",
                    timeout:
                        "O Discord não respondeu em 5 segundos, em {date}.",
                    network:
                        "A API não conseguiu falar com o Discord em {date}.",
                    secret_unreadable:
                        "A URL salva não abre mais com a chave deste ambiente ({date}). Cole a URL de novo.",
                },
            },
            help: {
                more: "Mais sobre esta seção",
                chatWebhook: {
                    short: "O canal recebe uma mensagem por aviso marcado.",
                    full: "Crie um webhook nas configurações do canal do Discord, copie a URL e cole aqui. O board manda uma mensagem por aviso, sem mencionar ninguém. A URL fica cifrada e não aparece de novo nesta tela.",
                },
                source: {
                    short: "A configuração vem do .kanban/board.yml.",
                    full: "O board lê colunas, comandos, modelos e limites do .kanban/board.yml na branch base. Depois de fazer o commit de uma mudança no arquivo, clique em Recarregar configuração para aplicar.",
                },
                stages: {
                    short: "Cada coluna é uma etapa do board.yml.",
                    full: "Cada coluna é uma etapa do board.yml: o comando, o agente, o modelo e para onde o card volta no retrabalho. Para mudar, edite o arquivo e recarregue.",
                },
                sandbox: {
                    short: "O sandbox limita o que os comandos do agente acessam.",
                    full: "Ligado, os comandos do agente só escrevem no worktree e só acessam GitHub, o registro do npm, o board e os domínios do board.yml. Desligado, só as ferramentas de leitura do agente ficam proibidas de abrir a pasta de credenciais do runner e ~/.ssh; ligado, o sistema bloqueia qualquer leitura delas. Para mudar, edite o bloco sandbox do board.yml e recarregue.",
                },
                stageSettings: {
                    short: "Estes valores ficam salvos no board.",
                    full: "Estes valores ficam salvos no board, não no board.yml, e continuam valendo quando a configuração é recarregada.",
                },
                specs: {
                    short: "O caminho da tarefa vem do board.yml.",
                    full: "O caminho da tarefa vem do board.yml. A pesquisa na web é escolha do board e fica salva aqui.",
                },
                flow: {
                    short: "O board tenta de novo sozinho quando uma etapa falha.",
                    full: "Quando uma etapa falha por erro do agente, por tempo esgotado ou porque nenhum runner a pegou, o board tenta de novo sozinho, esperando 30 s, 2 min e 5 min entre as tentativas. O que você muda aqui vale só para este board e passa por cima do board.yml.",
                },
                cycle: {
                    short: "O ciclo agendado roda com a credencial de quem salvou a agenda.",
                    full: "No horário marcado, o board cria um ciclo com as primeiras specs de Tarefas e roda no seu runner ou na sua tarefa agendada, como se você tivesse clicado em Novo ciclo. Quem salva a agenda ligada vira o dono dela. Se o dono perder o papel no board, a agenda desliga sozinha.",
                },
            },
            flow: {
                title: "Fluxo",
                description:
                    "Novas tentativas automáticas e conflitos da PR com a branch base.",
                maxStageRetries: "Novas tentativas por etapa",
                maxStageRetriesHint:
                    "De 0 a {max}. Com 0, a etapa que falhar espera você rodar de novo.",
                maxStageRetriesInvalid: "Use um número inteiro de 0 a {max}.",
                autoResolveConflicts: "Resolver conflitos com a base sozinho",
                autoResolveConflictsHint:
                    "Quando a PR do card entra em conflito com a base e nenhuma etapa está rodando, o board dispara a resolução de conflitos, uma vez por commit.",
                sourceYml: "Valor do board.yml",
                sourceBoard: "Definido neste board · no board.yml: {value}",
                useYml: "Usar o do board.yml",
                useYmlAria: "Voltar {setting} ao valor do board.yml",
                on: "ligado",
                off: "desligado",
                save: "Salvar fluxo",
                saved: "Fluxo salvo.",
                readOnly: "Só o dono do board muda o fluxo.",
                limitsTitle: "Outros limites do board.yml",
                limitsHint:
                    "Só leitura. Para mudar, edite o board.yml e recarregue a configuração.",
                limits: {
                    maxReworkLoops: "Voltas de retrabalho",
                    maxReworkLoopsValue:
                        "até {count}; depois o card para e pergunta",
                    maxTurnsPerStage: "Turnos por etapa",
                    maxTurnsPerStageValue:
                        "até {count} turnos do agente em cada sessão",
                    stageTimeoutMinutes: "Tempo por etapa",
                    stageTimeoutMinutesValue:
                        "{count} min sem resposta do agente encerram a etapa",
                    maxPrCommentRunsPerHour: "Respostas a comentários de PR",
                    maxPrCommentRunsPerHourValue: "até {count} por hora",
                },
            },
            cycle: {
                title: "Rodar um ciclo sozinho",
                description:
                    "No horário, o board cria um ciclo com as primeiras specs de Tarefas.",
                readOnly: "Só maintainer ou owner muda a agenda.",
                enabled: "Rodar um ciclo sozinho",
                time: "Horário",
                timeZone: "Horário de {timeZone}.",
                specCount: "Specs por ciclo",
                specCountHint: "De 1 a {max}.",
                days: {
                    label: "Dias",
                    "1": "Seg",
                    "2": "Ter",
                    "3": "Qua",
                    "4": "Qui",
                    "5": "Sex",
                    "6": "Sáb",
                    "7": "Dom",
                },
                daysAria: {
                    "1": "Segunda-feira",
                    "2": "Terça-feira",
                    "3": "Quarta-feira",
                    "4": "Quinta-feira",
                    "5": "Sexta-feira",
                    "6": "Sábado",
                    "7": "Domingo",
                },
                picks: "Pega as primeiras specs de Tarefas, na ordem do board. Se já houver um ciclo rodando, espera ele terminar.",
                late: "Pode começar até 3 horas depois do horário.",
                optionsTitle: "Como o ciclo agendado roda",
                owner: "Roda com a credencial de @{login}.",
                ownerChange:
                    "Ao salvar, o ciclo agendado passa a rodar com a sua credencial.",
                noExecutor:
                    "Você não tem runner online nem tarefa agendada para a primeira etapa agora. Sem isso, o ciclo agendado não começa.",
                next: "Próximo ciclo: {date}.",
                ownerLost:
                    "Desligada porque @{login} perdeu o papel no board. Ligue de novo para rodar com a sua credencial.",
                last: {
                    pending: "Último horário ({date}): começando.",
                    started: "Último horário ({date}): ciclo iniciado.",
                    queued: "Último horário ({date}): ciclo na fila, atrás do que estava rodando.",
                    no_specs:
                        "Último horário ({date}): nenhuma spec pronta em Tarefas.",
                    previous_active:
                        "Último horário ({date}): o ciclo agendado anterior ainda não tinha terminado.",
                    refused: "Último horário ({date}): não começou. {reason}",
                    refusedUnknown:
                        "Último horário ({date}): não começou. Veja o motivo na notificação.",
                    owner_lost:
                        "Último horário ({date}): o dono da agenda perdeu o papel no board.",
                    missed: "Último horário ({date}): perdido, ninguém abriu o board nem acionou o relógio a tempo.",
                },
                viewCycle: "Ver ciclo",
                validation: {
                    time: "Use um horário de 00:00 a 23:59.",
                    days: "Marque ao menos um dia.",
                    specCount: "Use um número inteiro de 1 a {max}.",
                },
                save: "Salvar agenda",
                saved: "Agenda salva.",
            },
            reloadResult: {
                unchanged: "Nada mudou desde a última leitura ({sha}).",
                updated: "Configuração atualizada para {sha}.",
                invalid:
                    "O arquivo tem erros; o board segue com a configuração anterior.",
                missing:
                    "O arquivo .kanban/board.yml sumiu da branch {ref}; o board segue com a configuração anterior.",
                added: "Coluna nova: {column}",
                removed: "Coluna removida: {column}",
                changed: "{column}: {fields}",
                moved: "A ordem das colunas mudou",
                fields: {
                    column: "título",
                    command: "comando",
                    agent: "agente",
                    model: "modelo",
                    effort: "esforço",
                    runners: "onde roda",
                    approval: "aprovação",
                    onRework: "retrabalho",
                    onPrComment: "comentário de PR",
                    onConflict: "conflito de PR",
                    onChecksFailed: "CI vermelho da PR",
                    pullRequest: "abertura da PR",
                    verify: "verificação",
                },
            },
        },
        credentials: {
            title: "Minhas credenciais",
            description:
                "Quando você dispara uma etapa, ela roda com uma credencial sua. O board nunca usa a sua credencial para o que outra pessoa disparou.",
            loadError: "Não foi possível carregar os seus runners.",
            menu: {
                label: "Categoria",
                runners: "Runners",
                scheduled: "Tarefas agendadas",
            },
            runners: {
                title: "Runners locais",
                description:
                    "Rodam na sua máquina, com o seu login do Claude. Servem para etapas que precisam de emulador, browser ou credenciais de dev.",
                descriptionShort:
                    "Rodam na sua máquina, com o seu login do Claude.",
                empty: "Nenhum runner registrado.",
                online: "Online",
                offline: "Offline",
                busy: "Ocupado com {slug} · {stage}",
                busyDiscovery: "Ocupado com a descoberta de tarefas",
                busyAudit: "Ocupado com a auditoria do backlog",
                busySetup: "Ocupado com a adaptação de um repositório",
                slotsBusy: "{busy} de {slots} vagas ocupadas",
                idle: "Sem etapa em andamento",
                offlineSince: "Sem contato desde {date}",
                registered: "Registrado em {date}",
                lastSeen: "último contato em {date}",
                tokenEnding: "token terminando em {last4}",
                idTag: "id {id}",
                idTitle:
                    "O terminal do runner mostra este mesmo id em cada linha.",
                revoke: "Revogar",
                revokeAria: "Revogar o runner {name} (id {id})",
                health: {
                    ready: "Pronto",
                    blocked: "Não pronto",
                    unknown:
                        "Esta versão do runner não informa se está pronta. Atualize com `pnpm --filter runner install-bin`.",
                    loginInteractiveUndated:
                        "Login interativo do Claude, que termina em poucos dias. Para o runner como serviço, gere um token de longa duração com `claude setup-token`.",
                    issues: {
                        claude_missing:
                            "Claude Code não encontrado no PATH do runner.",
                        login_invalid:
                            "Sem login válido do Claude Code. O board não manda etapas para este runner até você entrar de novo com `claude auth login` ou configurar um token com `claude setup-token`.",
                        login_interactive:
                            "Login interativo do Claude, válido no máximo até {date}. Para o runner como serviço, gere um token de longa duração com `claude setup-token`.",
                        git_missing: "git não encontrado no PATH do runner.",
                        gh_missing:
                            "GitHub CLI (gh) não encontrado no PATH do runner.",
                        gh_unauthenticated:
                            "GitHub CLI (gh) sem login. Rode `gh auth login`.",
                    },
                },
            },
            register: {
                title: "Ligar um runner nesta máquina",
                titleAnother: "Registrar outro runner",
                intro: "O runner é seu, não do board: ele roda as etapas que você disparar em qualquer um dos seus boards, uma de cada vez, ou até 4 ao mesmo tempo com `--slots`. Os comandos abaixo rodam no terminal da máquina que vai executar as etapas.",
                firstTime:
                    "Primeira vez nesta máquina? Pré-requisitos e instalação",
                systems: {
                    label: "Sistema da máquina",
                    tabs: {
                        macos: "macOS",
                        linux: "Linux",
                        windows: "Windows",
                    },
                },
                terminals: {
                    powershell: "PowerShell",
                    wsl: "Ubuntu (WSL)",
                },
                officialPage: "Página oficial",
                opensInNewTab: "(abre em nova aba)",
                wsl: {
                    title: "Instalar o WSL2",
                    why: "No Windows, o runner só roda dentro do WSL2. Este é o único passo no PowerShell; os seguintes rodam no Ubuntu.",
                    items: {
                        install:
                            "Abra o PowerShell como administrador, instale e reinicie o computador.",
                        check: "Confira que a coluna `VERSION` mostra 2.",
                        open: "Abra o Ubuntu na sua pasta pessoal.",
                    },
                },
                prerequisites: {
                    title: "Antes de começar",
                    why: "O runner roda o Claude Code com o seu login e faz push na branch do card com o seu git. O board não guarda nenhuma dessas credenciais.",
                    items: {
                        toolsMacos:
                            "git e GitHub CLI, pelo Homebrew. Sem o Homebrew, instale-o antes.",
                        toolsLinux:
                            "git, curl e GitHub CLI. Os comandos desta aba são para Ubuntu e Debian; em outra distribuição, instale os mesmos programas pelo gerenciador dela. No Ubuntu 22.04, o GitHub CLI do apt é antigo demais: instale-o pela página oficial.",
                        toolsWindows:
                            "git, curl e GitHub CLI, dentro do Ubuntu. No Ubuntu 22.04, o GitHub CLI do apt é antigo demais: instale-o pela página oficial.",
                        node: "Node 22.12 ou mais novo e pnpm, pelo nvm. Rode a segunda linha num terminal novo.",
                        claude: "Claude Code instalado e com login feito. A segunda linha põe no `PATH` a pasta `~/.local/bin`, onde ele fica.",
                        github: "git ligado à sua conta do GitHub, com permissão de push no repositório de cada board.",
                        sandbox:
                            "Programas que o sandbox do Claude Code usa nos boards que o ligam.",
                    },
                },
                install: {
                    title: "Instalar o comando (uma vez por máquina)",
                    why: "O primeiro comando clona o agent-board e o segundo instala o runner: uma cópia em `~/.agent-board-runner` e o comando `agent-board-runner` no seu `PATH`. O comando passa a funcionar em qualquer pasta, atende todos os seus boards e não muda quando você troca de branch no clone.",
                },
                registerStep: {
                    title: "Registrar o runner",
                    why: "Liga esta máquina à sua conta. O token fica só nela, num arquivo que só o seu usuário lê.",
                    hint: "Gere um código para ver o comando. Ele vale por 10 minutos.",
                },
                startStep: {
                    title: "Deixar buscando trabalho",
                    why: "Deixe o terminal aberto. O runner consulta o board a cada 30 segundos, e a cada 2 minutos depois de 5 minutos sem trabalho, e só abre conexões de saída. Cada linha do terminal começa com o id que aparece na lista de runners.",
                },
                service: {
                    title: "Deixar rodando sozinho (opcional)",
                    why: {
                        macos: "Instala o runner como serviço do launchd. Ele sobe sozinho quando você entra na máquina e volta se cair, sem terminal aberto. Com mais de um runner, rode uma vez para cada um com `--runner <id>`.",
                        linux: "Instala o runner como serviço do systemd. Ele sobe sozinho quando você entra na máquina e volta se cair, sem terminal aberto. Com mais de um runner, rode uma vez para cada um com `--runner <id>`.",
                        windows:
                            "Instala o runner como serviço do systemd dentro do WSL, que volta se cair. Ele só roda enquanto o WSL estiver aberto: deixe uma janela do Ubuntu aberta. Com mais de um runner, rode uma vez para cada um com `--runner <id>`.",
                    },
                    linger: "Para o serviço subir antes do seu login, rode também:",
                },
                parallel: {
                    title: "Mais de uma etapa ao mesmo tempo",
                    why: "Por padrão cada runner roda uma etapa por vez, seja de qual board for. Para rodar até 4 em paralelo no mesmo runner, inicie com `start --slots 2` (ou o número de vagas que a máquina aguentar). Cada vaga usa o próprio worktree. O `list` mostra quais runs estão em andamento.",
                },
                update: {
                    title: "Atualizar o runner",
                    why: "Depois de atualizar o clone, instale de novo e reinicie os terminais. Um terminal já aberto segue na versão anterior até ser reiniciado. Runner instalado como serviço: rode `agent-board-runner service install` de novo para ele pegar a versão nova.",
                },
                generate: "Gerar código",
                generating: "Gerando…",
                expiresAt: "Vale até {time}.",
                expired: "O código venceu. Gere outro.",
                waiting: "Aguardando o runner se apresentar…",
                registered: "Runner {name} registrado.",
                copy: "Copiar",
                copyAria: "Copiar o comando: {command}",
                copied: "Copiado",
                copyFailed:
                    "Não foi possível copiar. Selecione o comando e copie à mão.",
                problems: {
                    title: "Problemas comuns",
                    cause: "Causa",
                    fix: "Solução",
                    items: {
                        commandNotFound: {
                            title: "Comando do runner não encontrado",
                            symptom:
                                "`command not found: agent-board-runner` ou `agent-board-runner: command not found`",
                            cause: "A pasta do comando não está no `PATH` deste terminal.",
                        },
                        gitCredential: {
                            title: "git sem credencial do GitHub",
                            symptom:
                                "`could not read Username for 'https://github.com': terminal prompts disabled`",
                            cause: "O runner clona por HTTPS e não tem a quem pedir a senha. Chave SSH não serve.",
                        },
                        claudeCode: {
                            title: "Claude Code ausente ou sem login",
                            symptom:
                                "`Claude Code: não encontrado no PATH` ou `login: sem login válido`",
                            cause: "O runner abre o `claude` desta máquina com o seu login.",
                        },
                        oldNode: {
                            title: "Node antigo",
                            symptom:
                                "`node: bad option: --experimental-strip-types`",
                            cause: "O runner precisa do Node 22.12 ou mais novo.",
                            fix: "Troque a versão pelo nvm. Sem o nvm, instale-o no passo Antes de começar.",
                        },
                        expiredCode: {
                            title: "Código de registro vencido",
                            symptom: "`registro recusado: RUNNER_CODE_INVALID`",
                            cause: "O código vale 10 minutos e serve uma vez.",
                            fix: "Use o botão Gerar código, no passo de registrar, e rode o comando novo.",
                        },
                        runnerInTerminal: {
                            title: "Runner aberto num terminal",
                            symptom:
                                "`está rodando num terminal (pid …); pare o start desse runner`",
                            cause: "O serviço e o terminal disputariam o mesmo runner.",
                            fix: "Pare o `start` com Ctrl+C e instale o serviço.",
                        },
                        serviceStaleNode: {
                            title: "Serviço parado depois de trocar o Node",
                            symptom:
                                "`o Node gravado no serviço (…) não existe mais`",
                            cause: "O serviço guarda o caminho do Node que o instalou.",
                        },
                        userSystemd: {
                            title: "systemd do usuário indisponível",
                            symptom:
                                "`o systemd do seu usuário não respondeu` ou `o systemd não está rodando nesta máquina`",
                            cause: "A sessão foi aberta com `su` ou `sudo`, ou a distribuição não usa systemd.",
                            fix: "Deixe o `start` aberto num terminal, que não depende do systemd. Para instalar o serviço, entre direto com o seu usuário.",
                        },
                        linger: {
                            title: "Serviço para ao sair da sessão",
                            symptom:
                                "O runner fica offline no board quando você sai da máquina.",
                            cause: "O systemd encerra os serviços do usuário no fim da sessão.",
                        },
                        sandboxTools: {
                            title: "bubblewrap ou socat ausentes",
                            symptom: "`Falta bwrap e socat no PATH`",
                            cause: "O sandbox da sessão usa esses programas.",
                        },
                        apparmor: {
                            title: "AppArmor do Ubuntu bloqueia o sandbox",
                            symptom:
                                "`Ubuntu's AppArmor restriction on user namespaces stops bubblewrap here`",
                            cause: "O Ubuntu 24.04 impede o `bubblewrap` de criar o isolamento.",
                            fix: "Libere só o `bwrap` com este perfil.",
                        },
                        outsideWsl: {
                            title: "Comando rodado fora do WSL",
                            symptom:
                                "`The token '&&' is not a valid statement separator` ou `o runner não roda direto no Windows`",
                            cause: "O comando foi colado no PowerShell, e o runner só roda dentro do WSL2.",
                            fix: "Abra o Ubuntu e cole o comando lá. Sem o WSL, faça antes o passo Instalar o WSL2. Num Windows em outro idioma, a frase do PowerShell sai traduzida, mas aponta para o `&&`.",
                        },
                        wslVersion: {
                            title: "WSL 1 em vez do WSL 2",
                            symptom: "`wsl -l -v` mostra 1 na coluna `VERSION`",
                            cause: "O sandbox e o systemd precisam do WSL 2.",
                        },
                        wslSystemd: {
                            title: "systemd desligado no WSL",
                            symptom: "`o systemd está desligado neste WSL`",
                            cause: "O serviço depende do systemd, que o WSL liga por configuração.",
                            fix: "No arquivo, ponha `[boot]` numa linha e `systemd=true` na seguinte. Depois desligue o WSL e abra o Ubuntu de novo.",
                        },
                        windowsNode: {
                            title: "Node do Windows dentro do WSL",
                            symptom:
                                "`exec: node: not found`, ou `which node` devolve um caminho em `/mnt/c`",
                            cause: "O Ubuntu enxerga os programas do Windows.",
                            fix: "Instale o Node dentro do Ubuntu. Rode a segunda linha num terminal novo.",
                        },
                        mountedClone: {
                            title: "Clone em /mnt/c",
                            symptom:
                                "O `pnpm install` leva muito mais tempo que o normal.",
                            cause: "O WSL lê o disco do Windows por uma camada lenta.",
                            fix: "Clone de novo na sua pasta do Ubuntu e instale de lá.",
                        },
                        wslClosed: {
                            title: "Runner offline porque o WSL fechou",
                            symptom: "O board mostra `Sem contato desde`.",
                            cause: "O serviço não mantém o WSL aberto.",
                            fix: "Abra o Ubuntu e deixe a janela aberta.",
                        },
                    },
                },
            },
            revokeDialog: {
                title: "Revogar {name}?",
                description:
                    "O runner deixa de buscar trabalho. Uma etapa rodando nessa máquina para em até 30 segundos.",
                confirm: "Revogar",
                cancel: "Cancelar",
                success: "Runner revogado.",
            },
            cloud: {
                title: "Nuvem: tarefas agendadas por etapa",
                descriptionShort:
                    "Uma tarefa agendada do Claude Code para cada etapa.",
                description:
                    "Uma tarefa agendada do Claude Code, com gatilho de API, para cada etapa. Quando você não tem runner online, a etapa roda nela, com o notebook fechado. O board guarda a URL e o token cifrados.",
                disabled: "O cadastro na nuvem está desligado neste ambiente.",
                columns: {
                    stage: "Etapa",
                    status: "Situação",
                    url: "URL de disparo",
                    token: "Token",
                    action: "Ação",
                },
                status: {
                    saved: "Cadastrada",
                    missing: "Não cadastrada",
                    localOnly: "Só no runner local",
                    rejected: "Recusada",
                },
                tokenRejected: "recusado em {date}",
                guide: {
                    title: "Como criar a tarefa agendada",
                    steps: {
                        create: "Em claude.ai/code, crie uma tarefa agendada com o repositório deste board.",
                        prompt: "Cole o prompt abaixo. Ele vale para todas as etapas.",
                        model: "Escolha o modelo da sessão (Sonnet basta). O modelo de cada etapa vai para o subagente.",
                        environment:
                            "No ambiente, use .kanban/setup.sh como script de setup e libere o domínio {host} no acesso de rede. Sem um browser no ambiente, a etapa de teste falha na validação visual; rode-a no runner local.",
                        trigger:
                            "Adicione o gatilho de API, gere o token e cadastre a Fire URL e o token na linha da etapa. Pode repetir a mesma tarefa em várias etapas.",
                    },
                    hostUnknown: "da API do board",
                    promptLabel: "Prompt da tarefa",
                    copy: "Copiar prompt",
                    copied: "Prompt copiado",
                    copyFailed: "Não foi possível copiar",
                    copyAria: "Copiar o prompt da tarefa agendada",
                },
                localOnlyHint: "o board.yml não permite nuvem",
                urlHint: "…/routines/••••{last4}",
                tokenEnding: "terminando em {last4}",
                empty: "—",
                add: "Cadastrar",
                replace: "Trocar",
                remove: "Remover",
                addAria: "Cadastrar a tarefa agendada de {stage}",
                replaceAria: "Trocar a tarefa agendada de {stage}",
                removeAria: "Remover a tarefa agendada de {stage}",
                dialog: {
                    title: "Tarefa agendada de {stage}",
                    description:
                        "Cole a Fire URL e o token do gatilho de API da tarefa. O token aparece uma vez só no Claude Code.",
                    fireUrl: "Fire URL",
                    fireUrlPlaceholder:
                        "https://api.anthropic.com/v1/claude_code/routines/trig_…/fire",
                    fireUrlInvalid:
                        "Use a Fire URL do gatilho de API da tarefa agendada.",
                    token: "Token",
                    tokenInvalid:
                        "Cole o token inteiro, com pelo menos 20 caracteres.",
                    save: "Salvar",
                    saving: "Salvando…",
                    cancel: "Cancelar",
                    saved: "Tarefa agendada de {stage} salva.",
                },
                removeDialog: {
                    title: "Remover a tarefa agendada de {stage}?",
                    description:
                        "O board apaga a URL e o token guardados. A tarefa continua existindo no Claude Code.",
                    confirm: "Remover",
                    removing: "Removendo…",
                    cancel: "Cancelar",
                    removed: "Tarefa agendada de {stage} removida.",
                },
            },
        },
    },
};
