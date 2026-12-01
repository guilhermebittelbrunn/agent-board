---
id: runner-service
title: Runner como serviço da máquina e aviso de runner fora do ar
status: approved
value: médio
effort: P
audience: dx
phase: 3
area: [apps/runner, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [apps/runner/src/cli.ts, packages/sdk/src/types/notification/notification.ts]
feature: null
updated: 2026-12-01
---

# Runner como serviço da máquina e aviso de runner fora do ar

> **Resumo**
> - **O quê:** um comando do runner que o instala como serviço do sistema (launchd no macOS, systemd de usuário no Linux), para ele voltar sozinho depois de reiniciar ou fechar o terminal, e uma notificação quando um board tem etapa na fila e nenhum runner online.
> - **Por quê:** hoje o runner é um processo num terminal aberto. Se a máquina reinicia ou o terminal fecha, o board para em silêncio e as etapas terminam com `no_runner` até alguém perceber.
> - **Status:** `approved` · valor médio · esforço P · dx
> - **Próximo passo:** `/analyze runner-service` (aprovada pelo usuário em 2026-12-01)

## Problema

O G4 pede uma semana sem destravar card. Com o runner local, basta uma atualização do sistema que reinicie o
notebook, ou um terminal fechado sem querer, para todas as etapas daquela noite terminarem em `no_runner`
depois de quatro minutos cada. O board mostra o runner como offline na tela de credenciais e no selo do
cabeçalho, mas só para quem abrir o board; nenhuma notificação avisa.

## O que já existe no repo

- `apps/runner/src/cli.ts:73-83` e `:170-202`: comandos `register`, `start`, `list` e `version`. Não há
  `service`, `doctor` nem `status`.
- `apps/runner/scripts/install-bin.mjs:58-108`: copia o runner para `~/.agent-board-runner/app` e cria o
  comando global `agent-board-runner`; não cria serviço.
- `apps/runner/src/lock.ts:66-86`: lock de pid por runner, o que permite um gerenciador de serviço
  reiniciar sem duplicar processo.
- `apps/runner/src/leftovers.ts:126-154`: na partida, limpa execuções que sobraram de uma queda.
- `apps/api/(shared)/lib/runner/runner-claim.ts:57-68`: etapa sem claim em 4 min termina com `no_runner`.
- `packages/sdk/src/types/notification/notification.ts:1-12`: não há tipo para runner fora do ar.
- `docs/AI-WORKFLOW.md:356` cita launchd, mas para o runner do `/cycle` no terminal, não para este.
- **Lacuna:** instalar o runner como serviço e avisar quem dispara quando não há runner para pegar a etapa.

## Referências

- [Configuring the self-hosted runner application as a service](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/configure-the-application)
  (GitHub Docs, coletado em 2026-12-01): o runner do GitHub Actions traz `./svc.sh install|start|status|stop|uninstall`,
  com launchd no macOS sem `sudo` e systemd no Linux, e modelos de plist e unit no pacote.
- [`DECISIONS.md`](../../docs/board/DECISIONS.md#onde-os-agentes-executam): runner local com a assinatura de
  quem disparou é o executor do MVP.

## Proposta — corte de MVP

- [ ] `agent-board-runner service install|uninstall|status` para um runner já registrado: grava um LaunchAgent
  do usuário no macOS ou uma unit `systemd --user` no Linux, com reinício automático e o log no diretório do
  runner.
- [ ] A seção de runners em Minhas credenciais mostra o comando, ao lado do de registro.
- [ ] Notificação nova para quem disparou, quando uma etapa termina com `no_runner`, com o nome do runner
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

## Perguntas em aberto

- Avisar só quem disparou ou todos com `trigger`? — **recomendação:** quem disparou, e todos os membros quando
  a etapa veio de um ciclo agendado.
