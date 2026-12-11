---
id: stage-result-badge
title: Resultado da etapa no card
status: in-progress
value: alto
effort: P
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["packages/kanban-contract/src/agentContract.ts", "apps/api/(shared)/lib/agent-contract/agent-tools.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx"]
feature: stage-result-badge
updated: 2026-12-11
---

# Resultado da etapa no card

> **Resumo**
> - **O quê:** o agente manda no `complete_stage` um resultado curto ("Reprovada · 23/35"), e o card mostra esse
>   resultado como selo no quadro, na lista e no detalhe.
> - **Por quê:** hoje o resultado de uma etapa só aparece no texto do relatório e nos artefatos. Num board com
>   dezenas de cards, quem acompanha abre um por um e lê parágrafos para achar uma nota.
> - **Status:** `in-progress` · valor alto · esforço P · time
> - **Próximo passo:** `/develop stage-result-badge`, com o plano em
>   `docs/features/stage-result-badge/analyze/plan.md`.

## Problema

O idea-lab é um board em que cada etapa dá um veredito e uma nota: a Triagem aprova ou reprova a ideia com uma
nota de 35, a Decisão aprova para virar produto ou reprova. Quem acompanha quer saber, olhando o quadro, quais
ideias passaram e com que nota. Hoje isso está:

- na primeira linha do `summary` do `complete_stage`, que aparece na linha do tempo do card, junto com os outros
  eventos;
- no `summary` de cada artefato, na aba Artefatos;
- no arquivo da etapa, que é longo.

Nenhum desses aparece no card fechado. Para comparar 15 ideias, a pessoa abre 15 cards. O mesmo vale para um
board de desenvolvimento: "revisão: 2 achados críticos" ou "testes: 3 de 12 critérios falharam" são resultados
que valem um selo.

## O que já existe no repo

- `completeStageInputSchema` (`packages/kanban-contract/src/agentContract.ts:110`): `outcome`, `summary`,
  `decisions`, `infraPending`, `checksReport`. Nenhum campo de resultado curto.
- O tratamento do `complete_stage` em `apps/api/(shared)/lib/agent-contract/agent-tools.ts` (a partir da linha 68)
  grava o evento e passa o `outcome` para o orquestrador.
- O card fechado mostra selos em `CardStatusBadges` (`BoardCardItem.tsx:89`): descarte pendente, vez de quem,
  concluído pelo sync, órfão. A visão Lista (`BoardListView.tsx`) tem colunas próprias.
- O `attach_artifact` já aceita `summary`, mostrado na aba Artefatos agrupada por etapa (spec
  `artifacts-by-stage`, entregue).
- O kit está na versão 6 (`packages/kanban-contract/src/kit.ts:1`); a regra do modo board
  (`kit/.claude/rules/board-mode.md`) diz o que o agente manda em cada ferramenta.

## Proposta — corte de MVP

- [ ] `complete_stage` aceita `result`, opcional: `label` (texto, até 40 caracteres) e `tone` (`positive`,
      `caution`, `negative` ou `neutral`). Sem `result`, nada muda.
- [ ] A API guarda no card o último resultado de cada etapa (etapa, `label`, `tone`, data). Um `complete_stage`
      novo da mesma etapa substitui o anterior; uma etapa sem `result` não apaga o da etapa anterior.
- [ ] O card fechado, no quadro, mostra o resultado mais recente como selo, com a cor do `tone` e o nome da etapa
      no `title`/leitor de tela ("Triagem: Reprovada · 23/35"). Cor nunca é o único sinal: o texto do selo diz o
      resultado.
- [ ] A visão Lista ganha a coluna "Resultado", com o mesmo selo, ordenável pelo `tone`.
- [ ] O detalhe do card mostra, no topo, o último resultado de cada etapa que mandou um, na ordem das colunas.
- [ ] O selo aparece também em Concluído e Descartados: é onde mais se compara ("por que esta morreu?").
- [ ] Kit 7: a regra do modo board documenta o `result` e quando mandar ("um rótulo curto que a pessoa entende sem
      abrir o card"), e o `KIT_VERSION` sobe.

### Fora do corte

- Filtro do quadro por resultado.
- Nota numérica estruturada (`score`, `max`, `min`) e gráfico de notas. O rótulo em texto cobre o caso do
  idea-lab sem o board precisar saber o que é uma nota.
- Resultado mandado pelo `attach_artifact`.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Schema do `result` no `complete_stage`; `KIT_VERSION` 7 |
| `apps/api` | Guarda o último resultado por etapa no card; DTO do card com `stageResults` |
| `packages/sdk` | Tipo `stageResults` no card |
| `apps/app` | Selo no card fechado, coluna na Lista, bloco no detalhe |
| `packages/internationalization` | Rótulo da coluna, texto do leitor de tela |
| `kit/` | Regra do modo board com o campo novo |

## Riscos e trade-offs

- `label` é texto livre vindo do agente: o card mostra como texto puro, cortado em 40 caracteres, sem markdown.
  Conteúdo de card é dado (regra de ouro 16): o rótulo não vira link nem HTML.
- Um repositório com kit antigo não manda `result`, e o card fica como hoje. Nada quebra.
- Cards já existentes não ganham selo até a próxima etapa rodar. Reconstruir a partir dos `summary` antigos não
  vale o custo.

## Sinais de pronto

- No board do idea-lab, o quadro mostra "Reprovada · 23/35" no card de uma ideia reprovada na Triagem e "Aprovada
  com ajuste · 25/35" no de uma que passou com outra versão, sem abrir nenhum card.
- A Lista ordenada por resultado separa as aprovadas das reprovadas.

## Perguntas em aberto

- O selo mostra só o resultado mais recente ou o de cada etapa? — **recomendação:** no card fechado, só o mais
  recente; no detalhe, todos.
- Quantas cores? — **recomendação:** as quatro do `tone`, com os tokens de estado que o design system já tem.
