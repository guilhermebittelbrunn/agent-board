---
id: ask-reply-from-notification
title: Aceitar a recomendação do agente direto da notificação
status: done
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: [apps/app/public/sw.js, apps/api/(shared)/lib/board-notifications.ts]
feature: ask-reply-from-notification
updated: 2026-12-16
---

# Aceitar a recomendação do agente direto da notificação

> **Resumo**
> - **O quê:** a notificação de "etapa parou com pergunta" mostra "Aceitar recomendação" quando há uma pergunta só e ela tem opção recomendada; o botão responde e o board redispara a etapa.
> - **Por quê:** boa parte das perguntas é respondida com a recomendação; abrir o board no celular, achar o card e clicar a opção é o que segura o fluxo enquanto a pessoa está fora do computador.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** entregue na branch `feat/ask-reply-from-notification`

## Problema

O G4 do roadmap mede se o backlog anda sem travar. A trava mais comum fora de um ciclo é a pergunta do agente: ele chama `ask`, a etapa fecha como `needs_input` e o card espera. A notificação chega, mas só abre o board. No celular, responder exige carregar o board, abrir o card, ler a pergunta e escolher. Quando a pergunta já vem com a recomendação e a pessoa confia nela, esse caminho é só atrito.

## O que já existe no repo

- `apps/app/public/sw.js:11` — `showNotification` com título, corpo, `tag` e URL; sem `actions`.
- `apps/app/public/sw.js:43` — `notificationclick` só abre ou foca a URL.
- `packages/kanban-contract/src/agentContract.ts:60` — `recommended` é opcional em cada pergunta.
- `apps/api/(shared)/lib/board-notifications.ts:307` — `notifyStageResult` já notifica a etapa que fechou.
- **Lacuna:** a notificação não carrega ação nem a resposta pode ser dada fora do card.

## Referências

- `showNotification` com `actions` e `notificationclick` com `event.action`: [MDN showNotification](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification), [MDN NotificationEvent.action](https://developer.mozilla.org/docs/Web/API/NotificationEvent/action), [web.dev](https://web.dev/articles/push-notifications-notification-behaviour). `showNotification` é Baseline desde março de 2023; o suporte a botões varia por navegador e sistema. Consultado em 2026-12-15.
- `web-push-notifications` (entregue) e `.claude/rules/board-mode.md` §2.

## Proposta — corte de MVP

- [ ] Quando a etapa fecha com `needs_input`, uma pergunta só e `recommended` definido, a notificação traz o rótulo da opção recomendada no corpo e o botão "Aceitar recomendação".
- [ ] O botão chama a API com um token de uso único, ligado ao card, à pergunta e a quem recebeu a notificação, que expira em 24 horas. A API confere o papel efetivo atual da pessoa antes de responder.
- [ ] A resposta entra no card como se fosse dada pela tela (autor, opção, horário) e o board redispara a etapa pelo caminho normal.
- [ ] Pergunta já respondida, token vencido ou papel insuficiente devolvem um erro por código e o service worker abre o card.
- [ ] Sem suporte a botões, a notificação funciona como hoje.

### Fora do corte

- Responder com outra opção ou com texto livre pela notificação.
- Várias perguntas na mesma etapa: abre o card.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | regra de quando a pergunta cabe na notificação; payload do push com a ação |
| `packages/sdk` | nenhum (o service worker chama a rota direto, como já faz com a URL) |
| `apps/api` | rota de resposta por token de uso único; geração do token no envio do push; códigos de erro novos em `apiErrors` |
| `apps/app` | `sw.js` com `actions` e o tratamento do clique; textos do botão no dicionário |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Um token no payload do push vira credencial: precisa ser de uso único, curto e cifrado em trânsito (o Web Push já cifra o payload).
- Responder sem ler a pergunta inteira; o corpo da notificação mostra a pergunta e a opção para reduzir isso.
- O service worker chamando a API fora do SDK é uma exceção à regra de ouro 1; ela precisa ficar explícita no plano.

## Sinais de pronto

- Num Chrome desktop, a notificação de uma pergunta com recomendação mostra o botão; clicar responde e a etapa volta a rodar sem abrir o board.
- Clicar duas vezes não gera duas execuções.

## Perguntas em aberto

- Mostrar o botão também dentro de ciclo? — **recomendação:** não se aplica; dentro do ciclo o agente não pergunta.
