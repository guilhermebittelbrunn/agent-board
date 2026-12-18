---
slug: board-repo-setup
title: Preparar o repositório pelo board na criação do board
task: -
spec: board-repo-setup
branch: feat/board-repo-setup
epic: -
updated: 2026-12-18 13:27
---

# Pipeline: Preparar o repositório pelo board na criação do board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-17 20:01 | analyze/plan.md | Wizard de três passos: link + instalação do App (JWT), preset do ai-tooling com formulário e preview, PR de preparo na `chore/agent-board-setup` pela Git Database API com as 25 skills, checagem de referências em TS, adaptação por run `setup` no runner; card único em quatro fatias sequenciais; maintain prepara, admin cria |
| develop | done    | 2026-12-18 09:00 | develop/handoff.md | Retrabalho: timer do "Seguir sem adaptar" e aviso "admin precisa criar" para maintain com passo 3; faltam só a varredura por relógio e polimentos visuais |
| review  | done    | 2026-12-18 13:05 | review/review.md | Terceira revisão, aprovada: o timer reagenda até o relógio de parede alcançar o prazo; a revisão impediu o reagendamento sem fim com prazo inválido; segue em aberto o passo 3 para admin |
| test    | done    | 2026-12-18 13:25 | test/report.md | Terceira rodada aprovada: o aviso e "Seguir sem adaptar" aparecem sozinhos 20 ms depois do prazo (medido no navegador); 2 testes de timer novos; app 2018, api 2695 passando |
| observe | done    | 2026-12-18 13:27 | observacao.md | Resumo final: o wizard prepara o repositório com o pipeline e as skills; quem é só manutenção recebe um link para o admin criar o board |

## Notas

- O preset foi lido de verdade na tag `generic/v1.0.0`. As skills de terceiros somam 695 arquivos e 15,4 MB, 68
  deles binários. Por isso o plano baixa cada arquivo do `raw.githubusercontent.com` em vez do tarball do
  `codeload` (o repositório do `impeccable` tem cerca de 1 GB).
- As duas perguntas de escopo foram respondidas no card em 2026-12-17: card único (não épico) e "maintain prepara
  e faz o merge, admin cria o board". O plano foi ajustado nas seções 0, 5, 6, 7, 8, 9, 10.8, 10.9, 12 e 13.
- O `/develop` segue as fatias 1 → 2 → 3 → 4 com gates e commits ao fim de cada uma. Se a etapa encostar no limite
  de turnos, encerra com `failed` dizendo a fatia que faltou, e o redisparo continua dali.
