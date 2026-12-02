---
slug: adicionar-uma-barra-de-pesquisa
title: Busca no board com atalho de teclado
task: -
spec: adicionar-uma-barra-de-pesquisa
branch: feat/adicionar-uma-barra-de-pesquisa
epic: -
updated: 2026-12-02 12:00
---

# Pipeline: busca no board com atalho de teclado

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 10:37 | analyze/plan.md | Busca montada num `layout.tsx` novo em `boards/(pages)/[id]/` (atalho `⌘K`/`Ctrl+K` nas dez telas), campo/lupa na `BoardSectionNav`, `Dialog` + `Command` com filtro próprio sem acento, listas lidas só com o diálogo aberto; só `apps/app` e i18n |
| develop | done    | 2026-12-02 10:47 | develop/handoff.md | Provider, diálogo e gatilho da busca (`⌘K`/`Ctrl+K`), `layout.tsx` em `[id]`, filtro puro sem acento e bloco `search` no i18n; typecheck, `pnpm check` e testes do app passam |
| review  | done    | 2026-12-02 11:29 | review/review.md | Rodada 2: retorno do foco depois do `Esc` correto (compõe com o handler do Radix, guarda elemento removido); nada bloqueante, sem correção; falta teste de foco |
| test    | done    | 2026-12-02 11:57 | test/report.md | Foco volta ao gatilho depois do Esc (medido no browser e em 3 testes novos); 1120 testes do app e `pnpm test` do root passam; 10 telas, claro, escuro e 390 px conferidos |
| observe | done    | 2026-12-02 12:00 | observacao.md   | Busca no board explicada para o time: o que era, o que muda com Ctrl+K e ⌘K, e o aviso para testar o atalho no Firefox |

## Notas

- Análise feita em modo board dentro de um ciclo: as decisões técnicas e as de impacto visível estão em
  "Decisões tomadas sem você" no plano (D1 a D12); nenhuma pergunta ficou aberta.
- Nenhuma mudança em `@repo/kanban-contract`, `@repo/sdk`, `apps/api`, Firestore, `packages/design-system` ou env.
- O plano corrige um fato da spec: a `BoardSectionNav` aparece em sete telas, não em todas. Detalhe do card,
  detalhe do ciclo e novo ciclo ficam só com o atalho (D2).
