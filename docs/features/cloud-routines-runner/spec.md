---
id: cloud-routines-runner
title: Executor na nuvem com tarefas agendadas do Claude Code
status: done
value: médio
effort: M
audience: time
phase: 2
area: [apps/api, apps/app, packages/kanban-contract]
depends_on: [agent-contract, execution-credentials]
contends_on: ["apps/api/app/(routes)/boards/[id]/credentials/scheduled-tasks/[stageKey]/route.ts"]
feature: cloud-routines-runner
updated: 2026-12-01
---

# Executor na nuvem com tarefas agendadas do Claude Code

> **Resumo**
> - **O quê:** etapas rodando na nuvem da Anthropic por tarefas agendadas com gatilho de API.
> - **Por quê:** o board não pode parar quando o notebook dorme.
> - **Status:** `done` · valor médio · esforço M · time · entregue pela PR #29 (merge em 2026-12-01), arquivada pela auditoria de 2026-12-01
> - **Próximo passo:** nenhum; spec arquivada junto da feature

## Nota de entrega

Conferida no código em 2026-12-01 pela auditoria completa, depois de a branch receber a `main` em `9053558` (merge da
PR #29, 2026-12-01). O fechamento na branch não rodou.

- Guia por etapa com o prompt padrão em Minhas credenciais: `SCHEDULED_TASK_PROMPT` (`packages/kanban-contract/src/scheduledTask.ts:47`) e `ScheduledTaskGuide.tsx`.
- Cadastro da etapa `spec`: a rota `credentials/scheduled-tasks/[stageKey]/route.ts:28` resolve a etapa por `stageRunnersOf`, e `ScheduledTaskSection.tsx` mostra a linha.
- Adapter do `/fire` em `apps/api/(shared)/lib/orchestrator/cloud-executor.ts`, com o texto montado por `buildScheduledTaskFireText` (`scheduledTask.ts:25`) e a URL da sessão gravada no `run` (`cloud-executor.ts:40`, `:56`; `run.ts:197`).
- 401 e 429 viram `cloud_unauthorized` e `cloud_rate_limited` (`run.ts:28-29`), com texto no card (`translations/apps/app/pages/common/boards.ts:659-661`).

O `/test` passou com app 1044, api 1711 e contrato 381, e conferiu as telas em claro, escuro e mobile. Ficou 🔒 o disparo real na Anthropic, sem credencial.

Deriva aceita: o corte pedia o connector MCP `kanban` na tarefa agendada. Pela resposta do usuário à pergunta P1 do plano, a sessão na nuvem fala com o board por HTTP, com o token de execução no texto de disparo. Por isso o texto leva mais campos que os cinco listados no corte (`apiUrl`, `runToken`, `command`, `baseBranch`, `effort`, `cycleId`), e o prompt manda ignorar qualquer outro conteúdo do bloco.

## Problema

Com só o runner local, o board para quando o notebook dorme. As tarefas agendadas do Claude Code (antigas
routines) rodam sessões completas na nuvem da Anthropic e aceitam disparo por API, usando a assinatura de
quem as criou.

## O que já existe no repo

- Interface de executor — spec `orchestrator`. Contrato MCP — spec `agent-contract`.
- `.kanban/setup.sh` gerado pelo kit para preparar o ambiente de nuvem.
- Cadastro da URL e do token de disparo por etapa, entregue pela `execution-credentials` (PR #12, em `main`
  desde 2026-11-27): coleção `credential` cifrada com
  AES-256-GCM, rotas `boards/[id]/credentials/scheduled-tasks/[stageKey]`, seção da nuvem em Minhas credenciais e
  escolha do executor por `stage.runners`, com o motivo `no_credential` no card.
- **Lacuna:** adapter de disparo, guia de criação da tarefa e cadastro para a etapa `spec`.

## Referências

- Telas: tarefas agendadas em [Minhas credenciais](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Credentials). Mapa completo em [`docs/board/SCREENS.md`](../../board/SCREENS.md).
- [Automate work with scheduled tasks](https://code.claude.com/docs/en/routines) — `POST …/routines/{id}/fire`
  com `Authorization: Bearer`, header beta `experimental-cc-routine-2026-04-01`, campo `text`, resposta
  com a URL da sessão; 30 disparos/h por tarefa e 100/h por conta; o texto chega marcado como não confiável.

## Proposta — corte de MVP

- [x] Guia no board para o membro criar uma tarefa por etapa (prompt padrão que lê os parâmetros do bloco de
      disparo e roda `/<comando> <slug> --board <card>`), com o connector MCP `kanban` incluído.
- [x] Cadastro da URL e do token de disparo como credencial do tipo `tarefa agendada`. Entregue pela
      `execution-credentials` (PR #12, em `main` desde 2026-11-27), uma credencial por etapa.
- [x] Cadastro também para a etapa `spec`: hoje a rota `PUT …/credentials/scheduled-tasks/<etapa>` só aceita
      etapas de `config.stages` e a tabela de Minhas credenciais não tem linha para ela, enquanto a escolha do
      executor já lê `specAuthoring.runners`. Um board com `specAuthoring.runners: [cloud]` recusa o rascunho
      com `RUN_NO_CREDENTIAL_FOR_STAGE` sem lugar para cadastrar. Resolver a etapa por `stageRunnersOf` na rota e
      acrescentar a linha.
- [x] Adapter que dispara com `text` contendo só campos esperados (card, slug, etapa, branch, modelo) e
      guarda a URL da sessão no `run`.
- [x] Erros de limite (429) e de autenticação (401) viram mensagem clara no card.

### Fora do corte

- Criar as tarefas automaticamente (não há API para isso; só para disparar).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Formato do texto de disparo |
| `apps/api` | Adapter de nuvem |
| `apps/app` | Guia e cadastro das tarefas por etapa |

## Riscos e trade-offs

- Recurso em research preview: o header beta pode mudar; isolar no adapter.
- O modelo da sessão é o da tarefa; o modelo da etapa vai para o subagente pelo prompt.

## Sinais de pronto

- Com o notebook fechado, uma etapa disparada pelo board roda na nuvem, commita na branch do card e o move.

## Perguntas em aberto

- Uma tarefa por etapa ou uma tarefa única que recebe a etapa no texto? A recomendação original era uma única
  por repositório no MVP (menos cadastro), com o modelo fixo em Sonnet. A `execution-credentials` já gravou o
  cadastro por etapa. **Recomendação agora:** manter por etapa e deixar o membro repetir a mesma URL nas
  etapas que quiser; voltar à tarefa única exigiria mudar o modelo de dados recém-feito.
