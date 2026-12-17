---
slug: board-repo-setup
title: Preparar o repositório pelo board na criação do board
task: -
spec: board-repo-setup
branch: feat/board-repo-setup
epic: -
updated: 2026-12-17 17:38
---

# Pipeline: Preparar o repositório pelo board na criação do board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-17 17:38 | analyze/plan.md | Wizard de três passos: link + instalação do App (JWT), preset do ai-tooling com formulário e preview, PR de preparo na `chore/agent-board-setup` pela Git Database API com as 25 skills, checagem de referências em TS, adaptação por run `setup` no runner; recomendado como épico de quatro fatias |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- O preset foi lido de verdade na tag `generic/v1.0.0`. As skills de terceiros somam 695 arquivos e 15,4 MB, 68
  deles binários. Por isso o plano baixa cada arquivo do `raw.githubusercontent.com` em vez do tarball do
  `codeload` (o repositório do `impeccable` tem cerca de 1 GB).
- Divergência entre spec e código: a spec aceita admin ou maintain, mas hoje só admin cria board
  (`canOwnBoard`). O plano deixa maintain preparar a PR e manda a criação do board para a Pergunta 2.
- Duas perguntas em aberto no plano (épico ou card único; papel para criar o board). Dezoito decisões técnicas
  foram tomadas sem pergunta e estão registradas na seção 12.
