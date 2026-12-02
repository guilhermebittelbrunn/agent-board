# Handoff do develop: push no celular e com a aba fechada

Plano: `analyze/plan.md`. Branch: `feat/web-push-notifications`. Nada foi commitado.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 SDK | `packages/sdk/src/types/notification/push.ts` (novo), `.../notification/index.ts`, `packages/sdk/src/actions/pushSubscription/action.ts` (novo), `packages/sdk/src/client/index.ts` |
| 10.2 Configuração e protocolo | `apps/api/env.ts`, `apps/api/.env.example`, `apps/api/instrumentation.ts`, `apps/api/(shared)/lib/web-push/{web-push-config,web-push-crypto,web-push-send,push-endpoint,schedule-push}.ts` (novos) |
| 10.3 Persistência | `apps/api/(shared)/mappers/push-subscription.mapper.ts`, `apps/api/(shared)/repositories/push-subscription.repository.ts` (novos) |
| 10.4 Rotas e validação | `apps/api/(shared)/validation/push-subscription.schema.ts`, `apps/api/app/(routes)/push-subscriptions/route.ts`, `.../push-subscriptions/[id]/route.ts` (novos) |
| 10.5 Envio | `apps/api/(shared)/lib/push-notifications.ts` (novo), `apps/api/(shared)/lib/notifications.ts` (`notificationDocumentId`, retorno de `emitNotificationQuietly`), `apps/api/(shared)/lib/board-notifications.ts` (`schedulePush`) |
| 10.6 Worker e manifesto | `apps/app/public/sw.js`, `apps/app/app/manifest.ts` (novos) |
| 10.7 App | `apps/app/shared/lib/webPush.ts`, `shared/lib/queryKeys.ts`, `account/(hooks)/useListPushSubscriptions.ts`, `account/(hooks)/usePushSubscriptionCrud.tsx`, `account/(components)/AccountPushDevices.tsx`, `account/(components)/PushDeviceList.tsx`, `account/(components)/AccountTabs.tsx`, `shared/components/ui/ProfileDropdown.tsx` |
| 10.8 i18n | `packages/internationalization/translations/apps/app/pages/common/account.ts` (bloco `push`), `.../packages/shared/utils.ts` (4 `apiErrors`) |
| 10.9 Docs | `docs/PRE-PRODUCTION.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/SETUP.md`, `apps/api/.env.example` |
| Outros | `packages/shared/utils/helpers/log.ts` (escopo `push`) |

Testes novos (api): `webPushEncryption`, `webPushVapid`, `webPushConfig`, `webPushSend`, `pushNotifications`,
`pushSubscriptionSchema`, `pushSubscriptionMapper`, `pushSubscriptionRepository`, `pushSubscriptionsRoutes`.
Estendidos: `boardNotifications`, `boardNotificationsReadBudget` (com operador `in` em `fakeFirestore.ts`),
`corsOriginBoot` (aviso de boot do push). Testes novos (app): `serviceWorker`, `webPush`,
`usePushSubscriptionCrud`, `accountPushDevices`; `accountTabs` ganhou um stub do componente novo.

## Contrato

- SDK: tipos `PushSubscriptionDTO`, `PushSubscriptionsDTO`, `CreatePushSubscriptionRequest`,
  `PUSH_NOTIFICATION_TYPES`; action `client.pushSubscription.{list,create,delete}`. Só adição.
- Consumidores: `apps/api` (rotas, `push-notifications`) e `apps/app` (hooks e seção da conta).
- `emitNotificationQuietly` agora devolve `"created" | "duplicate" | "failed"` em vez de `void`. Quem já
  chamava ignorava o retorno; só `emitBoardNotifications` usa o valor novo.

## Códigos de erro novos

`WEB_PUSH_NOT_CONFIGURED` (503), `PUSH_ENDPOINT_NOT_ALLOWED` (400), `PUSH_SUBSCRIPTION_LIMIT_REACHED` (409),
`PUSH_SUBSCRIPTION_NOT_FOUND` (404). Os quatro estão em `apiErrors`; `pnpm --filter api test apiErrorCodes` passa.

## Desvios do plano

1. **`process.env` em vez de `@/env` em `push-notifications.ts`.** Com `@/env` importado ali, todo teste que
   carrega `board-notifications` (e os produtores) falhava na validação do ambiente. O módulo lê as três
   variáveis de `process.env` e repassa a `webPushKeys`, igual ao `instrumentation.ts`. As rotas usam `@/env`.
2. **Escopo `push` em `LogScope`** (`packages/shared/utils/helpers/log.ts`). O plano usa `logEvent("push", …)` mas o
   tipo não tinha o escopo.
3. **Dialog de remoção** é o `AlertDialog` do design system, como o plano diz (a revogação de runner usa `Dialog`).
4. **`unsubscribeThisDevice` engole erro** (best effort) em vez de o `ProfileDropdown` e o hook encadearem
   `.catch`. Mesmo efeito pedido pelo plano (falha não impede "Sair"), sem bloco vazio que o Biome recusa.
5. **Efeito do dispositivo local** em `AccountPushDevices`: o id local é relido na montagem e após inscrever
   (`onSuccess`), não a cada mudança da lista, porque a regra `useExhaustiveDependencies` recusa a dependência.
   Remover o dispositivo atual deixa o id local no estado, mas o selo e o botão são derivados da lista.
6. **`schedulePush` chama `task()` sem `.catch`**: o Biome recusa o bloco vazio e `pushNotifications` já nunca
   lança (captura tudo). O contrato está no comentário da função.
7. **Cor do manifesto** `#fbfaf9`: `--background` claro (`oklch(0.985 0.002 85)`) convertido por script.
8. **`public/sw.js`**: o `pnpm check` não pediu `/* global */` nem override no `biome.jsonc`; nada foi mexido.
9. Teste extra não previsto: `pushSubscriptionRepository.test.ts` (fake Firestore) cobre `upsert` (mantém
   `createdAt`), `listByUsers` com `in`, `deleteOwned` e `deleteMany`.

## Decisões tomadas sem você

- Endpoint acima de 2048 caracteres responde `PUSH_ENDPOINT_NOT_ALLOWED` (o critério de aceite junta os dois casos);
  chave com tamanho errado responde `VALIDATION_FAILED`.
- Endpoint com porta explícita é recusado (`:8443`), além do `https:` e da lista de hosts. O plano não citava a porta;
  os serviços de push reais usam 443.
- Chave VAPID de emulador: par gerado uma vez, a privada fixa em `web-push-config.ts` (pública de propósito, só vale
  com `FIRESTORE_EMULATOR_HOST`).

## Pendências e bloqueios

Nenhum bloqueio. Pendências de ambiente (chave VAPID, teste no aparelho, login no iPhone) estão em
`docs/PRE-PRODUCTION.md`, seção "Push no celular".

## Validação (instrumentos)

| Afirmação | Instrumento |
|-----------|-------------|
| Tipos dos workspaces passam | `pnpm turbo run typecheck` → 13 de 13 tasks ok |
| Lint passa | `pnpm check` → "Checked 1195 files", sem erros |
| Corpo cifrado é idêntico ao do Apêndice A da RFC 8291 | `webPushEncryption.test.ts`, caso "reproduces the body of the RFC 8291 example byte for byte" |
| Cada `error.code` novo tem texto | `pnpm --filter api test apiErrorCodes` → 2 testes ok |
| Testes de api e app | ver "Resultado dos testes" abaixo |
| Rotas: 200/201/204/400/404/409/503 e que nada secreto sai | `pushSubscriptionsRoutes.test.ts` (repo e guard mockados), 11 testes |
| `waiting_input` soma uma leitura `pushSubscription?query`; `stage_finished` segue com 4 leituras | `boardNotificationsReadBudget.test.ts` (fake Firestore) |
| Worker só ouve `push` e `notificationclick` | `serviceWorker.test.ts` (`node:vm`) |
| Id do dispositivo no navegador = id da API | `TpvauLvnGJwArrsJIvxJ_kDgBZTEAPPhtdz5ejXHn4U` fixado em `webPush.test.ts` e em `pushSubscriptionMapper.test.ts` |

### Resultado dos testes

`pnpm turbo run lint typecheck test`: api 142 arquivos e 1816 testes ok; sdk 16 ok; app 1106 testes (a execução
completa deixou um teste de `accountPushDevices` falhando por causa da assinatura de `mutate`; corrigido e
rodado de novo isoladamente junto com `accountTabs`: 20 ok). `pnpm check` e `pnpm --filter app typecheck` passam
depois da correção. A suíte completa do app não foi repetida inteira depois do conserto.

## A verificar no `/test`

Nada abaixo foi medido; só testes unitários com mocks passaram.

1. **Seção na tela**: Conta → Notificações em claro, escuro e 375 px; botão, selo, lista e diálogo legíveis, sem
   sobreposição. Instrumento que falta: `agent-browser`.
2. **Inscrever no Chromium do Playwright**: `pushManager.subscribe` deve falhar sem serviço de push; a tela tem de
   mostrar o erro traduzido e soltar o botão. Se inscrever, a lista mostra "Este dispositivo".
3. **Lista e remoção sem navegador**: `POST /push-subscriptions` com `https://fcm.googleapis.com/fcm/send/qa-web-push-<n>` e
   chaves válidas (P-256 gerada no teste, `auth` de 16 bytes); a lista mostra o rótulo; remover pela tela tira o
   item; `GET` não devolve mais. Exige emulador (chave de desenvolvimento liga a seção).
4. **Modo degradado**: API sem emulador e sem chave, ou com `WEB_PUSH_VAPID_PRIVATE_KEY=invalida`: aba igual à de
   antes e `POST` com 503 `WEB_PUSH_NOT_CONFIGURED`.
5. **`GET /sw.js` e `GET /manifest.webmanifest` sem sessão**: 200 e `display: standalone`
   (`curl -i http://localhost:3000/sw.js`). O proxy deixa passar caminho com extensão (lido no plano, não medido).
6. **Worker sem interceptar navegação**: recarregar o board com o worker registrado e ver no DevTools que nenhuma
   requisição passa por ele.
7. **`<link rel="manifest">` em todas as páginas**: o Next injeta o manifesto da rota de metadados; não foi conferido.
8. **"Sair"** cancela a inscrição local e depois encerra a sessão.
9. **Layout do `ProfileDropdown`** com o item "Sair" alterado.
10. Só com aparelho e serviço de push real (fora do alcance do QA local; vai para o `PRE-PRODUCTION.md`): push com a
    aba fechada, toque abrir o card na pergunta, substituição pelo mesmo `tag` com a aba aberta, fluxo no iPhone,
    remoção impedir o próximo push.

## Lacunas de teste conhecidas

- Nenhum teste de emulador: a consulta `userId in [...]` roda só no fake Firestore, e as regras do Firestore não
  foram tocadas. O plano considera que isso basta.
- `schedulePush` com `after()` dentro de um request real não é exercitado: nos testes `after` lança fora de
  request e o ramo de execução imediata é o que roda.
- `PushDeviceList` só é coberto pelo teste de `AccountPushDevices`, sem teste próprio de data formatada.
- Não há teste de que o `ProfileDropdown` chama `unsubscribeThisDevice` antes de `signOut`.
