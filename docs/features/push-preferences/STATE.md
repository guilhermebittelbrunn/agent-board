---
slug: push-preferences
title: Escolher o que chega no celular e em que horário
task: -
spec: push-preferences
branch: feat/push-preferences
epic: -
updated: 2026-12-24 04:53
---

# Pipeline: escolher o que chega no celular e em que horário

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 03:37 | analyze/plan.md | `push` por tipo e `quietHours` dentro de `preferences.notifications`, padrões na leitura, filtro em `emitBoardNotifications` sem leitura extra, texto e link do push pelo `describe.ts` do SDK (igual ao da PR #113), segunda coluna e horário de silêncio na conta |
| develop | done    | 2026-12-24 03:55 | develop/handoff.md | `push` e `quietHours` no SDK, API e aba de notificações; 27/27 tasks de lint, typecheck e test; sem validação visual |
| review  | done    | 2026-12-24 04:27 | review/review.md | sem bloqueante; `PUT /account` relê o perfil antes de juntar e o Início revalida o Fim; 10 itens a medir no `/test` |
| test    | done    | 2026-12-24 04:53 | test/report.md  | aprovado; 26 critérios ok, 1 sem verificação (aparelho real); testes e 25 de e2e passam; 6 testes novos; só achados visuais baixos |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita dentro de um ciclo do board, sem perguntas. As 18 decisões estão na seção 11 do plano, cada uma com a
  regra usada.
- A PR #113 está aberta e cria os mesmos arquivos de texto do sino. A seção 10.3 do plano diz como trazer as cópias
  idênticas e qual conflito esperar.
