---
slug: chat-webhook-notifications
title: Avisos do board num webhook do Discord
task: -
spec: chat-webhook-notifications
branch: feat/chat-webhook-notifications
epic: -
updated: 2026-12-23 04:17
---

# Pipeline: avisos do board num webhook do Discord

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-23 02:15 | analyze/plan.md | Coleção `chatWebhook` com a URL cifrada, registro de envio em `chatWebhookDelivery` gravado antes do `POST`, segundo canal em `emitBoardNotifications`, quatro rotas com `configure` e seção "Discord" na Configuração |
| develop | done    | 2026-12-23 02:45 | develop/handoff.md | Coleções `chatWebhook` e `chatWebhookDelivery`, envio em `emitBoardNotifications`, quatro rotas, seção Discord e docs; lint, typecheck e testes verdes, sem smoke com a app no ar |
| review  | done    | 2026-12-23 02:50 | review/review.md | Nenhum bloqueante; corrigidos o foco do diálogo de remover, a sobreposição entre teste, salvar e remover e a quebra de menção no texto final; check, typecheck e apiErrors verdes |
| test    | done    | 2026-12-23 04:15 | test/report.md  | Sem defeito que reprove; `pnpm test` verde, fluxo percorrido com a app no ar e Discord interceptado; envio real não verificado |
| observe | done    | 2026-12-23 04:17 | observacao.md | Observação de negócio para o card: o que era, o que muda com o canal do Discord e duas pendências (variáveis e expiração no produto; envio real a conferir) |

## Notas

- Análise feita dentro de um ciclo do board, sem perguntas. As 19 decisões estão no fim do plano, cada uma com a regra usada.
- A documentação do Discord não foi lida, porque a sessão não tinha acesso à web. O plano lista cada hipótese e o que acontece se ela estiver errada; a conferência com um webhook real fica como pendência externa.
- Pendências de infra: TTL de `chatWebhookDelivery.expiresAt`, `CREDENTIALS_ENCRYPTION_KEY` e `NEXT_PUBLIC_APP_URL` na API de produção.
