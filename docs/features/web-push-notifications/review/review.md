# Revisão: push no celular e com a aba fechada

Escopo: `git diff origin/main...HEAD` na branch `feat/web-push-notifications` (59 arquivos em `packages/sdk`,
`apps/api`, `apps/app`, `packages/internationalization`, `packages/shared`, `docs` e `specs`), lido a partir do
`develop/handoff.md`. Revisão por leitura de código e gates estáticos; nada foi executado no navegador.

## Branch

- Nome: `feat/web-push-notifications`, reutilizada. O board nomeou a branch pelo `branchPattern: feat/{slug}`
  e, no modo board, o revisor não renomeia nem cria outra.
- Base: `origin/main`, já mesclada na branch antes da revisão, sem conflito.
- Regex do `git-commits.md`: passou (`branch OK: feat/web-push-notifications`). É a forma sem `project`, que
  o padrão aceita para mudança em vários apps.

## Achados

| Severidade | Arquivo:linha | Problema | Ação |
|------------|---------------|----------|------|
| 🟡 | `apps/app/public/sw.js:28-40` | `openOrFocus` chamava `WindowClient.navigate()` em qualquer janela do painel, inclusive nas que o worker não controla (`includeUncontrolled: true`). Pela especificação, `navigate()` rejeita nesse caso. Como o worker não chama `clients.claim()`, a aba em que a pessoa ativou o push continua sem controle até recarregar, e o toque na notificação não fazia nada nela. | Corrigido: se `navigate()` rejeitar, abre uma janela nova com `openWindow`. |
| 🟡 | `apps/api/instrumentation.ts:94-97` | `instrumentation.ts` importava de forma estática `web-push-config.ts`, que importa `node:crypto`. O próprio repositório registra (`instrumentation-node.ts`) que esse arquivo também é empacotado para o Edge runtime, onde `node:crypto` não existe. Era o único import estático do arquivo que puxava um módulo do Node. | Corrigido: `warnOnDisabledWebPush` passou a importar o módulo sob demanda, dentro de `prepareServer`, que só roda com `NEXT_RUNTIME === "nodejs"`. |
| 🟢 | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/PushDeviceList.tsx:129` | A confirmação de remover dispositivo usava o `AlertDialogAction` padrão. O `apps/app/CLAUDE.md` pede `variant="destructive"` em confirmação destrutiva, como em `RevokeRunnerDialog.tsx:64`. | Corrigido. |
| 🟢 | `apps/api/(shared)/lib/web-push/web-push-send.ts:33` | O `fetch` para o serviço de push seguia redirecionamentos. A allowlist de hosts vale para o endpoint gravado, não para o destino de um redirect. | Corrigido: `redirect: "error"`; um redirect vira `failed`, como qualquer outra recusa. |
| 🟢 | `apps/api/(shared)/lib/web-push/web-push-send.ts:35-41` | O corpo da resposta do serviço de push nunca é lido nem cancelado. No `undici`, isso segura a conexão até a coleta de lixo. Com poucos envios por evento, o custo é baixo. | Aberto, sem correção. Sugestão: `await response.body?.cancel()` antes de devolver. |
| 🟢 | `apps/api/env.ts:36` | `WEB_PUSH_SUBJECT` é `z.string()` sem conferir o prefixo `mailto:` ou `https:`. Um `sub` inválido faz o serviço de push recusar o token, e isso só aparece como `failed` no log `push sent`. | Aberto. `push-notifications.ts` lê `process.env` direto, então validar só no `env.ts` não cobriria o envio. |
| 🟢 | `apps/api/(shared)/validation/push-subscription.schema.ts:20-23` | `p256dh` é validado por tamanho (65 bytes) e prefixo `0x04`, não por estar na curva P-256. Uma chave fora da curva é gravada, `computeSecret` lança a cada envio e o resultado é `failed`, nunca `gone`, então o documento não é apagado. Só um cliente forjado manda isso; o navegador não manda. | Aberto. |
| 🟢 | `apps/api/(shared)/lib/push-notifications.ts:52-76` | O corpo do push leva `cardTitle` e `boardName` sem corte. A cifra usa um registro só, com `rs` de 4096 bytes, e o FCM recusa payload acima de 4 KB. Título de card muito longo faria o envio falhar. | Aberto. Risco baixo com os tamanhos atuais. |
| 🟢 | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountPushDevices.tsx:95-101` | O carregamento da lista é um texto ("Carregando dispositivos…"), não um skeleton. | Aberto. É uma seção dentro de uma aba já carregada; o `/test` julga se pula na tela. |

### ✅ Conforme

- Criptografia: `web-push-crypto.ts:41-95` segue a RFC 8291 (`info` = `"WebPush: info\0"` + chave do agente +
  chave do servidor, IKM de 32 bytes com o `auth` como salt, CEK de 16 e nonce de 12 com o salt aleatório,
  delimitador `0x02`, cabeçalho `salt | rs | idlen | keyid`). O teste reproduz o Apêndice A byte a byte.
- VAPID (`web-push-crypto.ts:101-135`): JWT ES256 com assinatura `ieee-p1363` (r||s cru), `aud` = origin do
  endpoint, `exp` de 12 h (abaixo do teto de 24 h da RFC 8292), header `vapid t=…, k=…`.
- SSRF: `push-endpoint.ts` exige `https:`, porta padrão e host da lista (FCM, Mozilla, Apple, Windows). O
  endpoint só é aceito depois dessa checagem e o envio só lê endpoints gravados.
- Ownership: `DELETE /push-subscriptions/[id]` usa `requireSessionApi<RouteIdParamsContext>`,
  `resolveIdFromContext` e `deleteOwned(id, ctx.profile.id)` em transação; id de outra pessoa vira 404.
  `GET` lista só por `ctx.profile.id`.
- Segredos: `PushSubscriptionDTO` não tem endpoint nem chaves; `toPushSubscriptionDTO` monta a resposta por
  whitelist. O cliente só recebe a chave pública VAPID. O log grava o id (SHA-256 do endpoint), nunca o
  endpoint. As regras do Firestore negam tudo por padrão (`firestore.rules:32`), e a coleção nova não ganhou
  regra própria.
- Borda: `parseRequestJson` + `parseCreatePushSubscription` com Zod, constantes nomeadas, erro
  `{ error: { code } }` com `HTTP_STATUS`. Os quatro códigos novos estão em `apiErrors`.
- Persistência: repositório estende `BaseRepository` com o mapper no `super`; `toPersistence` por whitelist;
  datas por `normalizeFirestoreInstant`.
- Envio: só os tipos `waiting_input`, `stage_failed` e `pr_conflict`, só para notificação gravada como
  `created` (nem duplicata nem falha), e a lista de destinatários já sai filtrada pelas preferências em
  `emitBoardNotifications`. Resposta 404 ou 410 apaga a inscrição; chave VAPID trocada também.
  `schedulePush` usa `after()` e não espera o envio.
- Service worker: só `push` e `notificationclick`, sem `fetch`; o clique ignora URL de outra origem. A CSP
  do app já tem `worker-src 'self'` e `manifest-src 'self'` (`packages/security/middleware.ts:86-88`), e o
  proxy deixa passar caminho com extensão (`apps/app/proxy.ts:125-136`).
- App: SDK como única porta (`apiClient.pushSubscription.*`), `useListPushSubscriptions` +
  `fetchPushSubscriptionList` no mesmo arquivo com `useAuthorizedQuery`, erro por
  `handleClientError(new FormattedError(...))`, nenhum texto solto no JSX. O iPhone fora da Tela de Início
  recebe a mensagem `homeScreen`.

## Correções aplicadas

- `apps/app/public/sw.js`: `openOrFocus` tenta `navigate()` e, se rejeitar, cai em `openWindow`. Foca a
  janela que `navigate()` devolve, ou a original quando ele resolve sem cliente. O caso já coberto pelo
  teste (janela controlada é navegada e focada, sem janela nova) continua igual.
- `apps/api/instrumentation.ts`: `warnOnDisabledWebPush` virou `async` e importa `web-push-config` sob
  demanda; `prepareServer` faz `await` nela.
- `apps/api/(shared)/lib/web-push/web-push-send.ts`: `redirect: "error"` no `fetch`.
- `PushDeviceList.tsx`: `variant="destructive"` no `AlertDialogAction`.

## Raio de impacto

- `emitNotificationQuietly` passou de `Promise<void>` para `Promise<"created" | "duplicate" | "failed">`. Os
  outros chamadores ignoram o retorno; só `emitBoardNotifications` usa o valor.
- `emitBoardNotifications` agora agenda `pushNotifications` em toda chamada. Ele é chamado por
  `notifyStageResult`, `notifyPullRequest`, `notifyDiscoveryFinished` e `notifyCycleFinished`. Fora de request
  (script, teste), `after()` lança e a tarefa roda na hora; sem chave VAPID ela sai antes de ler o Firestore.
  Com chave e tipo de push, cada lote soma uma consulta `userId in [...]` por grupo de 30 pessoas.
- `packages/sdk`: só adição (tipos `push.ts`, `PushSubscriptionActions`, `client.pushSubscription`).
- `packages/shared`: escopo `push` no `LogScope`, só adição.
- `apps/api/env.ts`: duas variáveis opcionais; `instrumentation.ts` ganhou um aviso de boot que não derruba
  o processo.
- `ProfileDropdown`: "Sair" cancela a inscrição do navegador antes de `signOut`. `unsubscribeThisDevice` não
  lança, então a saída não depende do push.

## Verificar no `/test`

1. **Build da API com a correção do boot.** `pnpm --filter api build` termina sem erro de módulo do Node no
   Edge, e `pnpm --filter api dev` sem chave nem emulador imprime
   `[push] WEB_PUSH_VAPID_PRIVATE_KEY is not set: push to devices is switched off.`
2. **Clique na notificação com a aba sem controle do worker.** Ative o push numa aba, não recarregue, mande
   um push de teste pelo DevTools (Application → Service Workers → Push) com
   `{"title":"t","body":"b","id":"x","url":"/pt-br/boards"}` e clique: tem de abrir uma janela no caminho.
   Recarregue a aba e repita: agora a própria aba navega e ganha foco.
3. **Seção na tela** (handoff 1): Conta → Notificações em claro, escuro e 375 px; botão, selo, lista e o
   diálogo de remoção, agora com o botão destrutivo.
4. **Inscrição no Chromium do Playwright** (handoff 2): erro traduzido (`subscribeFailed`) e botão liberado
   quando `pushManager.subscribe` falha.
5. **Lista e remoção via API** (handoff 3): `POST /push-subscriptions` com endpoint
   `https://fcm.googleapis.com/fcm/send/qa-web-push-<n>`, P-256 gerada no teste e `auth` de 16 bytes; a tela
   lista o rótulo, remover tira o item e o `GET` não devolve mais. Endpoint `http:`, com porta ou de outro
   host responde 400 `PUSH_ENDPOINT_NOT_ALLOWED`; o DELETE de um id de outra pessoa responde 404.
6. **Modo degradado** (handoff 4): sem emulador e sem chave, ou com `WEB_PUSH_VAPID_PRIVATE_KEY=invalida`, a
   aba fica igual à de antes e o `POST` responde 503 `WEB_PUSH_NOT_CONFIGURED`.
7. **`/sw.js` e `/manifest.webmanifest` sem sessão** (handoff 5): `curl -i http://localhost:3000/sw.js` e
   `/manifest.webmanifest` respondem 200, com `display: standalone` no manifesto.
8. **Worker sem interceptar navegação** (handoff 6): com o worker registrado, recarregar o board e ver no
   DevTools (Network) que nenhuma requisição aparece como servida pelo service worker.
9. **`<link rel="manifest">`** (handoff 7) no HTML de uma página do painel.
10. **"Sair"** (handoff 8 e 9): cancela a inscrição local antes de encerrar a sessão; o menu continua com o
    layout de antes.
11. **Push depois da resposta**: com o emulador (a chave de desenvolvimento liga o envio) e uma inscrição
    falsa de FCM gravada, levar um card a `waiting_input` e conferir no log da API a linha `push sent` com
    `gone: 1` (o FCM devolve 404 para endpoint inventado) e o documento apagado em `pushSubscription`. Isso
    mede `after()` dentro de um request real, que nenhum teste exercita.
12. Só com aparelho e serviço de push real, fora do QA local e já em `docs/PRE-PRODUCTION.md`: push com a aba
    fechada, toque abrir o card, substituição pelo mesmo `tag`, fluxo no iPhone pela Tela de Início e
    remoção impedir o próximo push.

## Lacunas de teste

- Teste de emulador para `userId in [...]` (handoff): **continua aberta**. O plano aceita o fake Firestore.
- `schedulePush` com `after()` dentro de request real (handoff): **continua aberta**; vira o item 11 acima.
- `PushDeviceList` sem teste próprio de data formatada (handoff): **continua aberta**, prioridade baixa.
- `ProfileDropdown` chamar `unsubscribeThisDevice` antes de `signOut` (handoff): **continua aberta**.
- Nova, aberta pela correção do worker: `serviceWorker.test.ts` não cobre `navigate()` rejeitando. Caso a
  incluir: janela do painel com `navigate` que rejeita, e a expectativa de `openWindow` com o caminho e
  nenhum `focus`.
- Nova: `instrumentation.ts` com import sob demanda. Os casos de `corsOriginBoot.test.ts` para o aviso de
  push continuam valendo e devem passar sem mudança; o `/test` confirma rodando a suíte da API.

## Decisões em aberto

Nenhuma que precise do usuário. As quatro correções são técnicas e não mudam o contrato nem o texto da tela.
Os quatro 🟢 abertos ficam como sugestão; nenhum bloqueia a entrega.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm --filter api typecheck` | ok |
| `pnpm --filter app typecheck` | ok |
| `pnpm --filter @repo/sdk typecheck` | ok |
| `pnpm check` | "Checked 1195 files", sem correções |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes ok |

A suíte de testes não foi rodada aqui; é do `/test`.

## Plano de commits

1. `fix(api): load the web push config only on the node boot path`: `apps/api/instrumentation.ts`
2. `fix(api): refuse redirects when sending a web push`: `apps/api/(shared)/lib/web-push/web-push-send.ts`
3. `fix(app): open a new window when the notified tab is not controlled by the worker`: `apps/app/public/sw.js`
4. `style(app): mark the device removal confirmation as destructive`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/PushDeviceList.tsx`
5. `docs(features): web-push-notifications review`: `docs/features/web-push-notifications/review/review.md`,
   `docs/features/web-push-notifications/STATE.md`

Varredura de segredo em `docs/features/web-push-notifications/`: nenhuma chave VAPID, senha, token ou e-mail
real nos artefatos.

## Commits realizados

- `cee835a` fix(api): load the web push config only on the node boot path
- `d6da860` fix(api): refuse redirects when sending a web push
- `b6ec9ef` fix(app): open a new window when the notified tab is not controlled by the worker
- `7bf5a29` style(app): mark the device removal confirmation as destructive
- `docs(features): web-push-notifications review`, com este arquivo e o `STATE.md`

Antes de commitar, o orquestrador rodou `__tests__/serviceWorker.test.ts`, que passou (6 testes) com o
`sw.js` corrigido. Os commits foram enviados para `origin/feat/web-push-notifications` no fim da etapa,
porque no modo board o disparo já autoriza o push.
