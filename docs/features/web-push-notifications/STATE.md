---
slug: web-push-notifications
title: Notificação push no celular e com a aba fechada
task: -
spec: web-push-notifications
branch: feat/web-push-notifications
epic: -
updated: 2026-12-02 10:38
---

# Pipeline: notificação push no celular e com a aba fechada

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 10:38 | analyze/plan.md | Coleção `pushSubscription` por pessoa (id = SHA-256 do endpoint) e rotas `GET/POST /push-subscriptions` + `DELETE /push-subscriptions/[id]`; push de `waiting_input`, `stage_failed` e `pr_conflict` em `after()` a partir de `emitBoardNotifications`, só para notificação criada; VAPID e cifra RFC 8291 com `node:crypto`; `public/sw.js` só com `push` e `notificationclick`, `app/manifest.ts` e seção na aba Notificações da conta |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Spec aprovada no board em 2026-12-02; o arquivo da spec passou a `in-progress`.
- Protocolo Web Push com `node:crypto`, sem o pacote `web-push`: decidido pela `cycle-policy.md` (sem dependência nova).
- A spec conta dez tipos de notificação; o código tem onze (`packages/sdk/src/types/notification/notification.ts:1-13`). O corte não muda.
