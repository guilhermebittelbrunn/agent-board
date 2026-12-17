---
slug: ask-reply-from-notification
title: Aceitar a recomendação do agente direto da notificação
task: -
spec: ask-reply-from-notification
branch: feat/ask-reply-from-notification
epic: -
updated: 2026-12-16 09:54
---

# Pipeline: aceitar a recomendação do agente direto da notificação

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 08:59 | analyze/plan.md | Regra `canReplyFromNotification`/`recommendedReplyOf` no contrato; token `kbp_` de uso único (coleção `pushReplyToken`, hash, 24 h, consumo transacional); `POST /push-replies` com `resolveBoardAccess("answer")` e o helper `answerCardQuestions` extraído da rota `answers`; `sw.js` com `actions` chamando `/api/push-replies` do próprio app, que repassa pelo SDK |
| develop | done    | 2026-12-16 09:25 | develop/handoff.md | Contrato, SDK, helper `answerCardQuestions`, token `kbp_` com `POST /push-replies`, `reply` no push, route handler e `sw.js`, i18n e TTL; typecheck, `pnpm check` e Vitest verdes; teste de emulador escrito e não rodado (JDK 17) |
| review  | done | 2026-12-16 09:40 | review/review.md | Sem bloqueante e sem correção de código; token com hash, consumo transacional, 24 h no servidor e papel efetivo re-resolvido conferidos por leitura; um 🟡 de limite de taxa compartilhado pelo relay do app (depende do Arcjet em produção); typecheck 5/5, `pnpm check` e `apiErrorCodes` verdes |
| test    | done    | 2026-12-16 09:51 | test/report.md  | Suíte inteira verde, inclusive emulador (JDK 21, 19 arquivos/207 testes); 2 testes novos (action do sw.js × contrato; Timestamp e hash no Firestore); clique real em notificação nativa 🔒 manual |
| observe | done    | 2026-12-16 09:54 | observacao.md   | Aviso de notificação com a pergunta, a opção recomendada e o botão "Aceitar recomendação"; deploy com TTL, `NEXT_PUBLIC_API_URL` e `ARCJET_KEY` como pendências |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As decisões estão na seção 13 do plano, cada
  uma com a regra usada.
- Desvio da tabela de impacto da spec: o SDK ganha a action `pushReply.accept`, porque o service worker não
  conhece a URL da API e chama um route handler na própria origem (decisão D3).
- Infra: política de TTL de `pushReplyToken.expiresAt` em `firestore.indexes.json`, a publicar com
  `firebase deploy --only firestore:indexes`. Nenhuma variável de ambiente nova.
