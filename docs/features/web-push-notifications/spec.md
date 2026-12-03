---
id: web-push-notifications
title: Notificação push no celular e com a aba fechada
status: done
value: médio
effort: M
audience: time
phase: 3
area: [packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/board-notifications.ts", apps/app/shared/lib/browserNotifications.ts]
feature: web-push-notifications
updated: 2026-12-03
---

# Notificação push no celular e com a aba fechada

> **Resumo**
> - **O quê:** as notificações que o board já gera (pergunta esperando, etapa falhou, PR aberta) chegam como push do navegador mesmo com a aba fechada, inclusive no celular com o board adicionado à tela inicial.
> - **Por quê:** a pergunta de um agente só destrava o card quando alguém vê. Hoje o aviso depende de uma aba aberta no notebook, justamente o que o G3 e o G4 tiram da equação.
> - **Status:** `done` em 2026-12-03 · valor médio · esforço M · time. Entregue pela PR #34 (merge `998fa9e`, 2026-12-02).
> - **Próximo passo:** nenhum nesta spec. Antes de valer em produção: `WEB_PUSH_VAPID_PRIVATE_KEY` e `WEB_PUSH_SUBJECT` na Vercel da API e o teste em aparelho real (`docs/PRE-PRODUCTION.md`).

## Problema

Quando uma etapa pergunta (`waiting_input`) ou falha de vez, o card para até alguém responder ou rodar de
novo. A central de notificações existe, mas só funciona com o app aberto: o sino consulta a contagem a cada
60 s e a notificação do sistema usa a Notification API da própria aba. Com a aba fechada ou o celular no
bolso, nada chega, e o card fica parado até a pessoa abrir o board por conta própria.

O desenho já tem a tela de responder perguntas no celular (`MCard` em
[`SCREENS.md`](../../board/SCREENS.md)); falta o aviso que leva a pessoa até ela.

## O que já existe no repo

- `apps/api/(shared)/lib/board-notifications.ts:44-163` cria notificações para os membros ativos, filtradas
  pela preferência de cada um; `apps/api/(shared)/lib/notifications.ts:8` e `:34` definem TTL de 90 dias e
  deduplicação por `dedupeKey`.
- `packages/sdk/src/types/notification/notification.ts:1-12`: dez tipos, entre eles `waiting_input`,
  `stage_failed`, `pr_conflict` e `cycle_finished`.
- `apps/app/shared/lib/browserNotifications.ts:30-48` mostra notificação do sistema com `new Notification`,
  só enquanto a aba está aberta; `apps/app/shared/lib/notifications.ts:12` consulta a contagem a cada 60 s.
- Opt-in na aba de notificações da conta.
- **Lacuna:** não há service worker, inscrição de push, manifesto de web app nem envio pelo servidor.

## Referências

- [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) (MDN, coletado em 2026-12-01): exige
  service worker ativo, recebe mensagens "whether or not the web app is in the foreground, or even currently
  loaded", disponível nos navegadores desde março de 2023; o endpoint da inscrição deve ficar em segredo.
- [Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
  (WebKit, 2026-12-01): iOS e iPadOS 16.4 aceitam push para web app na tela inicial, com manifesto em
  `display: standalone` e pedido de permissão vindo de um toque.
- Custo: o envio de Web Push usa os serviços de push dos navegadores, sem conta paga; não confirmado se há
  limite de volume documentado para uso pessoal.

## Proposta — corte de MVP

- [ ] Na aba de notificações da conta, um botão "Receber no celular e com a aba fechada" que inscreve o
  dispositivo; a pessoa vê a lista dos dispositivos inscritos e remove qualquer um.
- [ ] O servidor envia push para os tipos `waiting_input`, `stage_failed` e `pr_conflict`, respeitando as
  preferências que já existem; tocar na notificação abre o card.
- [ ] Manifesto de web app instalável, para o push funcionar no iPhone com o board na tela inicial.
- [ ] Inscrição que o serviço de push recusa como expirada é apagada no envio seguinte.

### Fora do corte

- Os outros sete tipos de notificação: entram por preferência depois que os três primeiros provarem o uso.
- Responder a pergunta direto na notificação (ações do push): a tela do card no celular já existe.
- E-mail ou Slack: o fork tirou e-mail transacional; Slack exige integração por workspace.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum: notificação é da pessoa, não do domínio do board |
| `packages/sdk` | Inscrever, listar e remover dispositivo |
| `apps/api` | Coleção de inscrições por pessoa com `requireSessionApi`; envio no mesmo ponto que cria a notificação |
| `apps/app` | Service worker, manifesto, controles na aba de notificações |
| Infra/env | Par de chaves VAPID nas variáveis da API e do app (`keys.ts`) |

## Riscos e trade-offs

- O service worker muda o cache do app; o `/analyze` precisa garantir que ele só trata push e clique, sem
  interceptar navegação.
- O endpoint da inscrição é uma capacidade secreta (MDN): fica só no servidor, nunca volta ao cliente depois
  de gravado.
- No iPhone, só funciona com o board adicionado à tela inicial; a tela precisa dizer isso.

## Sinais de pronto

- Com o navegador fechado no notebook, uma etapa que chama `ask` gera um push no celular, e o toque abre o
  card na pergunta.
- Remover o dispositivo na conta faz o próximo push não chegar.

## Perguntas em aberto

- Quais tipos entram no MVP? — **recomendação:** `waiting_input`, `stage_failed` e `pr_conflict`, os três que
  param um card até alguém agir.

## Entrega

Conferida em 2026-12-03 pelo `/spec --sync` completo, depois do merge da PR #34 (`998fa9e`). Os quatro itens do corte
estão no código:

- Assinar, listar e remover aparelhos na conta: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountPushDevices.tsx:68-80`
  e `PushDeviceList.tsx:83-128`; SDK em `packages/sdk/src/actions/pushSubscription/action.ts:9`; rotas
  `apps/api/app/(routes)/push-subscriptions/route.ts:19` e `:36` e `[id]/route.ts:10`, com `requireSessionApi`.
- Push de `waiting_input`, `stage_failed` e `pr_conflict` respeitando as preferências: `packages/sdk/src/types/notification/push.ts:4-8`,
  `apps/api/(shared)/lib/board-notifications.ts:133-136` e `:148-153`; o toque abre o card (`push-notifications.ts:62-74`,
  `apps/app/public/sw.js:43-59`).
- Manifesto `standalone` em `apps/app/app/manifest.ts:15`, com a dica para a Tela de Início do iPhone.
- Assinatura expirada (404/410) apagada no envio seguinte: `apps/api/(shared)/lib/web-push/web-push-send.ts:6-7`, `:41` e
  `push-notifications.ts:127-138`.

O `/test` passou com 1816 testes na API, 1112 no app e 175 no emulador, e mediu o `[push] sent gone=1` dentro do `after()`.
Ficaram 🔒 o clique numa notificação real, a remoção da assinatura no logout com push real e o aparelho de verdade
(Android Chrome e iPhone), que estão no `docs/PRE-PRODUCTION.md`. 🟡 ainda aberto: o build da API avisa que `node:crypto`
não existe no Edge Runtime, porque o `import()` de `warnOnDisabledWebPush` (`apps/api/instrumentation.ts:95`) fica fora
do bloco `NEXT_RUNTIME === "nodejs"`.

Desvios, todos aceitos no `/review`:

- As chaves VAPID vivem só na API (`apps/api/env.ts:34-36`); a chave pública é derivada no servidor e vai no `GET`. Nada
  entrou no `keys.ts` do app, como a spec previa.
- O protocolo Web Push foi escrito com `node:crypto` (`web-push-crypto.ts`), sem o pacote `web-push`, pela política de
  não adicionar dependência.
- Acima do pedido: teto de 10 aparelhos (`PUSH_SUBSCRIPTION_LIMIT_REACHED`), limpeza das assinaturas feitas com outra
  chave VAPID, remoção da assinatura no logout e aviso no boot quando o push está desligado.
- A spec conta dez tipos de notificação; o código tem onze (`packages/sdk/src/types/notification/notification.ts:1-13`).
