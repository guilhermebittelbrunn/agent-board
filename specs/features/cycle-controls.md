---
id: cycle-controls
title: Ciclo — pausar, revisar decisões e avisar dependências
status: in-progress
value: alto
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: [cycle-runs]
contends_on: [packages/kanban-contract/src/cycle.ts, packages/kanban-contract/src/cardState.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleDecisions.tsx"]
feature: cycle-controls
updated: 2026-12-05
---

# Ciclo — pausar, revisar decisões e avisar dependências

> **Resumo**
> - **O quê:** pausar e retomar um ciclo, concordar ou mudar cada decisão que o agente tomou sem você, ver as pendências de infraestrutura na tela do ciclo e receber um aviso ao montar um ciclo com spec que depende de outra ainda não mergeada.
> - **Por quê:** o ciclo já roda sozinho, mas a revisão das decisões é só leitura e não dá para segurar um ciclo sem pará-lo de vez.
> - **Status:** `in-progress` · valor alto · esforço M · time. É a fatia 2 da [`cycle-runs`](../../docs/features/cycle-runs/spec.md), separada em spec própria em 2026-12-04.
> - **Próximo passo:** `/develop` (plano em `docs/features/cycle-controls/analyze/plan.md`)

## Problema

A fatia 1 do ciclo leva várias specs da Análise à PR e registra cada decisão tomada sem você. Na manhã
seguinte, porém, a tela do ciclo só mostra essas decisões: se uma estiver errada, o caminho é refazer a etapa
na mão. Também não há meio-termo entre deixar o ciclo andar e pará-lo de vez, e as pendências de
infraestrutura que os agentes anotam não aparecem no ciclo. Quem monta um ciclo com duas specs dependentes
só descobre o problema quando a segunda sai da base sem o código da primeira.

## O que já existe no repo

- `packages/kanban-contract/src/cycle.ts:8-13`: estados do ciclo (`queued`, `running`, `finished`, `stopped`),
  sem pausa.
- `apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/stop/route.ts` e `StopCycleDialog.tsx`: parar o ciclo.
- `CycleDecisions.tsx` e `CycleDecisionTabs.tsx`: lista das decisões e das marcadas para revisão, sem ação.
- `packages/kanban-contract/src/agentContract.ts:94`: `decisions` no `complete_stage`, com a regra usada e a
  marca de produto.
- `cycleCandidates.ts`: monta a lista de specs de Novo ciclo sem ler `depends_on`.
- **Lacuna:** estado de pausa, ação sobre cada decisão, pendências de infraestrutura na tela do ciclo e aviso de
  dependência na escolha das specs.

## Referências

- Spec entregue [`cycle-runs`](../../docs/features/cycle-runs/spec.md): o corte original, com estes quatro itens.
- Telas: [Ciclo em andamento](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleRun) e
  [Novo ciclo](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleStart). Mapa em
  [`docs/board/SCREENS.md`](../../docs/board/SCREENS.md).

## Proposta — corte de MVP

- [ ] Pausar depois da etapa atual: o ciclo termina o que está rodando, não dispara a próxima etapa e mostra o
      estado de pausa. Retomar continua de onde parou.
- [ ] Em cada decisão do ciclo, "Concordo" e "Mudar". "Mudar" recebe a nova resposta e devolve aquela spec à
      etapa da decisão quando o ciclo terminar.
- [ ] Pendências de infraestrutura anotadas pelos agentes aparecem na tela do ciclo, por spec.
- [ ] Em Novo ciclo, aviso quando uma spec escolhida depende de outra que ainda não está em `main`.

### Fora do corte

- Bloquear ou empilhar branches de specs dependentes: o MVP só avisa.
- Reordenar a fila de um ciclo em andamento ou tirar uma spec dele pelo card. A
  [`melhorar-os-elementos-visuais-no`](melhorar-os-elementos-visuais-no.md) cita esse pedido; nenhuma spec o
  cobre ainda.
- Agenda: spec [`cycle-schedule`](cycle-schedule.md).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado de pausa no ciclo; regra de voltar uma spec à etapa de uma decisão mudada |
| `packages/sdk` | Pausar, retomar e responder a uma decisão |
| `apps/api` | Rotas de pausa e de resposta à decisão, com `requireBoardApi`; o orquestrador respeita a pausa ao avançar o ciclo |
| `apps/app` | Botões Pausar e Retomar, "Concordo" e "Mudar" nas decisões, pendências de infraestrutura e aviso em Novo ciclo |
| `packages/internationalization` | Textos novos das telas do ciclo e os `apiErrors` das rotas |

## Riscos e trade-offs

- "Mudar" depois que a spec avançou várias etapas: a volta refaz trabalho que já passou por revisão. A tela
  precisa dizer até que etapa a spec volta antes de confirmar.
- Pendências herdadas da fatia 1, sem medição: o que o ciclo faz quando alguém arrasta para fora do ciclo um card
  ainda pendente.

## Sinais de pronto

- Um ciclo pausado à noite termina a etapa em andamento e não dispara outra até alguém retomar.
- Uma decisão mudada na tela do ciclo faz a spec voltar à etapa certa quando o ciclo termina.

## Perguntas em aberto

- Ciclo parado por falha: com `onFailure: stop` e duas specs ao mesmo tempo, o próximo ciclo da fila começa antes
  de a spec viva terminar a etapa. — **recomendação:** o próximo ciclo espera a spec viva terminar.
- "Mudar" uma decisão com o ciclo ainda rodando: a spec volta na hora ou só no fim? — **recomendação:** no fim, como
  dizia o corte original.
