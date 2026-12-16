---
slug: ask-reply-from-notification
title: Aceitar a recomendação do agente direto da notificação
task: -
spec: ask-reply-from-notification
branch: feat/ask-reply-from-notification
epic: -
updated: 2026-12-16 08:59
---

# Pipeline: aceitar a recomendação do agente direto da notificação

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 08:59 | analyze/plan.md | Regra `canReplyFromNotification`/`recommendedReplyOf` no contrato; token `kbp_` de uso único (coleção `pushReplyToken`, hash, 24 h, consumo transacional); `POST /push-replies` com `resolveBoardAccess("answer")` e o helper `answerCardQuestions` extraído da rota `answers`; `sw.js` com `actions` chamando `/api/push-replies` do próprio app, que repassa pelo SDK |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As decisões estão na seção 13 do plano, cada
  uma com a regra usada.
- Desvio da tabela de impacto da spec: o SDK ganha a action `pushReply.accept`, porque o service worker não
  conhece a URL da API e chama um route handler na própria origem (decisão D3).
- Infra: política de TTL de `pushReplyToken.expiresAt` em `firestore.indexes.json`, a publicar com
  `firebase deploy --only firestore:indexes`. Nenhuma variável de ambiente nova.
