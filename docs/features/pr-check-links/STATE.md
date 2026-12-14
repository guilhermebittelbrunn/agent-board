---
slug: pr-check-links
title: Link de cada check da PR no card
task: -
spec: pr-check-links
branch: feat/pr-check-links
epic: -
updated: 2026-12-14 14:27
---

# Pipeline — Link de cada check da PR no card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-14 14:27 | analyze/plan.md | `url` opcional em `PullRequestCheck` (só `https`); status usa `target_url`, suíte usa o `html_url` do run que falhou (ou o primeiro), lido de `check-runs` só quando as suítes mudam; link no painel da PR e no relatório de não corrigíveis |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise rodada dentro de um ciclo: as 13 decisões adotadas sem pergunta estão em "Decisões tomadas sem você"
  do plano, com a regra usada.
- A segunda fatia da spec (link de preview do deploy) ficou fora e vira spec separada.
