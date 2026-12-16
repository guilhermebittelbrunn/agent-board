---
slug: melhora-na-visualizacao-dos-cards
title: Melhora na visualização dos cards
task: -
spec: melhora-na-visualizacao-dos-cards
branch: feat/melhora-na-visualizacao-dos-cards
epic: -
updated: 2026-12-16 16:08
---

# Pipeline — Melhora na visualização dos cards

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 16:08 | analyze/plan.md | Capa de 120 px no Kanban e nenhuma na Lista; API grava a capa só se o card não tiver uma; setas ↑/↓ no detalhe pela ordem de `groupCardsByColumn`; celular abre em página sem seletor; seletor reabre o detalhe via `openOverPage` no provider e `location.replace` |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise rodada dentro de um ciclo: as 17 decisões adotadas sem pergunta estão em "Decisões tomadas sem você"
  do plano, com a regra usada.
- A correção do seletor de modo entrou também nos detalhes de ciclo e descoberta, porque o defeito está no
  componente compartilhado.
