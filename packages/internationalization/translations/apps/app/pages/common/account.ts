export const commonAccountPageTranslations = {
    "pt-br": {
        title: "Minha conta",
        subtitle: "Gerencie seus dados e suas preferências.",
        tabs: {
            profile: "Perfil",
            preferences: "Preferências",
            notifications: "Notificações",
        },
        sectionNav: {
            label: "Seções da conta",
        },
        sections: {
            profile: "Seus dados de exibição e o e-mail da conta.",
            preferences: "Como o painel aparece para você.",
            notifications: "O que dos seus boards vira aviso para você.",
        },
        profile: {
            details: {
                title: "Dados pessoais",
                description: "Nome, telefone e foto que a equipe vê.",
            },
            emailDescription:
                "Endereço usado para entrar e para receber os avisos da conta.",
            displayName: "Nome de exibição",
            displayNamePlaceholder: "Como você quer ser chamado…",
            phone: "Telefone",
            phonePlaceholder: "+55 51 99999-0000",
            email: "E-mail",
            avatar: "Foto de perfil (URL)",
            avatarPlaceholder: "https://exemplo.com/foto.jpg",
            avatarHint:
                "Informe a URL pública da imagem. Com o storage configurado, o envio de arquivo aparece aqui.",
            save: "Salvar perfil",
            avatarUpload: {
                label: "Foto de perfil",
                choose: "Escolher imagem",
                replace: "Trocar imagem",
                remove: "Remover imagem",
                uploading: "Enviando…",
                hint: "JPG, PNG ou WebP, até 4 MB.",
                alt: "Pré-visualização da foto de perfil",
                errors: {
                    tooLarge: "A imagem excede 4 MB.",
                    typeNotAllowed:
                        "Formato não aceito. Escolha JPG, PNG ou WebP.",
                    failed: "Não foi possível enviar a imagem. Tente de novo.",
                },
            },
            validation: {
                displayNameRequired: "Informe o nome de exibição.",
                displayNameMax: "O nome pode ter no máximo 120 caracteres.",
                phoneInvalid:
                    "Informe um telefone válido (dígitos, espaços, +, - e parênteses).",
                avatarReference: "Informe uma URL de imagem válida.",
            },
        },
        preferences: {
            title: "Tema",
            description:
                "O tema acompanha a sua conta em qualquer dispositivo.",
            theme: "Tema",
            themeOptions: {
                light: "Claro",
                dark: "Escuro",
                system: "Sistema",
            },
            save: "Salvar preferências",
        },
        notifications: {
            typesTitle: "Avisos dos boards",
            typesDescription:
                "Vale para todos os boards de que você é membro. O sino mostra só o que estiver ligado aqui.",
            typesDescriptionPush:
                'Vale para todos os boards de que você é membro. "No app" é o sino. "No celular ou navegador" chega nos dispositivos inscritos, mesmo com o painel fechado, e só funciona com "No app" ligado.',
            channels: { app: "No app", push: "No celular ou navegador" },
            switchLabel: "{type}: {channel}",
            noDevice: {
                text: "Nenhum dispositivo da sua conta recebe avisos com o painel fechado. Ative um para escolher o que chega no celular ou navegador.",
                link: "Ir para a ativação",
            },
            quietHours: {
                title: "Horário de silêncio",
                description:
                    "Nesse intervalo nada vai para o celular ou navegador. O aviso continua no sino e não é enviado depois. Vale para todos os seus dispositivos e boards.",
                enabled: "Silenciar em um horário",
                start: "Início",
                end: "Fim",
                timeZone: "Fuso horário",
                overnightHint:
                    "Se o fim for antes do início, o silêncio vai até o dia seguinte.",
                validation: {
                    time: "Use um horário de 00:00 a 23:59.",
                    sameTime: "O fim precisa ser diferente do início.",
                    timeZone: "Escolha um fuso horário.",
                },
            },
            browserQuietNote: "Não segue o horário de silêncio.",
            types: {
                stage_failed: {
                    label: "Etapa falhou",
                    description: "Uma etapa terminou em falha e o card parou.",
                },
                runner_offline: {
                    label: "Runner fora do ar",
                    description:
                        "Uma etapa que você disparou ficou sem runner para rodar.",
                },
                waiting_input: {
                    label: "Agente com perguntas",
                    description: "Um agente espera a sua resposta.",
                },
                pr_opened: {
                    label: "PR aberta",
                    description: "O board abriu ou adotou a PR de um card.",
                },
                pr_conflict: {
                    label: "PR em conflito",
                    description:
                        "A PR de um card passou a ter conflito com a base.",
                },
                pr_reviewed: {
                    label: "Review na PR",
                    description:
                        "Alguém aprovou ou pediu mudanças na PR de um card.",
                },
                discovery_finished: {
                    label: "Descoberta concluída",
                    description: "Uma descoberta de tarefas terminou.",
                },
                cycle_finished: {
                    label: "Ciclo encerrado",
                    description: "Um ciclo terminou ou parou por falha.",
                },
                cycle_schedule_failed: {
                    label: "Ciclo agendado que não começou",
                    description:
                        "A agenda de ciclos não conseguiu começar um ciclo ou foi desligada.",
                },
                card_released: {
                    label: "Tarefa liberada",
                    description:
                        "Uma tarefa que esperava dependência ficou livre, com ou sem início automático.",
                },
                stage_finished: {
                    label: "Etapa concluída",
                    description: "Uma etapa terminou com sucesso.",
                },
                card_moved: {
                    label: "Card mudou de coluna",
                    description: "O board levou um card para outra coluna.",
                },
                retry_scheduled: {
                    label: "Nova tentativa",
                    description:
                        "O board vai rodar de novo uma etapa que falhou.",
                },
                pr_merged: {
                    label: "PR mergeada",
                    description: "A PR de um card foi mergeada.",
                },
                base_checks_failed: {
                    label: "CI da base falhou depois do merge",
                    description:
                        "Quando um card que você disparou quebra a branch base.",
                },
            },
            browserTitle: "Aviso do navegador",
            browserDescription:
                "O navegador mostra um aviso quando chega notificação nova e o painel está aberto em alguma aba.",
            browser: "Avisar pelo navegador",
            permission: {
                granted: "O navegador permite avisos deste painel.",
                default: "O navegador ainda não permite avisos deste painel.",
                denied: "O navegador bloqueou os avisos deste painel. Libere nas configurações do site.",
                unsupported: "Este navegador não mostra avisos.",
                request: "Permitir no navegador",
            },
            save: "Salvar notificações",
            push: {
                title: "Celular e aba fechada",
                description:
                    'Os avisos marcados em "No celular ou navegador" chegam como aviso do sistema nos dispositivos inscritos, mesmo com o painel fechado.',
                subscribe: "Receber no celular e com a aba fechada",
                subscribing: "Ativando…",
                thisDeviceOn: "Este dispositivo recebe os avisos.",
                homeScreen:
                    "No iPhone e no iPad, adicione o painel à Tela de Início (Compartilhar, Adicionar à Tela de Início) e ative por lá.",
                unsupported:
                    "Este navegador não recebe avisos com o painel fechado.",
                denied: "O navegador bloqueou os avisos deste painel. Libere nas configurações do site e tente de novo.",
                loading: "Carregando dispositivos…",
                devicesTitle: "Dispositivos inscritos",
                devicesEmpty: "Nenhum dispositivo recebe avisos ainda.",
                thisDevice: "Este dispositivo",
                deviceLabel: "{browser} no {os}",
                deviceLabelNoOs: "{browser}",
                unknownBrowser: "Navegador desconhecido",
                since: "Desde {date}",
                remove: "Remover",
                removeLabel: "Remover {device}",
                removeDialog: {
                    title: "Remover dispositivo?",
                    description:
                        "{device} deixa de receber avisos. Para voltar, ative de novo nele.",
                    confirm: "Remover",
                    cancel: "Cancelar",
                },
                messages: {
                    subscribed: "Este dispositivo vai receber os avisos.",
                    removed: "Dispositivo removido.",
                    subscribeFailed:
                        "Não foi possível ativar neste navegador. Tente de novo.",
                },
            },
        },
        messages: {
            profileUpdated: "Perfil atualizado.",
            preferencesUpdated: "Preferências atualizadas.",
            notificationsUpdated: "Notificações atualizadas.",
            loadError: "Não foi possível carregar a sua conta.",
        },
    },
};
