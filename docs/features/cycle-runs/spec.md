---
id: cycle-runs
title: Ciclo — levar uma ou várias specs de ponta a ponta
status: done
value: alto
effort: G
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, kit]
depends_on: [orchestrator, agent-contract, pr-flow]
contends_on: [packages/kanban-contract/src/cardState.ts, packages/kanban-contract/src/agentContract.ts]
feature: cycle-runs
updated: 2026-12-04
---

# Ciclo — levar uma ou várias specs de ponta a ponta

> **Resumo**
> - **O quê:** escolher uma ou mais specs em Tarefas, e o board leva cada uma da Análise até a PR sem parar para perguntar, decidindo pela política do repositório e registrando cada decisão.
> - **Por quê:** é o `/cycle` dentro do board, para várias specs: dá para deixar o backlog andando e revisar as decisões depois.
> - **Status:** `done` · valor alto · esforço G · time · fatia 1 em `main` desde a PR #12 (merge em 2026-11-27). Em 2026-12-04 a fatia 2 virou a spec [`cycle-controls`](../../../specs/features/cycle-controls.md) e esta foi arquivada com o que entregou.
> - **Próximo passo:** nenhum aqui; a fatia 2 segue na [`cycle-controls`](../../../specs/features/cycle-controls.md)

## Problema

No board, uma etapa para quando o agente tem uma pergunta ou quando a aprovação do plano está ligada. Isso é
o certo quando alguém acompanha, mas impede deixar o backlog andando sem ninguém olhando. O `/cycle`
resolve isso no terminal, uma spec por vez e sem commit. O board precisa do mesmo comportamento para várias
specs, com commit na branch de cada card e um relatório do que foi decidido sem você.

## O que já existe no repo

- `.claude/commands/cycle.md` — ciclo no terminal: decide pela escada spec → padrão do repositório → menor
  impacto e junta as perguntas para o fim.
- `.claude/cycle-policy.md` — decisões que o usuário já tomou; vence a escada.
- `.claude/rules/board-mode.md` §2 — no modo board, decisão técnica com recomendação clara é aplicada e
  registrada; pergunta de produto vira `ask`.
- `packages/kanban-contract/src/cardState.ts` — `resolveTransition`, com aprovação opcional e limite de
  retrabalho.
- **Lacuna:** o ciclo em si (specs em ordem, opções, estado), o modo de etapa que nunca pergunta e as
  decisões estruturadas no fim de cada etapa.

## Referências

- Telas: [Novo ciclo](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleStart) ·
  [Ciclo em andamento](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleRun) · selo de ciclo
  no [Quadro](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Main) · aba Ciclo e agenda da
  [Configuração](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Settings). Mapa completo em
  [`docs/board/SCREENS.md`](../../board/SCREENS.md).
- [`.claude/commands/cycle.md`](../../../.claude/commands/cycle.md) e
  [`.claude/cycle-policy.md`](../../../.claude/cycle-policy.md).

## Proposta — corte de MVP

- [x] Novo ciclo: escolher specs de Tarefas, na ordem em que vão rodar. Opções: até onde vai (Testando ou
      abrir a PR), quantas ao mesmo tempo (uma, ou até duas com dois runners livres) e o que fazer se uma
      falhar (pular para a próxima ou parar).
- [x] Um ciclo novo, com outro rodando, entra na fila.
- [x] Dentro do ciclo, as etapas rodam com `--board <card> --cycle <ciclo>`: o agente nunca chama `ask`,
      decide pela política e registra cada decisão.
- [x] `complete_stage` aceita uma lista de decisões: o que foi decidido, a regra usada (política,
      recomendação da spec, padrão do repositório ou menor impacto) e se a decisão é de produto. Decisão de
      produto fica marcada para revisão.
- [x] Dentro do ciclo a aprovação do plano é pulada. Aprovação de spec não, porque só entra no ciclo spec
      que já está em Tarefas.
- [x] Tela do ciclo: andamento por spec e etapa, decisões tomadas sem você, decisões marcadas para revisão e
      atividade recente. As pendências de infraestrutura na tela foram para a `cycle-controls`.
- [x] Parar o ciclo. Pausar depois da etapa atual foi para a `cycle-controls`.
- [x] O ciclo nunca faz merge. As PRs abrem como rascunho, como na spec `pr-flow`.

### Fora do corte

- Fatia 2, separada em 2026-12-04 na spec [`cycle-controls`](../../../specs/features/cycle-controls.md):
  pausar e retomar, "Mudar" e "Concordo" nas decisões, pendências de infraestrutura na tela do ciclo e aviso de
  spec dependente em Novo ciclo.
- Agenda: spec [`cycle-schedule`](../../../specs/features/cycle-schedule.md).
- Mais de duas specs ao mesmo tempo.
- Ciclo que começa em Rascunhos.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo do ciclo e das opções; decisões em `complete_stage`; transição que pula a aprovação do plano dentro do ciclo |
| `kit/` | Variante de ciclo no `board-mode.md` e nos comandos do pipeline |
| `packages/sdk` | Recurso `cycles` |
| `apps/api` | Coleção `cycles`; o orquestrador avança a fila do ciclo, pausa e para |
| `apps/app` | Telas Novo ciclo e Ciclo; selo de ciclo no card |

## Riscos e trade-offs

- Uma decisão errada no começo contamina as etapas seguintes. A tela mostra a regra usada em cada decisão
  para a revisão ser rápida.
- Specs dependentes no mesmo ciclo: a segunda sai da base sem o código da primeira. No MVP, o ciclo avisa na
  escolha quando uma spec depende de outra que ainda não foi mergeada.
- O retrabalho conta no limite de voltas como fora do ciclo. No limite, a spec sai do ciclo como
  "aguardando você" e o ciclo segue com as outras.

## Sinais de pronto

- Um ciclo com três specs do agent-board termina com três PRs em rascunho e um relatório com todas as
  decisões.
- Uma decisão mudada na tela do ciclo faz a spec voltar à etapa certa quando o ciclo termina. Esse sinal passou
  para a `cycle-controls` junto com o "Mudar".

## Perguntas em aberto

- Specs dependentes no mesmo ciclo: avisar, bloquear ou empilhar as branches? — **recomendação:** avisar no
  MVP.
- O que conta como decisão de produto marcada para revisão? — **recomendação:** o que o modo board hoje
  mandaria como `ask`.

## Nota de andamento (2026-11-27)

A fatia 1 de 2 foi implementada em 2026-11-27 na branch `guilhermebittelbrunn/chore-overnight-cycle-specs` (PR #12), com analyze, develop, review e test em `docs/features/cycle-runs/`. O usuário aprovou a spec inteira em 2026-11-27, depois da rodada.

No fechamento (`/spec --sync cycle-runs`), em 2026-11-27, a spec não foi arquivada: o plano dividiu o corte em duas fatias e esta branch entregou só a primeira. Ela fica `in-progress` até a fatia 2.

Fatia 1, conferida no código da branch:

- Novo ciclo com ordem e opções: `cycleOptionsSchema` com `CYCLE_UNTIL`, `CYCLE_ON_FAILURE` e `CYCLE_CONCURRENCY` (`packages/kanban-contract/src/cycle.ts:34-59`), tela `CycleSpecPicker.tsx` e rota `boards/[id]/cycles/route.ts`.
- Fila de ciclos: status `queued` (`cycle.ts:8-13`) e `advanceCycle` (`cycle.ts:169`).
- Etapas com `--cycle`: `apps/runner/src/session.ts:37`; `ask` recusado com `AGENT_ASK_IN_CYCLE` (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:142`).
- `decisions` no `complete_stage`: `agentContract.ts:94`.
- Aprovação do plano pulada dentro do ciclo: `packages/kanban-contract/src/cardState.ts:103` e `:124` (opção `cycle` declarada na linha 36).
- Tela do ciclo com andamento, decisões e atividade: `CycleDetailClient.tsx`, `CycleProgressTable.tsx`, `CycleDecisions.tsx`, `CycleActivity.tsx`.
- Parar o ciclo: `cycles/[cycleId]/stop/route.ts` e `StopCycleDialog.tsx`.

O `/test` fechou 17 de 18 critérios; o que faltou é o selo ausente no card pendente do ciclo (🟡, achado A16 do `specs/reference/AUDIT.md`).

Fatia 2, ausente no código: pausar e retomar (`CYCLE_STATUSES` não tem estado de pausa), "Mudar" e "Concordo" nas decisões, pendências de infraestrutura na tela do ciclo e o aviso de spec dependente (`depends_on`). Pendências da fatia 1: o card pendente de um ciclo `running` fica em Tarefas sem o selo "Ciclo" até a etapa dele disparar, e ninguém mediu o que o ciclo faz se a pessoa arrastar esse card para fora; com `onFailure: stop` e duas specs ao mesmo tempo, o próximo ciclo da fila começa antes de a spec viva terminar a etapa (decisão Q6 do plano).

## Entrega

Arquivada em 2026-12-04, a pedido do usuário, com o corte dividido: a fatia 1 fica aqui como entregue e a fatia 2
virou a spec [`cycle-controls`](../../../specs/features/cycle-controls.md). Sem a divisão, a spec seguia
`in-progress`, e o board a mostrava em "Não prontas" sem nenhuma ação: ela é anterior ao board e nunca virou card.

Reconferido no código de `main` em `94839a8`:

- Opções e fila: `CYCLE_UNTIL`, `CYCLE_ON_FAILURE`, `CYCLE_CONCURRENCY` e `cycleOptionsSchema`
  (`packages/kanban-contract/src/cycle.ts:34-43`), estado `queued` (`cycle.ts:8-13`) e `advanceCycle` (`cycle.ts:169`).
- Etapas com `--cycle` (`apps/runner/src/session.ts:38`) e `ask` recusado com `AGENT_ASK_IN_CYCLE`
  (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:142`).
- `decisions` no `complete_stage`: `packages/kanban-contract/src/agentContract.ts:94`.
- Aprovação do plano pulada no ciclo: `packages/kanban-contract/src/cardState.ts:103` e `:124`.
- Tela do ciclo (`CycleDetailClient.tsx`, `CycleProgressTable.tsx`, `CycleDecisions.tsx`, `CycleDecisionTabs.tsx`,
  `CycleActivity.tsx`) e parar (`cycles/[cycleId]/stop/route.ts`, `StopCycleDialog.tsx`).
- PR em rascunho: `draft` em `apps/api/(shared)/lib/pull-request/pull-request-actions.ts:61`.

O `/test` da PR #12 fechou 17 de 18 critérios. O que faltou, o selo "Ciclo" no card pendente, chegou a `main` pela
PR #39 (`cardCycleMark.ts`); esta rodada não mediu o selo de novo.

Ausente, e agora na `cycle-controls`: estado de pausa (`CYCLE_STATUSES` sem ele), ação sobre as decisões
(`CycleDecisions.tsx` sem botão), pendências de infraestrutura na tela e aviso de `depends_on` (`cycleCandidates.ts`
não lê dependências). A pergunta sobre `onFailure: stop` com duas specs ao mesmo tempo também foi para lá.
