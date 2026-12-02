# Relatório de QA: push no celular e com a aba fechada

Branch `feat/web-push-notifications`. Os critérios e o roteiro manual estão em `test/criterios-aceite.md`.
Resultado: sem defeito bloqueante. Um achado 🟡 (aviso do Edge) e o que depende de aparelho real fica 🔒.

## Defeito de código (🟡, não bloqueia)

- A correção do review em `apps/api/instrumentation.ts` não eliminou o aviso do Turbopack
  `node:crypto is not supported in the Edge Runtime`. Ele aparece em `pnpm --filter api build` e em todo
  compile do `next dev`.
- O `import()` de `web-push-config` está dentro de `warnOnDisabledWebPush`, que é chamada por `prepareServer`,
  fora do bloco `NEXT_RUNTIME === "nodejs"` de `register`. O bundler do Edge segue o import mesmo assim.
- Sugestão: mover o import para dentro desse bloco ou para `instrumentation-node.ts`. Não foi testada.
- No runtime Node a feature funciona: o log de boot `[push] ... switched off` saiu certo.

## Ambiente

- JDK 21 via `JAVA_HOME=/opt/homebrew/opt/openjdk@21`; o padrão da máquina é o 17.
- `pnpm --filter api build` falha sem `FIREBASE_ADMIN_*` (exigência do `env.ts`, fora deste diff). Com valores
  de mentira termina com exit 0 e as rotas `/push-subscriptions` aparecem no mapa.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 131 arquivos, 1112 testes ok (6 novos) |
| `pnpm --filter api test` | 142 arquivos, 1816 testes ok |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes ok |
| `pnpm --filter api test apiErrorCodes` | 2 testes ok |
| typecheck de `app`, `api` e `@repo/sdk` | ok |
| `pnpm check` | ok |
| `pnpm test` na raiz | 14 de 14 tasks, 0 em cache; `test:emulator` com 12 arquivos e 175 testes |

Testes criados ou alterados, todos no nível barato (jsdom e `node:vm`):

- `apps/app/__tests__/serviceWorker.test.ts`: dois casos de `navigate()` rejeitando, com `openWindow` no caminho e
  sem `focus`.
- `apps/app/__tests__/profileDropdownPushSignOut.test.tsx`: `unsubscribeThisDevice` roda antes de `signOut`.
- `apps/app/__tests__/pushDeviceList.test.tsx`: data formatada e remoção.

Nenhum teste de emulador novo: as rotas já têm teste com repositório e guard mockados. O caso de
`unsubscribeThisDevice` rejeitando foi descartado porque o contrato da função é nunca rejeitar.

## Veredito dos itens "Verificar no `/test`"

| # | Veredito |
|---|----------|
| 1 | 🟡 parcial. O aviso do Edge persiste. O aviso de boot funciona (`next start` com chave inválida) |
| 2 | 🔒 clique real. Medido: a aba que registrou o worker tem `controller=false` e vira `true` depois de recarregar. O comportamento do clique está nos testes novos do `serviceWorker.test.ts` |
| 3 | ✅ claro, escuro e 375 px |
| 4 | ✅ permissão `denied`: toast "Não foi possível ativar neste navegador. Tente de novo.", botão liberado; depois de recarregar, vira mensagem de bloqueio sem botão |
| 5 | ✅ POST 201 (cinco campos, sem endpoint), remoção pela tela, GET vazio. 400 `PUSH_ENDPOINT_NOT_ALLOWED` para `http:`, porta 8443 e host alheio. 404 `PUSH_SUBSCRIPTION_NOT_FOUND` para id de outra conta e para id inexistente. 401 sem token. 409 `PUSH_SUBSCRIPTION_LIMIT_REACHED` no 11º |
| 6 | ✅ na API: `next start` com chave `invalida` dá `publicKey: null` no GET e 503 `WEB_PUSH_NOT_CONFIGURED` no POST. A tela sem a seção só por teste unitário |
| 7 | ✅ `/sw.js` 200; manifesto 200, `display: standalone`, `start_url /pt-br/boards` |
| 8 | ✅ `workerStart` = 0 na navegação e em 0 de 52 recursos, com o worker controlando a página |
| 9 | ✅ `<link rel="manifest">` presente |
| 10 | ✅ parcial: "Sair" encerra a sessão e o menu manteve o layout. A ordem cancelar-inscrição e `signOut` está no teste novo. 🔒 inscrição real |
| 11 | ✅ `[push] sent delivered=0 gone=1 failed=0` depois da resposta de `GET /boards/.../cards`, documento apagado e consulta `userId in` rodando no emulador |
| 12 | 🔒 aparelho e serviço de push reais (já em `docs/PRE-PRODUCTION.md`) |

## Lacunas herdadas

- Consulta `userId in [...]`: fechada pela medição do item 11.
- `schedulePush` com `after()`: fechada (item 11).
- `PushDeviceList` com data formatada: fechada (`pushDeviceList.test.tsx`).
- `ProfileDropdown` antes de `signOut`: fechada (`profileDropdownPushSignOut.test.tsx`).
- `navigate()` rejeitando no worker: fechada (`serviceWorker.test.ts`).
- `instrumentation.ts` com import sob demanda: fechada com ressalva. A suíte da API passa, mas o aviso do Edge
  continua.
- Os 🟢 abertos da revisão (corpo da resposta não cancelado, prefixo de `WEB_PUSH_SUBJECT`, `p256dh` fora da
  curva, `cardTitle` sem corte, carregamento em texto): seguem abertos, sem bloquear.

## Validação visual

Feita em claro, escuro e 375 px, com a pilha própria. Prints em `test/e2e/01` a `13`, que o `.gitignore`
descarta; a evidência é o texto acima.

Não validado: seção com `publicKey: null`, estado "iPhone fora da Tela de Início", "navegador sem suporte" e
"Este dispositivo" com inscrição real.
Nenhum print foi enviado ao board: o `agent-board-upload` não existe nesta sessão.

## Pilha

- Portas: app 57019, api 57020, auth 57021, firestore 57022, firestore websocket 57023, storage 57024, hub 57025,
  logging 57026. Um `next start` extra usou a 57381 e foi encerrado pelo PID iniciado.
- `pnpm stack:down` liberou as oito portas; `lsof` confirmou que nenhuma, nem a 57381, seguia ouvindo.
- Estado de dev: só no emulador (conta do seed e uma conta de QA). Nada em projeto Firebase real.

## Follow-ups

- Decidir se o aviso do Edge precisa de correção antes do merge (mover o import para o bloco `nodejs`).
- Item 12 e os estados de tela não medidos dependem de aparelho e serviço de push reais.
