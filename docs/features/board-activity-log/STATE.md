---
slug: board-activity-log
title: Registro de quem fez o quê no board
task: -
spec: board-activity-log
branch: feat/board-activity-log
epic: -
updated: 2026-12-02 17:17
---

# Pipeline: registro de quem fez o quê no board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 15:31 | analyze/plan.md | Evento `action` no `cardEvent` (mover, disparar, rodar de novo, aprovar etapa, parar, aprovar e descartar spec) e coleção `boardActivity` gravada nas rotas de configuração, membros, credenciais, recarga e descarte de spec; `GET /boards/:id/activity` paginado com `manageMembers`; página Atividade com aba só para mantenedor ou acima; `expiresAt` de 180 dias e TTL nas duas coleções |
| develop | done    | 2026-12-02 16:30 | develop/handoff.md | Contrato, SDK, API (gravação nas rotas, repositório, rota `GET activity`, índice e TTL), app (página Atividade, aba, eventos `action` na timeline) e i18n implementados; typecheck, `pnpm check` e testes passam; o que falta medir está em "A verificar no `/test`" |
| review  | done    | 2026-12-02 16:42 | review/review.md | Sem bloqueante; `recordBoardActivity` passou a validar o `detail` com o schema antes de gravar (campo a mais, segredo incluído, não chega ao Firestore), `fetchBoardActivityList` renomeado e JSDoc corrigido; typecheck, `pnpm check` e `apiErrorCodes` passam; nove itens em "Verificar no `/test`" |
| test    | done    | 2026-12-02 17:17 | test/report.md | Suíte verde (app 1155, api 1790, contrato 419, emulador 180); lacunas de teste fechadas; app percorrido em dark, light e 390 px com quatro papéis; 2 desvios 🟡 (evento em outra aba só com run ativa; ordem do "disparou a etapa") e 6 critérios sem prova no app |
| observe | pending | -                | -               | - (opcional)     |

## Notas
- Publicar em produção o índice `boardActivity (boardId, createdAt desc)` e as políticas de TTL em `boardActivity.expiresAt` e `cardEvent.expiresAt` (entra em `docs/PRE-PRODUCTION.md` no `/develop`).
