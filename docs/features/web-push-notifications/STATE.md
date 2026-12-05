---
slug: web-push-notifications
title: Notificação push no celular e com a aba fechada
task: -
spec: web-push-notifications
branch: feat/web-push-notifications
epic: -
updated: 2026-12-02 12:17
---

# Pipeline: notificação push no celular e com a aba fechada

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 10:38 | analyze/plan.md | Coleção `pushSubscription` por pessoa (id = SHA-256 do endpoint) e rotas `GET/POST /push-subscriptions` + `DELETE /push-subscriptions/[id]`; push de `waiting_input`, `stage_failed` e `pr_conflict` em `after()` a partir de `emitBoardNotifications`, só para notificação criada; VAPID e cifra RFC 8291 com `node:crypto`; `public/sw.js` só com `push` e `notificationclick`, `app/manifest.ts` e seção na aba Notificações da conta |
| develop | done    | 2026-12-02 11:38 | develop/handoff.md | Contrato no SDK, protocolo Web Push com `node:crypto` (vetor da RFC 8291 reproduzido), rotas `/push-subscriptions`, envio em `after()` a partir de `emitBoardNotifications`, `sw.js`, manifesto e seção na aba Notificações; 4 `apiErrors` |
| review  | done    | 2026-12-02 11:49 | review/review.md | Sem bloqueante; corrigidos o clique do worker em aba sem controle (`openWindow` quando `navigate()` rejeita), o import de `node:crypto` no boot do Edge, redirect no envio e o botão destrutivo da remoção; gates estáticos ok |
| test    | done    | 2026-12-02 12:15 | test/report.md | Suítes api 1816, app 1112, i18n 33, emulador 175 passam; item a item do review medido no emulador (rotas, 503, `[push] sent gone=1` em `after()`, claro/escuro/375 px); 🟡 aviso Edge de `node:crypto` no build persiste; aparelho real fica 🔒 |
| observe | done    | 2026-12-02 12:17 | observacao.md   | Resumo de 3 parágrafos para QA/PO/CTO: push com a aba fechada e toque abre o card na pergunta; pendências: `WEB_PUSH_VAPID_PRIVATE_KEY` na Vercel e teste em aparelho real |

## Notas

- Spec aprovada no board em 2026-12-02; o arquivo da spec passou a `in-progress`.
- Protocolo Web Push com `node:crypto`, sem o pacote `web-push`: decidido pela `cycle-policy.md` (sem dependência nova).
- A spec conta dez tipos de notificação; o código tem onze (`packages/sdk/src/types/notification/notification.ts:1-13`). O corte não muda.
