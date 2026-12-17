---
slug: melhora-na-visualizacao-dos-cards
title: Melhora na visualização dos cards
task: -
spec: melhora-na-visualizacao-dos-cards
branch: feat/melhora-na-visualizacao-dos-cards
epic: -
updated: 2026-12-16 17:24
---

# Pipeline — Melhora na visualização dos cards

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 16:08 | analyze/plan.md | Capa de 120 px no Kanban e nenhuma na Lista; API grava a capa só se o card não tiver uma; setas ↑/↓ no detalhe pela ordem de `groupCardsByColumn`; celular abre em página sem seletor; seletor reabre o detalhe via `openOverPage` no provider e `location.replace` |
| develop | done    | 2026-12-16 16:38 | develop/handoff.md | Capa no Kanban, primeira imagem vira capa, setas na coluna, celular em página e seletor que reabre o detalhe; typecheck, `pnpm check` e testes do app e da API passam, emulador não rodou (JDK 17) |
| review  | done    | 2026-12-16 16:46 | review/review.md | Sem bloqueante; seletor reabre também ao clicar no modo já marcado na página e teste de emulador apaga o board que cria; typecheck e `pnpm check` limpos |
| test    | done    | 2026-12-16 17:22 | test/report.md  | Testes passam (app 1906, api 2475, emulador 206); capa, setas, celular e seletor medidos no navegador; ciclo e descoberta 🔒; `pnpm test` do root cai só pelo Firestore alheio em 8080 |
| observe | done    | 2026-12-16 17:24 | observacao.md   | Capa de 120 px no quadro e nenhuma na lista; primeira imagem vira capa; setas ↑/↓ na coluna no detalhe; celular abre em página sem seletor; seletor reabre o detalhe no modo escolhido |

## Notas

- Análise rodada dentro de um ciclo: as 17 decisões adotadas sem pergunta estão em "Decisões tomadas sem você"
  do plano, com a regra usada.
- A correção do seletor de modo entrou também nos detalhes de ciclo e descoberta, porque o defeito está no
  componente compartilhado.
