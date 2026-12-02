# Plano: notificação push no celular e com a aba fechada

> Spec: [`specs/features/web-push-notifications.md`](../../../../specs/features/web-push-notifications.md) ·
> Branch: `feat/web-push-notifications` · Slug: `web-push-notifications`

## Etapa 1: análise

### 1. Contexto

As notificações que o board já cria para `waiting_input`, `stage_failed` e `pr_conflict` passam a chegar
como push do navegador, inclusive com a aba fechada e no iPhone com o board na Tela de Início. A pessoa
inscreve cada dispositivo na aba de notificações da conta, vê a lista dos inscritos e remove qualquer um.

O problema, a evidência e o corte são da spec e não são rediscutidos aqui. O plano responde como.

#### 1.1 O que já existe e serve

| Peça | Onde | Uso no plano |
|------|------|--------------|
| Criação das notificações do board, filtrada pela preferência de cada membro | `apps/api/(shared)/lib/board-notifications.ts:110-147` (`emitBoardNotifications`) | Ponto único de onde sai o push. Os três tipos do corte passam todos por aqui (`stageResultDrafts` em `:195`, `notifyPullRequest` em `:337`). |
| Deduplicação por `dedupeKey` | `apps/api/(shared)/lib/notifications.ts:20-38` e `notification.repository.ts:101-130` (`emitOnce` devolve `"created" \| "duplicate"`) | Push só quando o resultado é `"created"`. Um replay de webhook ou de `complete_stage` não manda push duas vezes. |
| Id determinístico da notificação | `notifications.ts:34-36` (`${type}_${dedupeKey}_${userId}`) | Vira o `tag` do push. O aviso do navegador com a aba aberta já usa `tag: notification.id` (`apps/app/shared/hooks/useBrowserNotifications.ts:56`), então os dois avisos do mesmo evento se substituem em vez de duplicar. |
| Copy dos tipos | `packages/internationalization/translations/apps/app/shared/notifications.ts:21-76` | Título e corpo do push, os mesmos do sino. |
| Caminho do card | `apps/app/shared/lib/notifications.ts:49-67` (`/boards/{boardId}/cards/{slug}`) | A URL do toque. A página do card mostra `CardQuestions` no topo quando há pergunta pendente (`boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx:432-449`), então o toque já abre "na pergunta". |
| Descrição do dispositivo a partir do user agent | `apps/api/(shared)/lib/user-agent.ts:52-67` (`describeUserAgent`) | Rótulo do dispositivo (`browser`, `os`, `deviceType`), sem guardar o user agent cru, igual às sessões (`session.mapper.ts:12-30`). |
| Recurso da pessoa com lista e remoção | `runners/route.ts`, `runners/[id]/route.ts`, `runner.repository.ts:149-157` (`listByUser`) e `:264-285` (`revokeOwned`) | Precedente direto de rota, guard, ownership e 404 para id alheio. |
| Flag de capacidade na resposta da lista | `boards/[id]/credentials/route.ts:9-21` (`cloudCredentialsEnabled`) e `credentials-key.ts` (chave de emulador pública) | Molde do modo degradado e da chave de desenvolvimento. |
| CSP do app | `packages/security/middleware.ts:86-88` (`manifestSrc: 'self'`, `workerSrc: 'self' blob:`) | Já permite `/sw.js` e `/manifest.webmanifest` na mesma origem. Nenhuma mudança. |
| Proxy do app | `apps/app/proxy.ts:125-136` e `:220-222` (`isStaticAssetPath`) | Caminho com extensão passa sem sessão e sem redirecionar para o locale: `/sw.js`, `/manifest.webmanifest` e `/apple-icon.png` são servidos sem mudar o proxy. |
| `appleWebApp.capable` | `packages/seo/metadata.ts:59-63` | Já sai nas páginas com `createMetadata`. Falta só o manifesto. |
| Ícones | `apps/app/app/apple-icon.png` (192x192) e `app/icon.png` (32x32) | Ícone do manifesto e do push. |
| Saída HTTP com timeout | `github-rest-client.ts:239-251` (`fetch` + `AbortSignal.timeout`) | Padrão do envio ao serviço de push. |
| `after` do Next | `apps/api/node_modules/next/server.d.ts:21` (`export { after }`) | Envio depois da resposta, sem segurar o webhook nem o `complete_stage`. |

#### 1.2 O que falta (a lacuna da spec, confirmada)

Não há service worker em `apps/app/public/` (a pasta só tem `landing/`), não há `app/manifest.ts`, não há
coleção de inscrições nem envio de push na API. O SDK não tem nada de push.

#### 1.3 Corte de MVP

Menor fatia vertical que entrega o sinal de pronto da spec:

1. Coleção `pushSubscription` por pessoa e três rotas: listar (com a chave pública), inscrever, remover.
2. Envio a partir de `emitBoardNotifications`, só para notificação criada (não duplicada) de um dos três
   tipos, depois da resposta e sem derrubar quem chamou. Inscrição recusada com 404/410 é apagada no envio.
3. `public/sw.js` com dois handlers (`push`, `notificationclick`) e nada mais.
4. `app/manifest.ts` com `display: standalone`.
5. Seção nova na aba Notificações da conta: botão, aviso do iPhone, lista de dispositivos com remover.

Fica fora, como a spec diz: os outros oito tipos (são 11 no código, `notification.ts:1-13`, não 10 como a
spec conta), ações no push, e-mail e Slack. Também fica fora deste corte: botão "enviar teste", marcar
como lida ao tocar, `pushsubscriptionchange` (o navegador trocar a inscrição sozinho) e ícone 512 px para o
critério de instalação do Chrome no Android, que o push não exige.

#### 1.4 Apps impactados

`packages/sdk` (tipos e action) · `apps/api` (coleção, rotas, envio, env) · `apps/app` (service worker,
manifesto, seção da conta, hooks) · `packages/internationalization` (copy e `apiErrors`).
`@repo/kanban-contract`: nenhum impacto, notificação é da pessoa.

#### 1.5 Papel no board

N/A para as rotas novas: inscrição é da pessoa (`requireSessionApi`). Quem recebe o push é quem já recebe
a notificação: membro ativo com acesso ao repositório (`reachesBoard`, `board-notifications.ts:51-54`) e
com a preferência do tipo ligada (`:131-135`). O push não abre nenhum caminho novo de acesso.

#### 1.6 Implementação do protocolo: sem dependência nova

Web Push exige duas coisas no servidor: o cabeçalho VAPID (JWT ES256, RFC 8292) e, para mandar texto, a
cifra do payload (RFC 8291, `aes128gcm`). Três caminhos foram avaliados:

| Caminho | O que custa | Veredito |
|---------|-------------|----------|
| (a) pacote `web-push` do npm | Dependência nova com dependências transitivas próprias. A política (`.claude/cycle-policy.md` §2) exige que passe pelo relatório. Não foi possível consultar o `package.json` do pacote nesta análise (sem rede). | Alternativa registrada como pergunta. |
| (b) `node:crypto` | ECDH P-256 (`createECDH`), HKDF (`hkdfSync`), AES-128-GCM e assinatura ES256 (`sign` com `dsaEncoding: "ieee-p1363"`). Medido nesta análise, no Node 22.13 do repositório: cerca de 20 linhas reproduzem byte a byte o corpo cifrado do Apêndice A da RFC 8291, e a assinatura sai com 64 bytes. | **Recomendado.** O vetor da RFC vira teste unitário determinístico. |
| (c) push sem payload | Dispensa a cifra, mas o service worker precisa buscar o texto com a sessão da pessoa. O app só tem cookie de sessão (`proxy.ts:250`) e o SDK fala com a API por bearer escrito no render (`apps/app/CLAUDE.md`, "ApiAuthProvider"), que o service worker não tem. Seria preciso uma rota nova no app, com cookie, e o aviso cai em texto genérico quando a sessão vence ou a rede falha. Também não sabe qual notificação mostrar. | Descartado: troca 20 linhas de cripto testável por mais superfície e pior aviso. |

#### 1.7 Riscos

- **Service worker fora da navegação.** Sem handler de `fetch`, sem cache e sem `skipWaiting` forçado: o
  arquivo registra só `push` e `notificationclick`. Um teste carrega `sw.js` num `self` falso e confere
  que nenhum outro evento é ouvido.
- **Endpoint é segredo.** Fica só no documento do Firestore. O DTO tem `id`, `browser`, `os`,
  `deviceType` e `createdAt`. O log do envio leva contagens, nunca endpoint.
- **SSRF pela inscrição.** O endpoint é uma URL que a API vai chamar com `POST`. A validação aceita só
  `https:` e uma lista fechada de hosts de serviço de push (FCM, Mozilla, Apple, Windows). Sem isso,
  qualquer pessoa logada faria a API mandar requisição para um host qualquer.
- **iPhone.** Push só com o board na Tela de Início (iOS 16.4+). A tela diz isso quando detecta Safari de
  iOS fora do modo app (`navigator.standalone === false`). Risco que esta análise não resolve: o app da
  Tela de Início tem cookies próprios, então a pessoa entra de novo ali, e o login é por
  `signInWithPopup` (`apps/app/shared/lib/githubSignInApi.ts:34`). Se o popup não voltar ao app no modo
  standalone, o fluxo do iPhone trava no login. Só dá para medir no aparelho: vai para o
  `PRE-PRODUCTION.md` como verificação manual.
- **Latência de quem cria a notificação.** As três origens esperam a notificação
  (`orchestrator.ts:187`, `pull-request-sync.ts:173`). O envio roda em `after()`, depois da resposta;
  fora de um request (script, teste) cai para execução sem espera. Cada envio tem timeout de 5 s e
  `Promise.allSettled`.
- **Chave VAPID trocada.** Inscrições feitas com a chave antiga deixam de valer. O documento guarda a
  chave pública usada na inscrição; o envio pula e apaga as que não batem com a atual.
- **Navegador compartilhado.** Sair da conta não apaga a inscrição no servidor. O plano cancela a
  inscrição local no "Sair" do menu de perfil; o servidor apaga no próximo envio, quando o serviço de push
  responde 410.
- **Leituras do Firestore.** Tipo fora do corte e ambiente sem chave não leem nada a mais. Tipo do corte
  com notificação criada lê uma consulta `userId in [...]` por emissão (até 30 pessoas por consulta).

### 2. Dados (Firestore)

#### 2.1 Coleção `pushSubscription` (nova)

Id do documento: `sha256(endpoint)` em base64url (43 caracteres, passa em `isUsableDocumentId`,
`apps/api/(shared)/lib/pagination.ts:18-27`). Inscrever o mesmo navegador de novo sobrescreve o mesmo
documento, e o app calcula o mesmo id no navegador para marcar "Este dispositivo".

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `userId` | string | perfil da sessão | não | Escopo da pessoa (`ctx.profile.id`). |
| `endpoint` | string | do corpo | não | Para onde o push vai. Nunca sai da API. |
| `p256dh` | string (base64url, 65 bytes) | do corpo | não | Chave pública do navegador, usada na cifra. |
| `auth` | string (base64url, 16 bytes) | do corpo | não | Segredo de autenticação da cifra. |
| `vapidPublicKey` | string (base64url) | chave atual | não | Detecta inscrição feita com chave antiga. |
| `browser` | string | `describeUserAgent` | sim | Rótulo. Alternativa de nome: `deviceBrowser`. Fica `browser`, igual a `session`. |
| `os` | string | `describeUserAgent` | sim | Rótulo. |
| `deviceType` | `"desktop" \| "mobile" \| "tablet"` | `describeUserAgent` | sim | Rótulo. |
| `createdAt` / `updatedAt` | Timestamp | agora | não | Padrão do repo. |

Sem `deletedAt`: a remoção apaga o documento de fato, um desvio do soft delete padrão. Uma inscrição
removida não tem valor de histórico, e manter o endpoint guardado depois de a pessoa remover o
dispositivo contraria o que ela pediu. O repositório não usa o `create`/`delete` do `BaseRepository` por
isso; declara métodos próprios, como o `runner.repository.ts` já faz.

Sem cifra em repouso: o endpoint sozinho não permite mandar push (o serviço exige a assinatura VAPID com a
chave privada), as regras negam acesso de cliente (`firestore.rules:31-33`) e amarrar à
`CREDENTIALS_ENCRYPTION_KEY` tornaria uma feature opcional dependente de outra.

#### 2.2 Consultas

| Consulta | Onde | Índice |
|----------|------|--------|
| `where("userId", "==", id)` | lista da conta e limite de dispositivos | campo único, automático |
| `where("userId", "in", ids)` em lotes de 30 | envio | campo único, automático |
| `doc(id).get/set/delete` | inscrever e remover | nenhum |

Sem paginação: o teto de 10 dispositivos por pessoa limita a lista. `firestore.indexes.json` e
`firestore.rules` ficam como estão.

#### 2.3 Dados existentes

N/A: coleção nova, sem backfill.

### 3. Contrato `@repo/sdk`

- Tipos novos em `packages/sdk/src/types/notification/push.ts`, exportados pelo `index.ts` da pasta.
- `PUSH_NOTIFICATION_TYPES` fica no SDK, ao lado de `NOTIFICATION_TYPES`, para a API filtrar e o app
  poder citar os tipos na tela.
- Action `packages/sdk/src/actions/pushSubscription/action.ts`: `list()`, `create(body)`, `delete(id)`,
  registrada no `Client` (`packages/sdk/src/client/index.ts`).
- Nada existente quebra: é só adição.

### 4. API

| Método e path | Guard | Resposta |
|---------------|-------|----------|
| `GET /push-subscriptions` | `requireSessionApi` | 200 `{ data: PushSubscriptionsDTO }` |
| `POST /push-subscriptions` | `requireSessionApi` | 201 `{ data: PushSubscriptionDTO }` |
| `DELETE /push-subscriptions/[id]` | `requireSessionApi<RouteIdParamsContext>` | 204 sem body |

O `GET` devolve a lista e a chave pública juntas, como `cloudCredentialsEnabled` na lista de credenciais.
Com `publicKey: null` o app esconde a seção. Assim o app não ganha variável de ambiente, e a chave pública
sai sempre da mesma fonte que assina.

O `POST` não usa `/notifications/...`: `notifications/[id]` já existe como segmento dinâmico e um nome fixo
ao lado dele confunde a leitura das rotas.

Os mutantes já passam pelo limite de 60 por minuto do proxy da API (`apps/api/proxy.ts:40`). Nenhum
cabeçalho novo, então o CORS fica como está (`cors.ts:10` já permite `DELETE`).

**Códigos de erro novos:**

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `WEB_PUSH_NOT_CONFIGURED` | 503 | `POST` sem chave VAPID válida no ambiente. |
| `PUSH_ENDPOINT_NOT_ALLOWED` | 400 | Endpoint fora de `https:` ou fora da lista de hosts de push. |
| `PUSH_SUBSCRIPTION_LIMIT_REACHED` | 409 | Já há 10 dispositivos e este não é um deles. |
| `PUSH_SUBSCRIPTION_NOT_FOUND` | 404 | `DELETE` de id inexistente, inválido ou de outra pessoa. |

Corpo malformado usa o `VALIDATION_FAILED` que já existe (`board-member.schema.ts:21-27`). Os quatro
códigos novos entram em `apiErrors`.

### 5. Front (`apps/app`)

- Sem rota nova: a seção entra na aba Notificações da conta, depois do formulário de preferências
  (`account/(components)/AccountTabs.tsx:77-81`). Fica fora do `<form>`, porque cada ação vale na hora.
- `queryKeys.pushSubscriptions.list()`.
- `useListPushSubscriptions` + `fetchPushSubscriptionList` no mesmo arquivo, com `useAuthorizedQuery`.
- `usePushSubscriptionCrud`: `subscribeMutation` (pede permissão, registra o worker, inscreve no
  navegador e chama `create`) e `removeMutation` (chama `delete` e, se for o dispositivo atual, cancela a
  inscrição local). Atualização de cache por `setQueryData`, como `useRunnerCrud.tsx:24-35`.
- `apps/app/shared/lib/webPush.ts`: funções do navegador (suporte, permissão, registro do worker, id do
  dispositivo por SHA-256, inscrever e cancelar).
- Sem prefetch RSC: a seção depende do estado do navegador (permissão, inscrição local) e fica numa aba.
- Lista simples (poucos itens, sem busca), não `Table`: rótulo, selo "Este dispositivo", data e botão
  Remover com `AlertDialog` de confirmação, como na revogação de runner.

Estados da seção:

| Estado | Como se produz | O que aparece |
|--------|----------------|---------------|
| API sem chave | `publicKey: null` | Seção escondida: a aba fica como hoje. |
| Carregando | primeira busca | Texto de carregando no lugar da lista. |
| Erro da lista | API fora | `LoadErrorState` com o código traduzido. |
| Navegador sem suporte | sem `serviceWorker` ou sem `PushManager` | Mensagem, sem botão. |
| iPhone fora da Tela de Início | `navigator.standalone === false` | Instrução de adicionar à Tela de Início, sem botão. |
| Permissão negada | `Notification.permission === "denied"` | Mensagem de liberar nas configurações, sem botão. |
| Não inscrito aqui | sem inscrição local, ou id local fora da lista | Botão "Receber no celular e com a aba fechada". |
| Inscrito aqui | id local na lista | Texto "Este dispositivo recebe os avisos." |
| Inscrevendo | mutation pendente | Botão desabilitado com "Ativando…". |
| Lista vazia | nenhum dispositivo | "Nenhum dispositivo recebe avisos ainda." |

### 6. i18n (pt-br)

Bloco `push` dentro de `apps.app.pages.common.account.notifications` e quatro códigos em `apiErrors`.
Árvore na seção 10.5.

### 7. Autorização e segurança

- Toda rota com `requireSessionApi`. O `userId` vem de `ctx.profile.id`, nunca do corpo.
- `DELETE` apaga só se `userId` bate, dentro de transação; senão 404, sem dizer se o id existe.
- Inscrição do mesmo navegador por outra pessoa sobrescreve o dono do documento. É o comportamento certo:
  quem controla o navegador é quem recebe, e o dono anterior deixa de mandar aviso para um aparelho que
  agora é de outra conta.
- Validação de borda: `https:`, host na lista fechada, até 2048 caracteres, `p256dh` com 65 bytes
  começando em `0x04`, `auth` com 16 bytes. Campos extras descartados pelo Zod.
- Chave privada VAPID só no ambiente da API. A chave de emulador é pública de propósito e só vale com
  `FIRESTORE_EMULATOR_HOST` preenchido, como `credentials-key.ts:12-13` e `:38-50`.
- O `notificationclick` só abre URL da própria origem.
- Regras do Firestore e Arcjet sem mudança.

### 8. Testes

Nenhum teste precisa de emulador nem de app de pé. A consulta nova não depende de índice composto, e a
parte que nenhum unitário prova (o serviço de push real aceitar o que mandamos) só um aparelho prova.

| Teste | Nível | O que prova |
|-------|-------|-------------|
| `apps/api/__tests__/webPushEncryption.test.ts` | unit | Corpo idêntico ao do Apêndice A da RFC 8291, com chave do remetente e salt injetados; ida e volta com chaves aleatórias. |
| `apps/api/__tests__/webPushVapid.test.ts` | unit | JWT com `aud` = origem do endpoint, `exp` até 24 h, `sub`; assinatura verifica com a chave pública; `k=` é a chave pública derivada. |
| `apps/api/__tests__/webPushConfig.test.ts` | unit | Sem chave, `""` e chave inválida desligam; chave válida deriva a pública; emulador usa a chave de desenvolvimento; `sub` cai para `NEXT_PUBLIC_APP_URL`. |
| `apps/api/__tests__/webPushSend.test.ts` | unit (`fetch` stubado) | Cabeçalhos (`Content-Encoding: aes128gcm`, `TTL`, `Urgency: high`, `Authorization: vapid`); 201 entregue; 404 e 410 `gone`; 500 e timeout `failed`. |
| `apps/api/__tests__/pushNotifications.test.ts` | unit (repo e envio mockados) | Só os três tipos; sem chave nenhuma leitura; título, corpo e URL com o texto pt-br exato; `stageTitle` nulo vira "a etapa"; `gone` e chave antiga apagam; uma falha não para as outras. |
| `apps/api/__tests__/boardNotifications.test.ts` (estende) | unit | Notificação `"duplicate"` não vai para o push; `"created"` de `waiting_input` vai com os `userId` certos; falha ao gravar não vai. |
| `apps/api/__tests__/boardNotificationsReadBudget.test.ts` (estende) | unit (fake Firestore) | `waiting_input` soma uma leitura `pushSubscription?query`; o caso existente de `stage_finished` segue com as mesmas quatro leituras. Exige operador `in` no `fakeFirestore.ts` (hoje só `==` e `>`, `:31-35`). |
| `apps/api/__tests__/pushSubscriptionSchema.test.ts` | unit | Endpoints FCM, Mozilla, Apple e Windows aceitos; `http:` e host desconhecido recusados com `PUSH_ENDPOINT_NOT_ALLOWED`; tamanhos errados de chave com `VALIDATION_FAILED`. |
| `apps/api/__tests__/pushSubscriptionMapper.test.ts` | unit | `Timestamp` vira ISO; o DTO público não tem `endpoint`, `p256dh`, `auth`, `userId` nem `vapidPublicKey` (checagem pelas chaves do objeto). |
| `apps/api/__tests__/pushSubscriptionsRoutes.test.ts` | rota com `vi.mock` do repo e do guard | `GET` com e sem chave; `POST` 201, 400, 503, 409 e rótulo vindo do `user-agent`; `DELETE` 204, 404 para id de outra pessoa e para id inválido. |
| `apps/app/__tests__/serviceWorker.test.ts` | unit (`node:vm` com `self` falso) | Só `push` e `notificationclick` registrados; `push` chama `showNotification` com título, corpo, `tag` e URL; payload ilegível mostra o host como título; clique foca janela aberta ou abre a URL; URL de outra origem é ignorada. |
| `apps/app/__tests__/webPush.test.ts` | unit | Detecção de suporte, iPhone fora da Tela de Início e permissão negada; id do dispositivo igual ao da API para o mesmo endpoint (mesmo vetor nos dois testes). |
| `apps/app/__tests__/usePushSubscriptionCrud.test.tsx` | hook | Inscrever chama `create` com o JSON da inscrição e põe o item no cache; remover tira do cache; erro vai para `errorAlert` com o código traduzido. |
| `apps/app/__tests__/accountPushDevices.test.tsx` | componente | Seção escondida com `publicKey: null`; cada estado da tabela da seção 5 mostra o texto certo. |

### 8.1 O que o `/test` vai percorrer

Com `pnpm emulators` + `pnpm seed` + `pnpm dev` (a chave de emulador liga a seção):

1. Conta → Notificações, em claro, escuro e celular: a seção aparece abaixo do formulário, com o texto do
   iPhone e o botão.
2. Inscrever pelo botão. No Chromium do Playwright o `pushManager.subscribe` deve falhar por falta de
   serviço de push: a tela tem de mostrar o erro traduzido, sem travar o botão. Se inscrever, a lista
   mostra "Este dispositivo".
3. Lista e remoção sem depender do navegador: criar uma inscrição pela API com endpoint
   `https://fcm.googleapis.com/fcm/send/qa-web-push-<n>` e chaves válidas geradas no teste; a lista mostra o
   rótulo; remover pela tela tira o item e o `GET` não devolve mais.
4. Modo degradado: subir a API sem emulador e sem chave, ou com `WEB_PUSH_VAPID_PRIVATE_KEY="invalida"`. A
   aba Notificações fica igual à de hoje e o `POST` responde `WEB_PUSH_NOT_CONFIGURED` 503.
5. Conferir `GET /sw.js` e `GET /manifest.webmanifest` sem sessão: 200, com `display: standalone`.
6. Conferir que o service worker não intercepta navegação: com ele registrado, recarregar o board e ver
   no DevTools que as requisições não passam pelo worker.

🔒 Não observável sem aparelho e serviço de push real: o push chegar com a aba fechada, o toque abrir o
card, a substituição pelo mesmo `tag` com a aba aberta, o fluxo no iPhone (incluindo o login dentro do
app da Tela de Início) e a remoção impedir o próximo push. Vão para o `PRE-PRODUCTION.md`.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Inscrever o dispositivo pela conta**
  Na aba Notificações da conta, com a API configurada, a pessoa vê o botão "Receber no celular e com a aba fechada". Ao tocar, o navegador pede permissão, registra `/sw.js` e a inscrição vai para `POST /push-subscriptions`; a lista passa a mostrar o dispositivo com o selo "Este dispositivo". Duplo clique não cria duas inscrições: o botão fica desabilitado enquanto a mutation corre, e o id derivado do endpoint faz a segunda gravação cair no mesmo documento.

- [ ] **Lista de dispositivos sem segredo**
  `GET /push-subscriptions` devolve `publicKey` e `devices`, cada um só com `id`, `browser`, `os`, `deviceType` e `createdAt`. A resposta não contém `endpoint`, `p256dh`, `auth` nem `userId`, em nenhuma rota. Rótulo sem navegador reconhecido aparece como "Navegador desconhecido".

- [ ] **Remover um dispositivo**
  Remover pede confirmação e chama `DELETE /push-subscriptions/{id}`, que responde 204 e apaga o documento. Removido o dispositivo, o próximo push não chega a ele. Remover o próprio dispositivo também cancela a inscrição local, e o botão volta a aparecer.

- [ ] **Ownership**
  `DELETE` de id de outra pessoa, de id inexistente ou de id inválido (com `/`, vazio) responde 404 `PUSH_SUBSCRIPTION_NOT_FOUND` e não apaga nada. A lista de uma pessoa nunca mostra dispositivo de outra.

- [ ] **Sem sessão**
  As três rotas sem sessão respondem 401 com o código do guard, como as demais rotas da pessoa. A página da conta sem sessão redireciona para o login pelo proxy.

- [ ] **Validação da inscrição**
  `POST` com endpoint `http:`, com host fora da lista (FCM, Mozilla, Apple, Windows) ou com mais de 2048 caracteres responde 400 `PUSH_ENDPOINT_NOT_ALLOWED`. Corpo sem `keys`, com `p256dh` que não decodifica para 65 bytes ou `auth` que não decodifica para 16 bytes responde 400 `VALIDATION_FAILED`. Campos extras são ignorados.

- [ ] **Limite de dispositivos**
  Com 10 dispositivos, inscrever um 11º responde 409 `PUSH_SUBSCRIPTION_LIMIT_REACHED` com a mensagem traduzida. Reinscrever um dos 10 continua funcionando, porque não aumenta a contagem.

- [ ] **Push para os três tipos, respeitando a preferência**
  Uma notificação criada de `waiting_input`, `stage_failed` ou `pr_conflict` gera push para cada dispositivo do destinatário. Com a preferência do tipo desligada a notificação não é criada e o push também não sai. `stage_finished`, `card_moved` e os demais tipos não geram push.

- [ ] **Sem push duplicado**
  Quando `emitOnce` devolve `duplicate` (replay do webhook ou do `complete_stage`), nenhum push sai. Com a aba aberta e o aviso do navegador ligado, o aviso da aba e o push do mesmo evento usam o mesmo `tag` (id da notificação) e o sistema mostra um só.

- [ ] **Toque abre o card**
  O push carrega a URL `/pt-br/boards/{boardId}/cards/{slug}`. Tocar foca uma janela do painel já aberta e navega para ela, ou abre uma nova; a página do card mostra a pergunta pendente no topo. URL de outra origem no payload é ignorada.

- [ ] **Texto do push**
  Título e corpo são os mesmos do sino para o tipo (`apps.app.shared.notifications.types`), com `cardTitle`, `stageTitle`, `boardName` e `prNumber` preenchidos. `stageTitle` nulo vira "a etapa". Payload ilegível no worker mostra o host do painel como título, sem corpo.

- [ ] **Inscrição expirada é apagada**
  Quando o serviço de push responde 404 ou 410, o documento da inscrição é apagado no mesmo envio. Inscrição gravada com outra chave VAPID não recebe envio e também é apagada. Resposta 429 ou 5xx só é registrada em log, sem apagar.

- [ ] **Envio não quebra nem atrasa quem cria a notificação**
  O envio roda depois da resposta (`after`). Erro, timeout de 5 s ou serviço de push fora do ar não mudam a resposta do `complete_stage` nem do webhook, e não impedem a gravação das notificações. Um dispositivo que falha não impede o envio aos outros.

- [ ] **Modo degradado sem chave VAPID**
  Sem `WEB_PUSH_VAPID_PRIVATE_KEY` (ausente ou `""`) e fora do emulador, a API sobe, o build passa, `GET` devolve `publicKey: null` e a aba Notificações fica como antes, sem a seção. `POST` responde 503 `WEB_PUSH_NOT_CONFIGURED`, nunca 500. A emissão de notificações não faz leitura nenhuma de `pushSubscription`. Chave inválida tem o mesmo efeito e um erro no log de boot.

- [ ] **iPhone fora da Tela de Início**
  No Safari do iPhone com o painel aberto como site, a seção explica que é preciso adicionar o painel à Tela de Início e abrir por lá, sem mostrar o botão. Aberto pela Tela de Início (iOS 16.4+), o botão aparece e o fluxo é o mesmo dos outros navegadores.

- [ ] **Navegador sem suporte ou permissão negada**
  Sem service worker ou sem Push API, a seção diz que o navegador não recebe avisos com o painel fechado. Com a permissão negada, diz para liberar nas configurações do site. Nos dois casos não há botão, e a lista de dispositivos continua visível para remover os outros.

- [ ] **Service worker só de push**
  `/sw.js` responde 200 sem sessão e registra apenas `push` e `notificationclick`. Não há handler de `fetch` nem cache: navegar pelo board com o worker ativo não passa requisição por ele.

- [ ] **Manifesto instalável**
  `/manifest.webmanifest` responde 200 sem sessão, com `name` da marca, `display: standalone`, `start_url` em `/pt-br/boards` e ícone 192 px. Todas as páginas trazem `<link rel="manifest">`.

- [ ] **Sair da conta**
  "Sair" no menu de perfil cancela a inscrição local deste navegador antes de encerrar a sessão; falha nesse cancelamento não impede a saída. O documento no servidor some no próximo envio, quando o serviço de push responde 410.

- [ ] **Tema e responsivo**
  A seção funciona em claro, escuro e celular: botão, lista, selo e diálogo de remoção legíveis e sem sobreposição em 375 px de largura.

## Etapa 2: blueprint

### 10.1 SDK

`packages/sdk/src/types/notification/push.ts` (novo):

```ts
import type { NotificationType } from "./notification";

/** The notices that also go out as a push to the person's devices. */
export const PUSH_NOTIFICATION_TYPES = [
    "waiting_input",
    "stage_failed",
    "pr_conflict",
] as const satisfies readonly NotificationType[];

export type PushNotificationType = (typeof PUSH_NOTIFICATION_TYPES)[number];

export type PushDeviceType = "desktop" | "mobile" | "tablet";

/** A subscribed device. The endpoint and its keys never leave the API. */
export type PushSubscriptionDTO = {
    id: string;
    browser: string | null;
    os: string | null;
    deviceType: PushDeviceType | null;
    createdAt: string;
};

/** `publicKey` is `null` when the API has no VAPID key: the app hides the feature. */
export type PushSubscriptionsDTO = {
    publicKey: string | null;
    devices: PushSubscriptionDTO[];
};

/** What `PushSubscription.toJSON()` gives in the browser. */
export type CreatePushSubscriptionRequest = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
};
```

`packages/sdk/src/types/notification/index.ts`: `export * from "./push";`

`packages/sdk/src/actions/pushSubscription/action.ts` (novo), no molde de `actions/runner/action.ts`:

```ts
export default class PushSubscriptionActions {
    constructor(private readonly client: Client) { this.client = client; }

    async list(): Promise<PushSubscriptionsDTO> {
        const { data } = await this.client.request<Response<PushSubscriptionsDTO>>({
            url: "/push-subscriptions", method: "GET",
        });
        return data.data;
    }

    async create(body: CreatePushSubscriptionRequest): Promise<PushSubscriptionDTO> {
        const { data } = await this.client.request<Response<PushSubscriptionDTO>>({
            url: "/push-subscriptions", method: "POST", data: body,
        });
        return data.data;
    }

    async delete(id: string): Promise<void> {
        await this.client.request({
            url: `/push-subscriptions/${encodeURIComponent(id)}`, method: "DELETE",
        });
    }
}
```

`packages/sdk/src/client/index.ts`: `pushSubscription!: PushSubscriptionActions;` e
`this.pushSubscription = new PushSubscriptionActions(this);`.

### 10.2 API: configuração e protocolo

`apps/api/env.ts`:

```diff
     API_PUBLIC_URL: z.url().optional(),
+    // Private VAPID key (P-256 `d`, base64url, 32 bytes); the public key is derived from it.
+    // Without it, push to devices stays off and the account screen hides the option.
+    WEB_PUSH_VAPID_PRIVATE_KEY: z.string().optional(),
+    // `sub` of the VAPID token: a mailto: or https: URL. Falls back to NEXT_PUBLIC_APP_URL.
+    WEB_PUSH_SUBJECT: z.string().optional(),
 ...
+    WEB_PUSH_VAPID_PRIVATE_KEY: process.env.WEB_PUSH_VAPID_PRIVATE_KEY || undefined,
+    WEB_PUSH_SUBJECT: process.env.WEB_PUSH_SUBJECT || undefined,
```

Uma variável só para a chave: a pública sai da privada (`createECDH("prime256v1").setPrivateKey(d)`), e
não existe par descasado.

`apps/api/(shared)/lib/web-push/web-push-config.ts` (novo), no molde de `credentials-key.ts`:

```ts
export type WebPushVariables = {
    WEB_PUSH_VAPID_PRIVATE_KEY?: string;
    WEB_PUSH_SUBJECT?: string;
    NEXT_PUBLIC_APP_URL?: string;
};

export type WebPushKeys = { privateKey: Buffer; publicKey: string; subject: string };

export type WebPushConfigState =
    | { status: "configured" | "emulator"; keys: WebPushKeys }
    | { status: "absent" | "invalid"; keys: null };

export function webPushConfigState(variables: WebPushVariables): WebPushConfigState;
export const webPushKeys = (variables: WebPushVariables): WebPushKeys | null;
```

Regras: valor `""` é ausência; base64url que não decodifica para 32 bytes, ou que o ECDH recusa, é
`invalid`; sem valor e com `firestoreEmulatorHost()` preenchido usa a chave de emulador fixa;
`subject` = `WEB_PUSH_SUBJECT || NEXT_PUBLIC_APP_URL || "mailto:push@agent-board.invalid"`.

`apps/api/(shared)/lib/web-push/web-push-crypto.ts` (novo):

```ts
const RECORD_SIZE = 4096;

export type PushReceiverKeys = { p256dh: string; auth: string };

/** Fixed sender key and salt, only so the RFC 8291 test vector can be reproduced. */
export type EncryptOverrides = { senderPrivateKey?: Buffer; salt?: Buffer };

/** RFC 8291 (`aes128gcm`, one record): salt | rs | idlen | sender key | ciphertext. */
export function encryptPushPayload(
    plaintext: Buffer,
    receiver: PushReceiverKeys,
    overrides: EncryptOverrides = {}
): Buffer {
    const ecdh = createECDH("prime256v1");
    overrides.senderPrivateKey ? ecdh.setPrivateKey(overrides.senderPrivateKey) : ecdh.generateKeys();
    const senderPublic = ecdh.getPublicKey();
    const receiverPublic = Buffer.from(receiver.p256dh, "base64url");
    const authSecret = Buffer.from(receiver.auth, "base64url");
    const salt = overrides.salt ?? randomBytes(16);
    const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), receiverPublic, senderPublic]);
    const ikm = hkdf(ecdh.computeSecret(receiverPublic), authSecret, keyInfo, 32);
    const cek = hkdf(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
    const nonce = hkdf(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12);
    const cipher = createCipheriv("aes-128-gcm", cek, nonce);
    const sealed = Buffer.concat([
        cipher.update(Buffer.concat([plaintext, Buffer.from([2])])),
        cipher.final(),
        cipher.getAuthTag(),
    ]);
    const header = Buffer.alloc(21);
    salt.copy(header, 0);
    header.writeUInt32BE(RECORD_SIZE, 16);
    header.writeUInt8(senderPublic.length, 20);
    return Buffer.concat([header, senderPublic, sealed]);
}

/** RFC 8292: `vapid t=<jwt>, k=<public key>`, `aud` is the push service origin. */
export function vapidAuthorization(endpoint: string, keys: WebPushKeys, now: Date): string;
```

O JWT: cabeçalho `{"typ":"JWT","alg":"ES256"}`, claims `{ aud: new URL(endpoint).origin, exp: now + 12 h,
sub: keys.subject }`, assinado com `createPrivateKey({ key: jwk, format: "jwk" })` e
`sign("sha256", data, { key, dsaEncoding: "ieee-p1363" })`. O JWK monta `x` e `y` a partir da chave
pública derivada.

`apps/api/(shared)/lib/web-push/web-push-send.ts` (novo):

```ts
const PUSH_TIMEOUT_MS = 5000;
const PUSH_TTL_SECONDS = 86_400;

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushDelivery = "delivered" | "gone" | "failed";

export async function sendWebPush(
    target: PushTarget,
    payload: string,
    keys: WebPushKeys,
    now: Date
): Promise<PushDelivery> {
    try {
        const response = await fetch(target.endpoint, {
            method: "POST",
            headers: {
                "Content-Encoding": "aes128gcm",
                "Content-Type": "application/octet-stream",
                TTL: String(PUSH_TTL_SECONDS),
                Urgency: "high",
                Authorization: vapidAuthorization(target.endpoint, keys, now),
            },
            body: encryptPushPayload(Buffer.from(payload), target),
            signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
        });
        if (response.ok) return "delivered";
        return response.status === 404 || response.status === 410 ? "gone" : "failed";
    } catch {
        return "failed";
    }
}
```

`apps/api/(shared)/lib/web-push/push-endpoint.ts` (novo): `isAllowedPushEndpoint(url)` com a lista
`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`, só
`https:`.

`apps/api/instrumentation.ts`: `warnOnDisabledWebPush()` no padrão de `warnOnGithubAppMode`: aviso quando
`absent`, erro quando `invalid`, nunca o valor.

### 10.3 API: persistência

`apps/api/(shared)/mappers/push-subscription.mapper.ts` (novo):

```ts
export const PUSH_SUBSCRIPTION_TABLE = "pushSubscription";

/** Internal to the API: carries the endpoint and keys, so it never goes into a response or a log. */
export type PushSubscriptionRecord = PushSubscriptionDTO & {
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    vapidPublicKey: string;
    updatedAt: string;
};

class PushSubscriptionMapper extends Mapper<PushSubscriptionFirestoreRow, PushSubscriptionRecord> {
    toDTO(row) { /* normalizeFirestoreInstant para datas, memberOrNull para deviceType, textOrNull */ }
    toPersistence(input) { /* whitelist: userId, endpoint, p256dh, auth, vapidPublicKey, browser, os, deviceType, createdAt, updatedAt */ }
}
export const pushSubscriptionMapper = new PushSubscriptionMapper();

export const pushSubscriptionIdOf = (endpoint: string): string =>
    createHash("sha256").update(endpoint).digest("base64url");

export function toPushSubscriptionDTO(record: PushSubscriptionRecord): PushSubscriptionDTO {
    return { id: record.id, browser: record.browser, os: record.os,
             deviceType: record.deviceType, createdAt: record.createdAt };
}
```

`apps/api/(shared)/repositories/push-subscription.repository.ts` (novo):

```ts
const IN_QUERY_MAX = 30;

class PushSubscriptionRepository extends BaseRepository<PushSubscriptionRecord> {
    constructor() { super(db, PUSH_SUBSCRIPTION_TABLE, pushSubscriptionMapper); }

    listByUser(userId: string): Promise<PushSubscriptionRecord[]>;
    /** One query per 30 people, for the send of a whole board's notices. */
    listByUsers(userIds: string[]): Promise<PushSubscriptionRecord[]>;
    /** Overwrites: the same browser subscribing again, or under another account, is one document. */
    upsert(id: string, record: Omit<PushSubscriptionRecord, "id" | "createdAt" | "updatedAt">, now: Date): Promise<PushSubscriptionRecord>;
    /** Someone else's id reads as missing. Deleted for real: a removed endpoint is not kept. */
    deleteOwned(id: string, userId: string): Promise<boolean>;
    deleteMany(ids: string[]): Promise<void>;
}
export const pushSubscriptionRepository = new PushSubscriptionRepository();
```

Documento de exemplo (`pushSubscription/<sha256 do endpoint>`):

```json
{
  "userId": "u_123",
  "endpoint": "https://fcm.googleapis.com/fcm/send/c1Kx...",
  "p256dh": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-...",
  "auth": "BTBZMqHH6r4Tts7J_aSIgg",
  "vapidPublicKey": "BP4z9KsN6nGRTbVYI_c7VJSPQTBt...",
  "browser": "Safari",
  "os": "iOS",
  "deviceType": "mobile",
  "createdAt": "<Timestamp>",
  "updatedAt": "<Timestamp>"
}
```

### 10.4 API: rotas e validação

`apps/api/(shared)/validation/push-subscription.schema.ts` (novo):

```ts
const ENDPOINT_MAX_LENGTH = 2048;
const P256DH_BYTES = 65;
const AUTH_BYTES = 16;

const base64urlOfLength = (bytes: number) =>
    z.string().regex(/^[A-Za-z0-9_-]+$/).refine((value) => Buffer.from(value, "base64url").length === bytes);

const createPushSubscriptionSchema = z.object({
    endpoint: z.string().max(ENDPOINT_MAX_LENGTH),
    keys: z.object({
        p256dh: base64urlOfLength(P256DH_BYTES).refine((value) => Buffer.from(value, "base64url")[0] === 0x04),
        auth: base64urlOfLength(AUTH_BYTES),
    }),
});

export function parseCreatePushSubscription(body: unknown): Parsed<CreatePushSubscriptionInput>;
// VALIDATION_FAILED para forma; PUSH_ENDPOINT_NOT_ALLOWED quando isAllowedPushEndpoint recusa.
```

`apps/api/app/(routes)/push-subscriptions/route.ts` (novo):

```ts
const PUSH_DEVICES_MAX = 10;

export const GET = requireSessionApi(async (_req, ctx) => {
    const keys = webPushKeys(env);
    const subscriptions = keys === null ? [] : await pushSubscriptionRepository.listByUser(ctx.profile.id);
    const data: PushSubscriptionsDTO = {
        publicKey: keys?.publicKey ?? null,
        devices: subscriptions
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
            .map(toPushSubscriptionDTO),
    };
    return Response.json({ data });
});

export const POST = requireSessionApi(async (req, ctx) => {
    const keys = webPushKeys(env);
    if (keys === null) {
        return Response.json({ error: { code: "WEB_PUSH_NOT_CONFIGURED" } }, { status: HTTP_STATUS.SERVICE_UNAVAILABLE });
    }
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parseCreatePushSubscription(body.value);
    if (!parsed.ok) return parsed.response;

    const id = pushSubscriptionIdOf(parsed.value.endpoint);
    const owned = await pushSubscriptionRepository.listByUser(ctx.profile.id);
    if (owned.filter((device) => device.id !== id).length >= PUSH_DEVICES_MAX) {
        return Response.json({ error: { code: "PUSH_SUBSCRIPTION_LIMIT_REACHED" } }, { status: HTTP_STATUS.CONFLICT });
    }
    const device = describeUserAgent(req.headers.get("user-agent"));
    const stored = await pushSubscriptionRepository.upsert(id, {
        userId: ctx.profile.id,
        endpoint: parsed.value.endpoint,
        p256dh: parsed.value.keys.p256dh,
        auth: parsed.value.keys.auth,
        vapidPublicKey: keys.publicKey,
        browser: device?.browser ?? null,
        os: device?.os ?? null,
        deviceType: device?.deviceType ?? null,
    }, new Date());
    logEvent("push", "subscribed", { subscriptionId: id });
    return Response.json({ data: toPushSubscriptionDTO(stored) }, { status: 201 });
});
```

Sem chave, o `GET` não lê a coleção: a tela some e a rota não gasta leitura.

`apps/api/app/(routes)/push-subscriptions/[id]/route.ts` (novo), igual a `runners/[id]/route.ts`:
`deleteOwned(id, ctx.profile.id)` → `false` → 404 `PUSH_SUBSCRIPTION_NOT_FOUND`; senão 204.

Exemplos:

```http
POST /push-subscriptions
{ "endpoint": "https://fcm.googleapis.com/fcm/send/c1Kx...",
  "keys": { "p256dh": "BCVxsr7N_eNg...", "auth": "BTBZMqHH6r4Tts7J_aSIgg" } }

201 { "data": { "id": "q8kD...43 chars", "browser": "Chrome", "os": "Android",
                "deviceType": "mobile", "createdAt": "2026-12-02T13:40:00.000Z" } }

GET /push-subscriptions
200 { "data": { "publicKey": "BP4z9KsN6nGR...", "devices": [ { "id": "q8kD...", "browser": "Chrome", "os": "Android", "deviceType": "mobile", "createdAt": "2026-12-02T13:40:00.000Z" } ] } }
```

### 10.5 API: envio a partir das notificações

`apps/api/(shared)/lib/notifications.ts`:

```diff
+export function notificationDocumentId(input: EmitNotificationInput): string | null {
+    return input.dedupeKey ? `${input.type}_${input.dedupeKey}_${input.userId}` : null;
+}
+
 export function emitNotification(input, now = new Date()) {
     return notificationRepository.emitOnce(
         { ... },
-        input.dedupeKey ? `${input.type}_${input.dedupeKey}_${input.userId}` : null
+        notificationDocumentId(input)
     );
 }

 export async function emitNotificationQuietly(
     input: EmitNotificationInput,
     now?: Date
-): Promise<void> {
+): Promise<"created" | "duplicate" | "failed"> {
     try {
-        await emitNotification(input, now);
+        return await emitNotification(input, now);
     } catch (error) {
         logEvent(...);
+        return "failed";
     }
 }
```

`apps/api/(shared)/lib/board-notifications.ts`:

```diff
-    await Promise.all(
-        writes.map((write) => emitNotificationQuietly(write, now))
-    );
+    const results = await Promise.all(
+        writes.map((write) => emitNotificationQuietly(write, now))
+    );
+    schedulePush(() =>
+        pushNotifications(
+            writes.filter((_, index) => results[index] === "created"),
+            now
+        )
+    );
     return writes.length;
```

`apps/api/(shared)/lib/web-push/schedule-push.ts` (novo):

```ts
/** After the response when inside a request; right away (not awaited) in a script or a test. */
export function schedulePush(task: () => Promise<void>): void {
    try {
        after(task);
    } catch {
        task().catch(() => undefined);
    }
}
```

`apps/api/(shared)/lib/push-notifications.ts` (novo):

```ts
export async function pushNotifications(written: EmitNotificationInput[], now: Date): Promise<void> {
    try {
        const keys = webPushKeys(env);
        const pushable = written.filter((input) => isPushType(input.type));
        if (keys === null || pushable.length === 0) return;

        const subscriptions = await pushSubscriptionRepository.listByUsers(
            [...new Set(pushable.map((input) => input.userId))]
        );
        const stale = subscriptions.filter((s) => s.vapidPublicKey !== keys.publicKey);
        const sends = pushable.flatMap((input) => {
            const payload = JSON.stringify(pushMessageFor(input));
            return subscriptions
                .filter((s) => s.userId === input.userId && s.vapidPublicKey === keys.publicKey)
                .map(async (s) => ({ id: s.id, delivery: await sendWebPush(s, payload, keys, now) }));
        });
        const settled = await Promise.allSettled(sends);
        const results = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
        const gone = [...stale.map((s) => s.id), ...results.filter((r) => r.delivery === "gone").map((r) => r.id)];
        if (gone.length > 0) await pushSubscriptionRepository.deleteMany(gone);
        logEvent("push", "sent", {
            delivered: results.filter((r) => r.delivery === "delivered").length,
            gone: gone.length,
            failed: settled.length - results.filter((r) => r.delivery !== "failed").length,
        });
    } catch (error) {
        logEvent("push", "send-failed", { reason: error instanceof Error ? error.name : "unknown" });
    }
}
```

`pushMessageFor(input)` no mesmo arquivo monta o payload a partir do dicionário pt-br, para os três tipos:

```ts
type PushMessage = { id: string; title: string; body: string; url: string | null };

// copy = globalTranslations[resolveLocale(null)].apps.app.shared.notifications
// title = interpolate(copy.types[type].title, params)
// body  = interpolate(copy.types[type].body, { ...params, stageTitle: params.stageTitle ?? copy.unknownStage })
// url   = `/${locale}/boards/${encodeURIComponent(boardId)}/cards/${encodeURIComponent(cardSlug)}`
// id    = notificationDocumentId(input) ?? `${input.type}_${input.userId}_${now.getTime()}`
```

A API já importa `@repo/internationalization/utils` (`apps/api/(shared)/validation/auth.schema.ts:1`) pelo
alias `@repo/*` do `tsconfig.json`; o dicionário vem por `@repo/internationalization/translations/global`,
que o pacote exporta. A interpolação (quatro linhas) e o caminho do card repetem o que
`apps/app/shared/lib/notifications.ts:49-98` faz no app. São dois lugares, abaixo do limite de três da
política para extrair; o teste do push fixa o texto exato, e uma mudança de copy no dicionário chega aos
dois sozinha.

Leituras e escritas por emissão: zero sem chave ou fora dos três tipos; com eles, uma consulta por 30
destinatários e, quando há inscrição expirada, uma escrita em lote.

### 10.6 App: service worker e manifesto

`apps/app/public/sw.js` (novo, JavaScript puro, sem build):

```js
const FALLBACK = { title: self.location.hostname, body: "" };

self.addEventListener("push", (event) => {
    let message = null;
    try { message = event.data ? event.data.json() : null; } catch { message = null; }
    const title = message?.title || FALLBACK.title;
    event.waitUntil(
        self.registration.showNotification(title, {
            body: message?.body || FALLBACK.body,
            tag: message?.id,
            icon: "/apple-icon.png",
            data: { url: message?.url || "/" },
        })
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || "/", self.location.origin);
    if (target.origin !== self.location.origin) return;
    event.waitUntil(openOrFocus(target.href));
});
```

`openOrFocus` procura um cliente `window` da mesma origem (`clients.matchAll({ type: "window",
includeUncontrolled: true })`), navega e foca; senão `clients.openWindow`. Nada de `fetch`, `install`
com cache ou `skipWaiting`.

O worker não tem texto próprio, porque string solta fere a regra de ouro 2 e o arquivo não lê o
dicionário. O payload do servidor sempre traz título e corpo. Só um payload ilegível fica sem texto, e
nesse caso o worker usa `self.location.hostname` como título e corpo vazio: o Chrome exige mostrar um
aviso para cada push. No esqueleto acima, `FALLBACK` é esse título de host e um corpo vazio.

Biome lê `public/sw.js` (`biome.jsonc:43-47` inclui `**/*`). O `self` de worker pode precisar de
`/* global */` ou de um override no `biome.jsonc` só para esse arquivo: decisão do `/develop` ao rodar
`pnpm check`.

`apps/app/app/manifest.ts` (novo, rota de metadados do Next, servida em `/manifest.webmanifest`):

```ts
import { getDefaultLocale } from "@repo/internationalization/utils";
import { getBrand } from "@repo/next-config/brand";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    const { name } = getBrand();
    return {
        name,
        short_name: name,
        start_url: `/${getDefaultLocale()}/boards`,
        scope: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [{ src: "/apple-icon.png", sizes: "192x192", type: "image/png" }],
    };
}
```

As cores precisam ser cor CSS simples (o manifesto não garante `oklch`); o `/develop` confere o fundo
claro do tema em `packages/design-system` e usa o hex equivalente.

### 10.7 App: biblioteca do navegador, hooks e seção

`apps/app/shared/lib/webPush.ts` (novo):

```ts
export type WebPushSupport = "supported" | "unsupported" | "needs-home-screen" | "denied";

export function webPushSupport(): WebPushSupport;
export async function currentPushSubscription(): Promise<PushSubscription | null>;
export async function pushDeviceIdOf(endpoint: string): Promise<string>; // SHA-256 → base64url
export async function subscribeThisDevice(publicKey: string): Promise<CreatePushSubscriptionRequest>;
export async function unsubscribeThisDevice(): Promise<void>;
```

`subscribeThisDevice` pede a permissão primeiro (o iOS exige que venha do toque), registra `/sw.js` com
`scope: "/"`, espera `navigator.serviceWorker.ready` e chama `pushManager.subscribe({ userVisibleOnly:
true, applicationServerKey })`. Uma inscrição local com outra `applicationServerKey` é cancelada antes.

Arquivos novos sob `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/`:

```
(hooks)/useListPushSubscriptions.ts     useListPushSubscriptions + fetchPushSubscriptionList
(hooks)/usePushSubscriptionCrud.tsx     subscribeMutation, removeMutation
(components)/AccountPushDevices.tsx     seção (SettingsSection headingLevel={3}), estados da seção 5
(components)/PushDeviceList.tsx         lista + AlertDialog de remoção
```

`apps/app/shared/lib/queryKeys.ts`:

```diff
+    pushSubscriptions: {
+        all: ["pushSubscriptions"] as const,
+        list: () => [...queryKeys.pushSubscriptions.all, "list"] as const,
+    },
```

`AccountTabs.tsx`:

```diff
-        notifications: <AccountNotificationsForm account={account} />,
+        notifications: (
+            <>
+                <AccountNotificationsForm account={account} />
+                <AccountPushDevices />
+            </>
+        ),
```

`apps/app/shared/components/ui/ProfileDropdown.tsx:117`:

```diff
-<DropdownMenuItem onClick={() => signOut.mutate()}>
+<DropdownMenuItem
+    onClick={() => {
+        unsubscribeThisDevice()
+            .catch(() => undefined)
+            .finally(() => signOut.mutate());
+    }}
+>
```

### 10.8 i18n

`packages/internationalization/translations/apps/app/pages/common/account.ts`, dentro de
`notifications`:

```ts
push: {
    title: "Celular e aba fechada",
    description:
        "Perguntas dos agentes, etapas que falharam e PRs em conflito chegam como aviso do sistema, mesmo com o painel fechado. Valem as escolhas de Avisos dos boards.",
    subscribe: "Receber no celular e com a aba fechada",
    subscribing: "Ativando…",
    thisDeviceOn: "Este dispositivo recebe os avisos.",
    homeScreen:
        "No iPhone e no iPad, adicione o painel à Tela de Início (Compartilhar, Adicionar à Tela de Início) e ative por lá.",
    unsupported: "Este navegador não recebe avisos com o painel fechado.",
    denied: "O navegador bloqueou os avisos deste painel. Libere nas configurações do site e tente de novo.",
    loading: "Carregando dispositivos…",
    devicesTitle: "Dispositivos inscritos",
    devicesEmpty: "Nenhum dispositivo recebe avisos ainda.",
    thisDevice: "Este dispositivo",
    deviceLabel: "{browser} no {os}",
    deviceLabelNoOs: "{browser}",
    unknownBrowser: "Navegador desconhecido",
    since: "Desde {date}",
    remove: "Remover",
    removeLabel: "Remover {device}",
    removeDialog: {
        title: "Remover dispositivo?",
        description: "{device} deixa de receber avisos. Para voltar, ative de novo nele.",
        confirm: "Remover",
        cancel: "Cancelar",
    },
    messages: {
        subscribed: "Este dispositivo vai receber os avisos.",
        removed: "Dispositivo removido.",
        subscribeFailed: "Não foi possível ativar neste navegador. Tente de novo.",
    },
},
```

`packages/internationalization/translations/packages/shared/utils.ts` (`apiErrors`):

```ts
WEB_PUSH_NOT_CONFIGURED: "Os avisos no celular estão desligados neste ambiente.",
PUSH_ENDPOINT_NOT_ALLOWED: "Este navegador usa um serviço de avisos que o painel não aceita.",
PUSH_SUBSCRIPTION_LIMIT_REACHED: "Você já tem 10 dispositivos. Remova um para ativar outro.",
PUSH_SUBSCRIPTION_NOT_FOUND: "Dispositivo não encontrado.",
```

### 10.9 Documentação

- `apps/api/.env.example`: bloco `WEB_PUSH_VAPID_PRIVATE_KEY=""` e `WEB_PUSH_SUBJECT=""` com o comando de
  geração e o que acontece sem eles.
- `docs/PRE-PRODUCTION.md`, em "Pendências registradas pelo pipeline": seção "Push no celular (spec
  `web-push-notifications`)" com a seção 10.11 abaixo.
- `docs/ARCHITECTURE.md`, "Escopo de dados": `pushSubscription` ao lado de `runner` como registro da
  pessoa.
- `docs/SECURITY.md`: a lista fechada de hosts de push e o endpoint como segredo, se o arquivo tiver seção
  de dados sensíveis (o `/develop` confere).

### 10.10 Lista fechada de arquivos

| Arquivo | Ação |
|---------|------|
| `packages/sdk/src/types/notification/push.ts` | novo |
| `packages/sdk/src/types/notification/index.ts` | export |
| `packages/sdk/src/actions/pushSubscription/action.ts` | novo |
| `packages/sdk/src/client/index.ts` | registrar |
| `apps/api/env.ts` · `apps/api/.env.example` · `apps/api/instrumentation.ts` | env e aviso de boot |
| `apps/api/(shared)/lib/web-push/web-push-config.ts` | novo |
| `apps/api/(shared)/lib/web-push/web-push-crypto.ts` | novo |
| `apps/api/(shared)/lib/web-push/web-push-send.ts` | novo |
| `apps/api/(shared)/lib/web-push/push-endpoint.ts` | novo |
| `apps/api/(shared)/lib/web-push/schedule-push.ts` | novo |
| `apps/api/(shared)/lib/push-notifications.ts` | novo |
| `apps/api/(shared)/lib/notifications.ts` | `notificationDocumentId`, retorno de `emitNotificationQuietly` |
| `apps/api/(shared)/lib/board-notifications.ts` | `schedulePush` em `emitBoardNotifications` |
| `apps/api/(shared)/mappers/push-subscription.mapper.ts` | novo |
| `apps/api/(shared)/repositories/push-subscription.repository.ts` | novo |
| `apps/api/(shared)/validation/push-subscription.schema.ts` | novo |
| `apps/api/app/(routes)/push-subscriptions/route.ts` · `[id]/route.ts` | novos |
| `apps/api/__tests__/fakeFirestore.ts` | operador `in` |
| `apps/api/__tests__/*` | testes da seção 8 |
| `apps/app/public/sw.js` | novo |
| `apps/app/app/manifest.ts` | novo |
| `apps/app/shared/lib/webPush.ts` | novo |
| `apps/app/shared/lib/queryKeys.ts` | chave |
| `apps/app/.../account/(hooks)/useListPushSubscriptions.ts` · `usePushSubscriptionCrud.tsx` | novos |
| `apps/app/.../account/(components)/AccountPushDevices.tsx` · `PushDeviceList.tsx` | novos |
| `apps/app/.../account/(components)/AccountTabs.tsx` | seção na aba |
| `apps/app/shared/components/ui/ProfileDropdown.tsx` | cancelar inscrição ao sair |
| `apps/app/__tests__/*` | testes da seção 8 |
| `packages/internationalization/translations/apps/app/pages/common/account.ts` | bloco `push` |
| `packages/internationalization/translations/packages/shared/utils.ts` | quatro `apiErrors` |
| `docs/PRE-PRODUCTION.md` · `docs/ARCHITECTURE.md` (· `docs/SECURITY.md`) | pendência e escopo |

### 10.11 Ordem de implementação e de commit

| # | Commit | Arquivos |
|---|--------|----------|
| 1 | `feat(sdk): add push subscription contract and actions` | tipos, action, client |
| 2 | `feat(api): add web push protocol with node crypto` | `web-push-config`, `web-push-crypto`, `web-push-send`, `push-endpoint`, env, `.env.example`, `instrumentation.ts` + testes de cifra, VAPID, config e envio |
| 3 | `feat(api): add push subscription routes` | mapper, repositório, schema, duas rotas + testes de schema, mapper e rotas |
| 4 | `feat(api): push board notices to subscribed devices` | `schedule-push`, `push-notifications`, `notifications.ts`, `board-notifications.ts`, `fakeFirestore.ts` + testes de envio, de board e de orçamento de leitura |
| 5 | `feat(app): add push service worker and web app manifest` | `public/sw.js`, `app/manifest.ts` + teste do worker (e o override do Biome, se precisar) |
| 6 | `feat(app): manage push devices in account notifications` | `webPush.ts`, `queryKeys`, hooks, componentes, `AccountTabs`, `ProfileDropdown` + testes |
| 7 | `feat(internationalization): add push devices copy and api errors` | `account.ts`, `utils.ts` |
| 8 | `docs: record web push setup and data scope` | `PRE-PRODUCTION.md`, `ARCHITECTURE.md` (e `SECURITY.md`) |
| 9 | `docs(features): web-push-notifications` | `docs/features/web-push-notifications/` |

O commit 6 não compila sem o 7 (as chaves de copy). Como a regra manda i18n depois do app, os dois sobem
juntos no mesmo push; o `/develop` implementa i18n antes de rodar o typecheck do app.

### 10.12 Env e pré-requisitos manuais (vão para o `PRE-PRODUCTION.md`)

| Variável | App | Obrigatória? | Sem ela |
|----------|-----|--------------|---------|
| `WEB_PUSH_VAPID_PRIVATE_KEY` | api | não | Push desligado, seção escondida, `POST` 503. No emulador vale a chave de desenvolvimento. |
| `WEB_PUSH_SUBJECT` | api | não | `sub` usa `NEXT_PUBLIC_APP_URL`. A Apple exige `https:` ou `mailto:` no `sub`. |

O app não ganha variável: a chave pública vem do `GET /push-subscriptions`.

Pendências para o `PRE-PRODUCTION.md`:

- [ ] Gerar a chave privada VAPID uma vez, sem dependência:
      `node -e "console.log(require('node:crypto').generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'}).d)"`
- [ ] `WEB_PUSH_VAPID_PRIVATE_KEY` na Vercel da API (produção e preview, se o preview for usar push).
- [ ] `WEB_PUSH_SUBJECT` com uma URL `https:` do painel ou um `mailto:` de contato, se `NEXT_PUBLIC_APP_URL`
      não for `https:`.
- [ ] Trocar a chave apaga todas as inscrições no envio seguinte: cada pessoa ativa de novo em cada
      dispositivo.
- [ ] Verificação no aparelho: Android com Chrome e iPhone com o board na Tela de Início (iOS 16.4+).
      Ativar na conta, fechar o navegador, fazer um agente chamar `ask` e conferir que o push chega e que
      o toque abre o card na pergunta. Depois remover o dispositivo e conferir que o próximo push não
      chega.
- [ ] No iPhone, confirmar que o login com GitHub funciona dentro do app da Tela de Início (popup). Se
      não voltar, abrir spec para login por redirecionamento no modo standalone.

Rollback: reverter os commits. A coleção `pushSubscription` fica órfã e sem leitor; apagar é script
avulso.

## Perguntas em aberto

### (A) Produto, escopo ou dependência

Nenhuma pergunta ficou aberta. A única candidata foi decidida pela `.claude/cycle-policy.md` (§2: "não
adotar dependência nova sem passar pelo relatório; implemente com o que já existe no repo"), e o
blueprint já segue essa escolha:

1. **Como implementar o protocolo Web Push (VAPID + cifra do payload)?** Decidido: `node:crypto`.
   - `node:crypto`, sem dependência nova (**adotado**). Medido: reproduz byte a byte o vetor do
     Apêndice A da RFC 8291 no Node do repositório, e o vetor vira teste.
   - Pacote `web-push` do npm. Menos código nosso, mais uma dependência com transitivas para manter.
   - Push sem payload, com o worker buscando o texto. Exige rota nova no app com cookie, mostra texto
     genérico quando a sessão vence e não sabe qual notificação abrir.

### (B) Técnicas com recomendação clara (aplicar e registrar)

1. Push sai de `emitBoardNotifications`, só para notificação `"created"` dos três tipos; duplicada não
   manda push.
2. Envio em `after()` do Next, com timeout de 5 s por dispositivo e `Promise.allSettled`; fora de
   request, executa sem espera.
3. Uma variável só (`WEB_PUSH_VAPID_PRIVATE_KEY`), pública derivada; `WEB_PUSH_SUBJECT` opcional com
   reserva em `NEXT_PUBLIC_APP_URL`. Valor `""` é ausência.
4. Chave pública entregue pelo `GET /push-subscriptions`; o app não ganha env e esconde a seção com
   `publicKey: null`.
5. Chave VAPID de emulador fixa e pública, só com `FIRESTORE_EMULATOR_HOST` preenchido, como
   `credentials-key.ts`.
6. Id do documento = SHA-256 do endpoint; reinscrever sobrescreve; outra conta no mesmo navegador assume
   a inscrição.
7. Remoção apaga de verdade (desvio do soft delete) e o endpoint fica sem cifra em repouso.
8. Lista fechada de hosts de push (FCM, Mozilla, Apple, Windows) no `POST`, contra SSRF.
9. Teto de 10 dispositivos por pessoa (409 `PUSH_SUBSCRIPTION_LIMIT_REACHED`).
10. Inscrição com chave VAPID diferente da atual não recebe envio e é apagada, como as que respondem
    404/410.
11. Texto do push renderizado na API com o mesmo dicionário do sino; URL `/pt-br/boards/{id}/cards/{slug}`.
    A interpolação repete a do app (dois lugares, abaixo do limite de três da política).
12. `tag` do push = id da notificação, o mesmo do aviso da aba aberta, para não duplicar.
13. Service worker só com `push` e `notificationclick`, sem texto de reserva próprio; payload ilegível
    mostra o host como título.
14. Manifesto com o ícone de 192 px existente; ícone de 512 px fica fora (o push não depende dele).
15. "Sair" no menu de perfil cancela a inscrição local deste navegador, sem bloquear a saída.
16. Sem prefetch RSC da lista: a seção depende do estado do navegador.
17. Operador `in` no `fakeFirestore.ts` para o teste de orçamento de leitura; nenhum teste de emulador.

## Referências não lidas

- O `package.json` do pacote `web-push` no npm: a análise rodou sem rede, então a lista de dependências
  transitivas da alternativa (a) não foi conferida.
