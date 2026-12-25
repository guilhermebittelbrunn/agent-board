---
id: board-health-view
title: Cards parados e saúde do board numa lista só
status: done
value: baixo
effort: P
audience: time
phase: 3
area: [apps/app, packages/kanban-contract]
depends_on: []
contends_on: []
feature: board-health-view
updated: 2026-12-23
---

# Cards parados e saúde do board numa lista só

> **Resumo**
> - **O quê:** A tela de métricas ganha a lista de cards sem movimento há mais de N dias, agrupada por estado.
> - **Por quê:** Card esquecido em Aguardando PR ou com falha antiga some no meio do quadro e só aparece quando alguém procura.
> - **Status:** `done` · valor baixo · esforço P · time
> - **Próximo passo:** nenhum; entregue na branch `feat/board-health-view`

## Problema

As métricas de fluxo contam entregas e tempos por período, mas não olham o que está parado agora.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FlowMetricsSummary.tsx` — resumo por período.
- `packages/kanban-contract/src/flowMetrics.ts:408` — `computeFlowMetrics` agrega runs, eventos e cards entregues, não cards parados.
- **Lacuna:** nenhuma visão do que está parado hoje.

## Referências

- [`docs/features/flow-metrics`](../flow-metrics/spec.md) — escopo das métricas de fluxo.

## Proposta — corte de MVP

- [x] Lista dos cards parados há 3 dias ou mais (valor configurável na tela).
- [x] Agrupar por estado com atalho para abrir o card.
- [x] Sem notificação: só leitura.

### Fora do corte

- Lembrete ativo (a proposta `waiting-card-reminder` foi descartada numa descoberta).
- Fechar card parado automaticamente.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `stalledCards(cards, now, days)`. |
| `packages/sdk` | nenhum |
| `apps/api` | nenhuma |
| `apps/app` | seção na página de métricas. |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Toca no assunto de `waiting-card-reminder`, descartada; aqui é visão passiva, sem aviso.

## Sinais de pronto

- Card sem evento há 3 dias aparece na lista.

## Perguntas em aberto

- Limite padrão em dias — **recomendação:** 3.
