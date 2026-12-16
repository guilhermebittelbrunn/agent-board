---
id: delivery-notes
title: "Notas da entrega: o que o board entregou no período, pronto para copiar"
status: in-progress
value: médio
effort: P
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: [packages/kanban-contract/src/flowMetrics.ts]
feature: delivery-notes
updated: 2026-12-16
---

# Notas da entrega: o que o board entregou no período, pronto para copiar

> **Resumo**
> - **O quê:** a página de Métricas ganha a lista dos cards concluídos no período (título, PR, data do merge e a observação de negócio, quando houver) e um botão "Copiar como markdown".
> - **Por quê:** o board sabe o que foi entregue, mas para contar isso a alguém a pessoa abre card por card ou monta a lista à mão a partir das PRs.
> - **Status:** `in-progress` · valor médio · esforço P · time
> - **Próximo passo:** `/develop` (plano em `docs/features/delivery-notes/analyze/plan.md`)

## Problema

Ao fim da semana, quem usa o board quer responder "o que saiu?": para uma nota de versão, para o time, para o registro do gate do roadmap. As Métricas mostram "6 concluídos" e param aí. As release notes do GitHub listam títulos de PR, que no fluxo do board seguem o formato `type(project): ...` e não dizem o que muda para quem usa. A observação de negócio que o `/observe` escreve por card responde exatamente isso, mas fica espalhada nos cards.

## O que já existe no repo

- `packages/kanban-contract/src/flowMetrics.ts:133` — `FlowMetricsDoneCard` guarda só datas; `FlowMetrics.done` é uma contagem.
- `apps/app/.../boards/(pages)/[id]/metrics/BoardMetricsClient.tsx` — a página de Métricas, com o seletor de período (semana ou mês).
- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:293` — o merge registra número da PR e quem mergeou.
- `.claude/commands/observe.md` — a observação de negócio, por card.
- **Lacuna:** nenhuma tela lista o que foi entregue nem exporta a lista.

## Referências

- Release notes automáticas do GitHub: PRs mergeadas, contribuidores e link do changelog, agrupáveis por label. [GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes). Consultado em 2026-12-15.
- `flow-metrics` (entregue) e o G4 em `docs/board/ROADMAP.md`.

## Proposta — corte de MVP

- [ ] A resposta das Métricas traz a lista dos cards concluídos no período: título, slug, número e link da PR, data do merge e o resumo da observação de negócio, quando o card tiver uma.
- [ ] A página de Métricas mostra essa lista abaixo dos números, na ordem do merge, com link para cada card.
- [ ] "Copiar como markdown" copia a lista no formato `- **Título** (#PR): observação`, com o período no cabeçalho.
- [ ] Cards concluídos pela sincronização do backlog (sem PR) aparecem sem link de PR.

### Fora do corte

- Publicar no GitHub Releases ou criar tag: o board não cria release.
- Agrupar por tipo ou área; a lista em ordem de merge basta para o primeiro uso.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | tipo do card entregue na resposta das métricas; formatação do markdown |
| `packages/sdk` | campo novo no DTO de métricas |
| `apps/api` | a consulta das métricas devolve os campos do card concluído, dentro do teto de leitura atual |
| `apps/app` | lista e botão de copiar na página de Métricas; textos no dicionário |
| Infra/env | nenhuma |

## Riscos e trade-offs

- A consulta das métricas tem teto de leitura (`truncated`); a lista herda o teto e precisa avisar quando foi cortada.
- Card sem `/observe` fica só com o título; vale como incentivo, não como bloqueio.

## Sinais de pronto

- Na semana com três cards mergeados, a página lista os três com PR e observação, e o markdown colado num editor sai legível.

## Perguntas em aberto

- Sem observação, usar o resumo do relatório do `/test`? — **recomendação:** não; título e PR bastam, e o texto do teste não é para leitor de negócio.
