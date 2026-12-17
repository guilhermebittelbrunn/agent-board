# Revisão: aceitar a recomendação pela notificação

Escopo: `git diff origin/main...HEAD` na branch `feat/ask-reply-from-notification` (37 arquivos, 12 commits). Revisão
feita em modo board, dentro de um ciclo, sem perguntas.

## Branch

- `feat/ask-reply-from-notification`, reutilizada. No modo board o nome vem do `branchPattern` do board, e o revisor
  não renomeia nem cria branch.
- Não é protegida. A base `origin/main` já estava mergeada e o working tree estava limpo no início da revisão.
- Regex de `.claude/rules/git-commits.md`: passa. O padrão aceita `feat/<title>` sem prefixo de projeto, e a feature
  toca vários apps.

## Resultado

Nenhum achado bloqueante e nenhuma correção de código aplicada. Os gates estáticos passam. A feature segue para o
`/test` com a lista "Verificar no `/test`" abaixo.

## Revisão: ask-reply-from-notification

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/app/app/api/push-replies/route.ts:34` + `apps/api/proxy.ts:64` + `packages/security/index.ts:66`: o limite de
  taxa da API conta por endereço de origem e por ator. A chamada a `/push-replies` sai do servidor do app, sem
  `Authorization`, então todo clique de todo usuário chega com o endereço do app e o ator `anonymous`. Quem mandar uns
  60 POSTs por minuto com token inventado para `/api/push-replies` do app (rota aberta, sem limite próprio) pode
  esgotar esse orçamento, e os cliques legítimos recebem `AUTH_RATE_LIMITED`. O dano é pequeno: o service worker abre
  o card e a pessoa responde por lá. A gravidade real depende de dois fatos fora do código: se o `ARCJET_KEY` está
  configurado em produção e quantos endereços de saída as funções do app usam na Vercel. Sem correção nesta etapa.
  Repassar o IP do cliente exigiria a API confiar num cabeçalho vindo do app, e isso é decisão de desenho, não um
  ajuste.
- `packages/kanban-contract/src/notificationReply.ts:5` e `apps/app/public/sw.js:2`: a string
  `accept-recommendation` existe nos dois lugares e nenhum teste compara uma com a outra. O handoff já registra isso
  como lacuna. O `sw.js` é JavaScript servido como arquivo estático e não importa o pacote, então a duplicação em si é
  aceitável.

### 🟢 Sugestão / nit

- `apps/app/app/api/push-replies/route.ts:24`: `request.json()` lê o corpo inteiro sem limite de tamanho. A API
  recusa token acima de 256 caracteres (`push-reply.schema.ts`) e corpo acima de 100 KiB, mas o route handler do app
  já carregou tudo antes de repassar. O limite da plataforma (Vercel) cobre o caso extremo.
- `apps/api/(shared)/lib/push-notifications.ts:117`: o payload do push agora leva o título do card até três vezes
  (título, corpo e `doneBody`), o rótulo duas vezes, a prévia da pergunta (160 caracteres) e o token. Com textos
  normais fica bem abaixo dos cerca de 4 KB que o Web Push aceita. Só um título e um rótulo no máximo de tamanho e
  cheios de emoji chegariam perto, e aí o push não seria entregue nem sem botão.
- `apps/api/app/(routes)/push-replies/route.ts:50`: o token é gasto antes de conferir perfil, papel e card. Uma falha
  passageira (GitHub fora no `resolveBoardAccess`, erro do Firestore na resposta) queima o token, e a pessoa responde
  pelo card. É o comportamento que o plano pede e que o comentário da rota descreve. A ordem inversa abriria uma janela
  entre a checagem e o consumo.
- `packages/internationalization/translations/apps/app/shared/notifications.ts:88`: `failedBody` diz "Toque para
  abrir o card", e no desktop o gesto é clique. É copy de produto e fica como está.

### ✅ OK

Contrato e SDK:

- `canReplyFromNotification` e `recommendedReplyOf` ficam em `@repo/kanban-contract`, com teste. Os exports são
  novos, então a mudança não afeta quem já importa o pacote.
- `PushReplyActions` segue o padrão do SDK: `client.request<Response<T>>` devolve `data.data`, a action está
  registrada no `Client`, os tipos ficam em `src/types/notification/`, o erro do axios sobe cru e não há string de
  produto.

Refatoração da rota `answers`:

- O comportamento não mudou. O helper `answerCardQuestions` faz a mesma sequência de antes:
  `cardEventRepository.answer`, depois `resumeAfterAnswer` num `try/catch` que só registra o nome do erro, com os
  mesmos status por código. A única troca é `slug: ctx.params.slug` por `card.slug`, e o card veio de
  `findBySlug(ctx.board.id, ctx.params.slug)`, logo os dois valores são iguais.
- Só as duas rotas chamam `cardEventRepository.answer` e `resumeAfterAnswer`.

Token:

- O segredo tem 32 bytes de `randomBytes` em base64url. O documento guarda só o SHA-256 em hex (`secretHash`), e o
  token em claro existe apenas no retorno de `issue` e no payload do push, que o Web Push cifra.
- A comparação usa `matchesRunToken` (`timingSafeEqual` sobre os hashes, `push-reply-token.repository.ts:73`). Id
  fora do formato é recusado antes da leitura (regex em `push-reply-token-format.ts` e `isUsableDocumentId`).
- O consumo é atômico. Leitura, segredo, validade e uso acontecem dentro de `runTransaction` (linhas 65 a 83). A
  validade de 24 h é checada no servidor (linha 77) e não depende da política de TTL.
- Segredo errado devolve `PUSH_REPLY_TOKEN_INVALID` antes de olhar `usedAt`, então quem não tem o token não descobre
  se ele foi usado.
- Clique duplo tem duas travas: o consumo do token e a transação de `cardEventRepository.answer`, que recusa com
  `CARD_QUESTIONS_NOT_PENDING` quando a pergunta já foi fechada.

Rota `POST /push-replies`:

- Embrulhada em `withFirestoreQuota`, sem `export async function`. O corpo passa por `parseRequestJson` e
  `parseAcceptPushReply` (Zod, com o limite numa constante).
- Depois do consumo, a rota relê o perfil (`userRepository.findById`), resolve o papel efetivo atual com
  `resolveBoardAccess({ capability: "answer" })` e confere que o card pertence ao board (`card.boardId !==
  access.board.id` devolve 404). A opção respondida vem do documento do token e não do cliente.
- Todos os erros saem como `{ error: { code } }`. Os três códigos novos da API e o `PUSH_REPLY_UNAVAILABLE` do app
  estão em `apiErrors`.
- O token não aparece em log. O único `logEvent` novo no envio (`push-notifications.ts:159`) registra só o nome do
  erro.

Route handler do app:

- Não funciona como proxy aberto. O caminho é fixo (`pushReply.accept`, `/push-replies`) e a base vem da env. Do
  corpo só sai o campo `token`, e nenhum cookie nem `Authorization` é repassado.
- O `proxy.ts` do app deixa `/api/*` passar sem sessão e sem redirecionar para o locale, e o CSP do worker tem
  `connect-src 'self'`, então o `fetch` do `sw.js` chega à rota.
- A API aceita a chamada servidor a servidor: sem `Origin` e sem cookie, `isUnprovenCookieWrite` não barra.

Envio do push:

- O botão só vai para quem pode responder (`canAnswerQuestions`, `board-notifications.ts:81`). O membro que ainda não
  passou pela checagem do GitHub cai no papel do board, mesma regra de `reachesBoard`. A rota confere o papel de novo
  na hora do clique.
- `reply` não é gravado na notificação: `emitNotification` monta o documento campo a campo. O token sai só para aviso
  recém-criado (não duplicado) e só para quem tem dispositivo com a chave VAPID atual.
- `firestore.rules` nega tudo ao cliente por padrão (`match /{document=**}`), o que cobre a coleção nova
  `pushReplyToken`. A política de TTL está em `firestore.indexes.json` e listada em `docs/PRE-PRODUCTION.md`.

Service worker:

- `fetch` com `credentials: "omit"`, timeout de 8 s e fallback para abrir o card. Se nem o card abre, aparece um
  aviso que leva ao card no próximo toque. A ação só roda para URL da própria origem, porque a checagem de origem
  continua antes.
- Não há DOM. Os textos da notificação vêm do dicionário, resolvidos na API. A revisão de UI (`web-design-guidelines`)
  se limitou a esses textos.

Convenções e escopo:

- Nenhum comentário cita o fluxo, nenhum `console.log` entrou e não há string de UI solta.
- Repositório estende `BaseRepository` com o mapper no `super`. O mapper exporta uma instância e usa lista fechada de
  chaves no `toPersistence`.

Spec: o corte de MVP está entregue no código. A divergência que existe já está registrada no `STATE.md` (decisão D3
do plano): a spec dizia "SDK: nenhum" e "o service worker chama a rota direto". O `sw.js` chama
`/api/push-replies` no próprio app, e esse route handler repassa pela action nova do SDK, porque o worker não conhece
a URL da API.

### 👁 Verificar no `/test`

Em ordem de risco. A primeira sustenta o critério "clicar duas vezes não gera duas execuções".

1. Disputa real do token. O teste de emulador não rodou no develop (JDK 17). Repro: `pnpm stack:run pnpm --filter api
   test:emulator` com JDK 21, arquivo `pushReplyToken.emulator.test.ts`. Esperado: dos 8 cliques simultâneos, um
   `ok: true` e sete `PUSH_REPLY_TOKEN_USED`.
2. Clique ponta a ponta em Chrome desktop contra o emulador: push ativado, agente chama `ask` com uma pergunta e
   `recommended`, `complete_stage` com `needs_input`, clique em "Aceitar recomendação". Conferir a notificação
   "Resposta enviada", a resposta no card com o login da pessoa e a etapa de volta à fila ou rodando. É o único ponto
   em que `emitBoardNotifications` real alimenta `pushNotifications` real, já que os testes unitários mockam um ou
   outro.
3. Dois cliques com o mesmo token, pelo app: `POST /api/push-replies` duas vezes. A segunda devolve
   `409 PUSH_REPLY_TOKEN_USED` e o card tem uma execução só. O token não entra no relatório.
4. Pergunta respondida pela tela e depois o botão: `409 CARD_QUESTIONS_NOT_PENDING`, e o worker abre o card.
5. Sem botão: duas perguntas na mesma etapa, uma pergunta sem `recommended` e um membro `viewer`. Os três recebem a
   notificação de hoje, sem `actions`.
6. Documento `pushReplyToken/<id>` no emulador: `expiresAt` e `usedAt` como `Timestamp`, `secretHash` com 64
   caracteres hex e nenhum campo com o segredo.
7. Fallback lento: com a API demorando mais de 8 s (ou fora do ar), o worker abre o card. No Firefox, se a janela não
   abrir, aparece "Não deu para responder pela notificação" e o toque nela abre o card.
8. Limite de taxa compartilhado (achado 🟡): com a pilha local e o `ARCJET_KEY` ausente, o limite nem roda. Registrar
   como não verificável localmente e deixar para a verificação de produção do `docs/PRE-PRODUCTION.md`.
9. Celular real, Firefox e a política de TTL publicada ficam para depois do deploy (`docs/PRE-PRODUCTION.md`).

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| Nenhum teste liga o `emitBoardNotifications` real ao `pushNotifications` real (do handoff) | Continua aberta. Coberta pelo item 2 acima, não por teste automatizado. |
| `ACCEPT_RECOMMENDATION_ACTION` e a string do `sw.js` podem divergir (do handoff) | Continua aberta. Um teste que lê o `sw.js` e compara com a constante do contrato resolve, no mesmo estilo do `serviceWorker.test.ts`. |
| Teste de emulador escrito e não rodado (do handoff) | Continua aberta. Item 1 acima. |

A rota da API, o repositório, o helper, o route handler do app e o `sw.js` têm unitários cobrindo caminho feliz e cada
código de erro. A revisão não achou outro caminho sem teste.

## Decisões tomadas sem você

- `least_impact` (técnica): o limite de taxa compartilhado fica sem correção nesta etapa. Repassar o IP do cliente à
  API muda uma fronteira de confiança e não é um ajuste pequeno, e o efeito do abuso é só abrir o card.
- `least_impact` (técnica): os três 🟢 ficam como estão.
- `repo_pattern` (técnica): a branch é a do board e não foi renomeada.

Nenhuma decisão de produto.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk --filter=@repo/internationalization` | 5 de 5 sem erros |
| `pnpm check` | 1566 arquivos, sem diagnósticos |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

A revisão não rodou a suíte Vitest, que é do `/test`. A contagem do develop está no handoff.

## Plano de commits

Sem correções de código, o plano tem um commit só:

1. `docs(features): ask-reply-from-notification review`
   - `docs/features/ask-reply-from-notification/review/review.md`
   - `docs/features/ask-reply-from-notification/STATE.md`

Commits realizados: só o commit `docs(features): ask-reply-from-notification review`, com este arquivo e o `STATE.md`, enviado ao remoto na branch `feat/ask-reply-from-notification`.
