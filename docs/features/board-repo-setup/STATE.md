---
slug: board-repo-setup
title: Preparar o repositório pelo board na criação do board
task: -
spec: board-repo-setup
branch: feat/board-repo-setup
epic: -
updated: 2026-12-17 23:18
---

# Pipeline: Preparar o repositório pelo board na criação do board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-17 20:01 | analyze/plan.md | Wizard de três passos: link + instalação do App (JWT), preset do ai-tooling com formulário e preview, PR de preparo na `chore/agent-board-setup` pela Git Database API com as 25 skills, checagem de referências em TS, adaptação por run `setup` no runner; card único em quatro fatias sequenciais; maintain prepara, admin cria |
| develop | partial | 2026-12-17 22:40 | develop/handoff.md | Fatias 1 a 4 entregues (run `setup` no runner, `setup-tools`, "Seguir sem adaptar"); faltam o passo 3 do wizard e a tela de admin, sem testes das rotas do setup |
| review  | done    | 2026-12-17 22:51 | review/review.md | Aprovado com ressalvas: o wizard volta ao andamento do preparo depois de recarregar; falta o aviso "admin precisa criar" para quem é maintain |
| test    | blocked | 2026-12-17 23:18 | test/report.md | Bloqueado: "Seguir sem adaptar" não aparece sozinho depois de 2 min (sem timer no render) e maintain termina em `BOARD_IMPORT_FORBIDDEN` sem aviso nem passo 3; criação do board depois do merge não verificável no fake |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- O preset foi lido de verdade na tag `generic/v1.0.0`. As skills de terceiros somam 695 arquivos e 15,4 MB, 68
  deles binários. Por isso o plano baixa cada arquivo do `raw.githubusercontent.com` em vez do tarball do
  `codeload` (o repositório do `impeccable` tem cerca de 1 GB).
- As duas perguntas de escopo foram respondidas no card em 2026-12-17: card único (não épico) e "maintain prepara
  e faz o merge, admin cria o board". O plano foi ajustado nas seções 0, 5, 6, 7, 8, 9, 10.8, 10.9, 12 e 13.
- O `/develop` segue as fatias 1 → 2 → 3 → 4 com gates e commits ao fim de cada uma. Se a etapa encostar no limite
  de turnos, encerra com `failed` dizendo a fatia que faltou, e o redisparo continua dali.
