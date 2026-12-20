---
id: stage-duration-forecast
title: Previsão de duração da etapa e do ciclo
status: done
value: médio
effort: M
audience: time
phase: 3
area: [apps/app, apps/api, packages/kanban-contract]
depends_on: []
contends_on: []
feature: stage-duration-forecast
updated: 2026-12-20
---

# Previsão de duração da etapa e do ciclo

> **Resumo**
> - **O quê:** O diálogo de disparo e a tela do ciclo mostram quanto cada etapa costuma levar e um prazo estimado de término.
> - **Por quê:** Quem dispara um ciclo de oito specs não sabe se volta em uma hora ou em um dia, e quem espera uma etapa não sabe se ela travou.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** entregue; aguarda o merge de `feat/stage-duration-forecast`

## Problema

As métricas do fluxo já medem a duração de cada run bem-sucedida por etapa, mas o número só aparece no
relatório do período, como média. Ele não chega ao diálogo de disparo nem à tela do ciclo, que é onde a
pessoa decide se dispara agora, se espera ou se vai embora. Sem uma referência, uma etapa de 40 minutos
parece travada para quem não sabe que o normal é 35, e o fim de um ciclo longo fica no chute.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:83` — `runDurationMs` mede cada run, do momento em que o runner a pega até o fim.
- `packages/kanban-contract/src/flowMetrics.ts:223` — o tally por etapa soma e conta as durações das runs com sucesso; `flowMetrics.ts:303` expõe só a média (`averageDurationMs`).
- `apps/api/(shared)/lib/flow-metrics.ts` — a API monta as métricas do período a partir das runs lidas do Firestore.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx` — o diálogo de disparo não mostra duração.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleProgressTable.tsx` — o progresso do ciclo não tem previsão de término.
- **Lacuna:** a duração típica existe como média num relatório, mas não aparece onde a decisão é tomada, e a média sozinha é puxada por uma run anômala.

## Referências

- [`docs/board/ROADMAP.md`](../../board/ROADMAP.md): as métricas servem de prova dos gates.

## Proposta — corte de MVP

- [ ] Mediana e p80 da duração das últimas 20 runs bem-sucedidas de cada etapa do board.
- [ ] Faixa "costuma levar X–Y min" (mediana–p80) no diálogo de disparo da etapa.
- [ ] Prazo estimado do ciclo na tela do ciclo, somando as etapas que faltam a cada spec.
- [ ] Etapa com menos de 5 amostras não mostra faixa, e o ciclo que depende dela não mostra prazo.

### Fora do corte

- Previsão pelo tamanho da spec: exige um sinal de tamanho que o board ainda não guarda.
- Alerta de run mais lenta que o normal: depende de a faixa existir e se mostrar confiável antes.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Regra pura de estimativa (mediana, p80, mínimo de amostras) reaproveitando `runDurationMs`. |
| `packages/sdk` | Campo de estimativa por etapa na resposta que o disparo e o ciclo já consomem. |
| `apps/api` | Calcular sobre as runs recentes de cada etapa, dentro do orçamento de leituras do Firestore. |
| `apps/app` | Faixa no diálogo de disparo e prazo na tela do ciclo, com textos no dicionário. |
| Infra/env | Nenhuma prevista; um índice composto pode surgir conforme a consulta das runs recentes. |

## Riscos e trade-offs

- Poucas amostras enganam. O mínimo de 5 esconde a estimativa até haver histórico.
- Cada consulta de runs recentes custa leituras no Firestore; 20 por etapa, num board com quatro etapas, são até 80 leituras por abertura se nada for reaproveitado.
- O prazo do ciclo soma etapas como se rodassem em sequência; com vários runners em paralelo, ele superestima.
- Retrabalho (`needs_rework`) não entra na soma, então um ciclo com reprovações termina depois do previsto.

## Sinais de pronto

- Teste de unidade da estimativa: mediana e p80 corretos, e nada devolvido com menos de 5 amostras.
- Com histórico suficiente, o diálogo de disparo mostra a faixa; num board novo, a faixa não aparece.
- A tela do ciclo mostra o prazo estimado e esconde quando alguma etapa pendente não tem amostras.

## Perguntas em aberto

- Mediana ou média? **Recomendação:** mediana com p80, aplicada neste corte.
