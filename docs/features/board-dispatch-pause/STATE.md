---
slug: board-dispatch-pause
title: Pausar todos os disparos do board com um botão
task: -
spec: board-dispatch-pause
branch: feat/board-dispatch-pause
epic: -
updated: 2026-12-03 11:20
---

# Pipeline: pausar todos os disparos do board com um botão

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 10:18 | analyze/plan.md | `board.dispatchPause` (quem e quando) lido no `pick` da transação de `promote`; rotas `POST /boards/:id/pause` e `/resume` para `operator`+; parada em lote com `stopRun`; um disparo por card para comentários acumulados; faixa, botão com confirmação e selo "Board pausado" |
| develop | done    | 2026-12-03 10:42 | develop/handoff.md | Pausa de disparos implementada de contrato a i18n e docs; typecheck, `pnpm check` e testes verdes; caso de emulador escrito e não rodado (JDK 17) |
| review  | done    | 2026-12-03 10:52 | review/review.md | Sem bloqueante; pausa lida na transação de `promote`, guard `operator`+ e idempotência confirmados por leitura; copy no singular corrigida; merge com `main` pendente (conflito no `BoardClient`) |
| test    | done    | 2026-12-03 11:20 | test/criterios-aceite.md | Suíte e emulador (JDK 21) verdes, tela percorrida em claro/escuro/390 px, 403/400/413 medidos pela rede; ciclo, webhook de PR e operador com permissão `read` ficaram 🔒; merge com `main` pendente |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, sem perguntas: as 14 decisões técnicas estão na seção 12 do plano.
- A `usage-limit-pause` já está em `main` (PR #36) e nesta branch; não há código a conciliar, só nomes, que não colidem.
