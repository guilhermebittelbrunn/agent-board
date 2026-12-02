---
id: runner-service
title: Runner como serviço da máquina e aviso de runner fora do ar
status: done
value: médio
effort: P
audience: dx
phase: 3
area: [apps/runner, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [apps/runner/src/cli.ts, packages/sdk/src/types/notification/notification.ts, "apps/api/(shared)/lib/board-notifications.ts"]
feature: runner-service
updated: 2026-12-02
---

# Runner como serviço da máquina e aviso de runner fora do ar

> **Resumo**
> - **O quê:** `agent-board-runner service install|uninstall|status` instala o runner como serviço do usuário (LaunchAgent no macOS, unit `systemd --user` no Linux), a tela de credenciais mostra o comando, e a notificação `runner_offline` avisa quem disparou quando a etapa termina com `no_runner`.
> - **Por quê:** o runner era um processo num terminal aberto. Se a máquina reiniciava ou o terminal fechava, o board parava em silêncio e as etapas terminavam com `no_runner` até alguém perceber.
> - **Status:** `done` em 2026-12-02 · valor médio · esforço P · dx. Corte entregue; o aviso vai só para quem disparou, e não para todos os membros em ciclo agendado como a recomendação abaixo sugeria (ver "Entrega").
> - **Próximo passo:** nenhum nesta spec. O systemd e o reinício real da máquina ficaram sem medição (🔒), e os quatro achados de fora do escopo do `/test` viraram o A38 a A41 do [`AUDIT.md`](../../../specs/reference/AUDIT.md#achados-e-pendências).

## Problema

O G4 pede uma semana sem destravar card. Com o runner local, basta uma atualização do sistema que reinicie o
notebook, ou um terminal fechado sem querer, para todas as etapas daquela noite terminarem em `no_runner`
depois de quatro minutos cada. O board mostra o runner como offline na tela de credenciais e no selo do
cabeçalho, mas só para quem abrir o board; nenhuma notificação avisa.

## O que já existia no repo

- `apps/runner/src/cli.ts:73-83` e `:170-202`: comandos `register`, `start`, `list` e `version`. Não há
  `service`, `doctor` nem `status`.
- `apps/runner/scripts/install-bin.mjs:58-108`: copia o runner para `~/.agent-board-runner/app` e cria o
  comando global `agent-board-runner`; não cria serviço.
- `apps/runner/src/lock.ts:66-86`: lock de pid por runner, o que permite um gerenciador de serviço
  reiniciar sem duplicar processo.
- `apps/runner/src/leftovers.ts:126-154`: na partida, limpa execuções que sobraram de uma queda.
- `apps/api/(shared)/lib/runner/runner-claim.ts:57-67`: etapa sem claim em 4 min termina com `no_runner`; o
  encerramento acontece no tick, em `apps/api/(shared)/lib/orchestrator/orchestrator.ts:678-690`.
- `apps/api/(shared)/lib/board-notifications.ts:166-238`: a notificação de fim de etapa (`stage_failed`) não diz o
  motivo.
- `packages/sdk/src/types/notification/notification.ts:1-12`: não há tipo para runner fora do ar.
- `docs/AI-WORKFLOW.md:356` cita launchd, mas para o runner do `/cycle` no terminal, não para este.
- **Lacuna:** instalar o runner como serviço e avisar quem dispara quando não há runner para pegar a etapa.

## Referências

- [Configuring the self-hosted runner application as a service](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/configure-the-application)
  (GitHub Docs, coletado em 2026-12-01): o runner do GitHub Actions traz `./svc.sh install|start|status|stop|uninstall`,
  com launchd no macOS sem `sudo` e systemd no Linux, e modelos de plist e unit no pacote.
- [`DECISIONS.md`](../../board/DECISIONS.md#onde-os-agentes-executam): runner local com a assinatura de
  quem disparou é o executor do MVP.

## Proposta — corte de MVP

- [x] `agent-board-runner service install|uninstall|status` para um runner já registrado: grava um LaunchAgent
  do usuário no macOS ou uma unit `systemd --user` no Linux, com reinício automático e o log no diretório do
  runner.
- [x] A seção de runners em Minhas credenciais mostra o comando, ao lado do de registro.
- [x] Notificação nova para quem disparou, quando uma etapa termina com `no_runner`, com o nome do runner
  esperado e o comando para subir de novo; deduplicada por board e janela de tempo.

### Fora do corte

- Windows: o runner já não é testado lá.
- `doctor` (checar `claude`, `git`, credenciais e espaço em disco) e rotação dos `.jsonl` e de `repos/`: tarefa
  própria, se o serviço provar uso.
- Atualização automática do runner.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Tipo de notificação novo |
| `apps/runner` | Subcomando `service` e modelos de LaunchAgent e unit |
| `apps/api` | Criar a notificação no ponto em que a run termina com `no_runner` |
| `apps/app` | Texto da notificação e o comando na tela de credenciais |
| Infra/env | Nenhum |

## Riscos e trade-offs

- O serviço roda sem o ambiente do shell interativo: `PATH`, Node e o login do `claude` precisam estar
  acessíveis. O `/analyze` precisa decidir como o modelo do serviço resolve isso.
- Com o notebook em repouso, nem o serviço roda. Isso continua sendo papel da `cloud-routines-runner`.

## Sinais de pronto

- Depois de reiniciar a máquina, o runner aparece online no board sem ninguém abrir terminal.
- Com o runner parado, uma etapa disparada gera a notificação de runner fora do ar em até 5 minutos.

## Entrega

Fechada em 2026-12-02 pelo `/spec --sync runner-service`, na branch `guilhermebittelbrunn/chore-claude-run-cycle`
(o `/review` propôs `feat/runner-service`, que ainda não existe). Os três itens do corte estão no código:

- O subcomando `service` existe no CLI (`apps/runner/src/cli.ts:110`, `:217-225` e `:557-620`) e mora em
  `apps/runner/src/service.ts`: `installService` (`:410`), `uninstallService` (`:460`) e `serviceStatus` (`:498`). O
  LaunchAgent tem `RunAtLoad`, `KeepAlive` e o log em `StandardOutPath` (`service.ts:158-185`); a unit tem
  `Restart=always`, `KillMode=mixed` e log com `append:` (`service.ts:219-240`). O serviço grava o caminho do Node e o
  `PATH` do terminal do `install`, como o `svc.sh` do GitHub Actions; o `docs/SETUP.md:588-604` explica o comando.
- O passo "Deixar rodando sozinho (opcional)" aparece em Minhas credenciais
  (`RunnerRegistrationPanel.tsx:249-254`), com o comando em `apps/app/shared/lib/runnerCommands.ts:9` e o texto em
  `translations/apps/app/pages/common/boards.ts:1223-1224`.
- O tipo `runner_offline` está no SDK (`packages/sdk/src/types/notification/notification.ts:3`, `:36`, e ligado por
  padrão em `:89`). A API cria o aviso em `runnerOfflineDraft` (`apps/api/(shared)/lib/board-notifications.ts:264-285`),
  com o nome do runner visto por último e o dedupe por board num balde fixo de 6 h (`:246-253`). Uma falha ao montar o
  aviso não derruba o `stage_failed` (`:296-320`). O texto está em `translations/apps/app/shared/notifications.ts:26-29`
  e a preferência em `translations/apps/app/pages/common/account.ts:79`.

Fora do corte, mas necessário para ele: o runner trata `SIGTERM` como o primeiro Ctrl+C (`cli.ts:401-403`), com um
teste de processo em `apps/runner/__tests__/cli.test.ts:444`. Sem isso, cada `service uninstall` e cada reinstalação
deixariam o `claude` órfão com o token da run válido. Isso fecha o A36.

O `/test` passou em todos os critérios que dava para cobrir, sem defeito de produção. Foram 15 testes novos (runner
220, api 1751) e `pnpm stack:run pnpm test` com 14 de 14 tasks. Com o launchd real, num `HOME` temporário: a
reinstalação troca o processo em 0,71 s, o `uninstall` com etapa em andamento reporta a etapa como interrompida em
cerca de 1 s e sem processo órfão, o `uninstall` de um runner revogado remove o serviço, e um `claude -p` dentro de um
LaunchAgent respondeu sem pedir login. No emulador, o sino mostrou "Runner fora do ar" depois de uma tentativa com
`no_runner`. 🔒 a unit do systemd com `loginctl enable-linger` (não havia Linux) e o reinício real da máquina.

### Desvio da recomendação: só quem disparou recebe

A pergunta em aberto recomendava avisar quem disparou e, quando a etapa viesse de um ciclo agendado, todos os
membros. O plano adotou só quem disparou, por dois motivos medidos no código: ciclo não tem agendamento, é iniciado
por uma pessoa (`orchestrator/cycle.ts:132`) e as runs dele saem com o `triggeredBy` dela (`run.repository.ts:551`); e
só o runner de quem disparou pega a run (`runner-claim.ts:43`), então avisar outro membro não lhe dá nada para fazer.
Vale revisitar quando a `cycle-schedule` existir. O `stage_failed` continua indo para todos os membros.

## Perguntas em aberto

- Avisar só quem disparou ou todos com `trigger`? — **recomendação:** quem disparou, e todos os membros quando
  a etapa veio de um ciclo agendado.
