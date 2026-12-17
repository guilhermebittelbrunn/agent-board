# Plano: aceitar a recomendação do agente direto da notificação

- **Spec:** [`specs/features/ask-reply-from-notification.md`](../../../../specs/features/ask-reply-from-notification.md)
- **Branch:** `feat/ask-reply-from-notification`
- **Modo:** board, dentro de um ciclo. Ninguém responde perguntas nesta rodada; as decisões estão na seção 13,
  cada uma com a regra que a sustenta.

## Etapa 1: análise

### 1. Contexto

Quando o agente chama `ask`, a etapa fecha como `needs_input`, o card fica em `waiting_input` e cada membro
recebe a notificação "O agente tem perguntas". No celular, o toque só abre o card. Quem confia na
recomendação ainda precisa carregar o board, abrir o card, ler a pergunta e clicar a opção.

**Objetivo:** quando a etapa parou com uma pergunta só e essa pergunta traz `recommended`, o push mostra a
pergunta, o rótulo da opção recomendada e um botão "Aceitar recomendação". O botão responde a pergunta em nome
de quem recebeu o push, e o board redispara a etapa pelo mesmo caminho da tela.

**Corte de MVP (da spec, sem mudança):**

1. Com `needs_input`, uma pergunta, `recommended` definido e fora de ciclo, o push traz a pergunta e o rótulo
   recomendado no corpo e o botão "Aceitar recomendação".
2. O botão chama a API com um token de uso único, ligado ao card, à pergunta e à pessoa, que vence em 24 horas.
   A API confere o papel efetivo atual da pessoa antes de responder.
3. A resposta entra no card como se viesse da tela (autor, opção, horário) e a etapa é redisparada pelo
   caminho normal.
4. Pergunta já respondida, token vencido ou papel insuficiente devolvem `error.code`, e o service worker abre o
   card.
5. Navegador sem suporte a botões mostra a notificação de hoje.

**Fora de escopo (da spec):** responder com outra opção ou com texto livre pela notificação; várias perguntas
na mesma etapa (o push continua só abrindo o card). Também fica fora: mudar a notificação dentro do app (o sino),
que segue com o texto de hoje; revogar tokens já entregues quando a pessoa remove o dispositivo ou sai da conta
(o token vence em 24 horas e a checagem de papel roda no consumo).

**Apps impactados:** `packages/kanban-contract`, `apps/api`, `packages/sdk`, `apps/app` (`public/sw.js` e um
route handler), `packages/internationalization`, `firestore.indexes.json` (TTL) e `docs/PRE-PRODUCTION.md`.

**Guard:** a rota nova da API não usa `requireSessionApi`. O service worker não tem cookie nem bearer do
Firebase; o token de uso único é a credencial, como o run token em `requireAgentApi`
(`apps/api/(shared)/lib/agent-contract/agent-guard.ts:110-156`). Depois de validar o token, a rota chama
`resolveBoardAccess` com a capacidade `answer` (`apps/api/(shared)/lib/board-access.ts:177-260`), a mesma função
que o `requireBoardApi` usa (`apps/api/app/(guards)/board.ts:38-52`). O papel efetivo é o atual, conferido no
GitHub naquele momento (regra de ouro 13).

### 1.1 Fontes e conferência da spec

| Afirmação da spec | No código | Situação |
|---|---|---|
| `sw.js:11` chama `showNotification` sem `actions` | `apps/app/public/sw.js:11-17` | Correto |
| `sw.js:43` só abre ou foca a URL | `apps/app/public/sw.js:43-57` | Correto |
| `agentContract.ts:60` tem `recommended` opcional | `packages/kanban-contract/src/agentContract.ts:60-65` (`questionSchema`, índice 0 a 3) | Correto |
| `board-notifications.ts:307` notifica a etapa que fechou | `notifyStageResult` em `apps/api/(shared)/lib/board-notifications.ts:307-350` | Correto |
| SDK: nenhum impacto | O service worker não tem como saber a URL da API (ver 1.2). A chamada passa por um route handler do app, que usa o SDK | Desvio técnico, decisão D3 |

Fatos de que o plano depende:

- **Responder pela tela hoje.** `POST /boards/[id]/cards/[slug]/answers`
  (`apps/api/app/(routes)/boards/[id]/cards/[slug]/answers/route.ts:26-80`), sob `requireBoardApi("answer")`.
  O handler chama `cardEventRepository.answer` (`apps/api/(shared)/repositories/card-event.repository.ts:357-436`),
  que numa transação confere `card.pendingAsk.eventId === questionEventId` com `planAnswer`
  (`apps/api/(shared)/lib/card-events.ts:146-176`), grava o evento `answer` com `author: personAuthor(profile)`
  (`card-events.ts:124-130`), marca `answeredByEventId` na pergunta e zera `pendingAsk`. Depois chama
  `resumeAfterAnswer` (`apps/api/(shared)/lib/orchestrator/orchestrator.ts:654-697`) e registra no log, sem
  falhar, se o redisparo der erro.
- **Idempotência que já existe.** Uma segunda resposta encontra `pendingAsk === null` e recebe
  `CARD_QUESTIONS_NOT_PENDING` (409). `resumeAfterAnswer` só dispara com `state === "waiting_input"`,
  `activeRunId === null` e `pendingAsk === null` (`orchestrator.ts:661-669`); depois do primeiro disparo o card
  tem execução ativa e o segundo chamado não faz nada. Com isso, dois cliques não geram duas execuções mesmo sem
  o token. O token de uso único é uma segunda trava.
- **Perguntas no card.** `pendingAsk = { eventId, stageKey, count }` (`packages/kanban-contract/src/cardEvent.ts:55-60`),
  gravado por `appendAgentEvent` (`card-event.repository.ts:226-266`). O texto das perguntas fica no evento
  `question` (`CardEventDTO.questions`, `packages/sdk/src/types/board/cardEvent.ts:74`).
- **Ciclo.** Dentro de um ciclo o agente não pode chamar `ask`: a API recusa com `AGENT_ASK_IN_CYCLE`
  (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:250`). O card guarda `cycleId`
  (`apps/api/(shared)/mappers/card.mapper.ts:642`).
- **Push hoje.** `emitBoardNotifications` (`board-notifications.ts:112-155`) grava uma notificação por
  destinatário e agenda `pushNotifications` em `after()` (`schedulePush`, `web-push/schedule-push.ts`).
  `pushNotifications` (`apps/api/(shared)/lib/push-notifications.ts:83-151`) monta **um payload por destinatário**
  (`pushable.flatMap(input => …)`, linha 102) e o manda a todos os dispositivos daquela pessoa. O envio já é por
  pessoa, então o token por pessoa não muda a forma do envio: só o conteúdo do payload. Duas notificações da
  mesma pessoa em dois dispositivos levam o mesmo token, e o primeiro clique o consome.
- **Texto do push.** O título e o corpo saem do dicionário em pt-br, na API
  (`push-notifications.ts:53-80`, `globalTranslations[locale].apps.app.shared.notifications`,
  `packages/internationalization/translations/apps/app/shared/notifications.ts:22-77`). O service worker não tem
  dicionário: mostra o que o payload traz. O rótulo do botão segue o mesmo caminho.
- **Precedente de token.** `mintRunToken`/`hashRunSecret`/`matchesRunToken`
  (`apps/api/(shared)/lib/agent-contract/run-token.ts:7-33`): segredo de 32 bytes em base64url, só o SHA-256
  gravado, comparação com `timingSafeEqual`. O formato `kbr_<id>_<segredo>` e o parser ficam num arquivo sem
  `node:crypto` (`run-token-format.ts:1-25`).
- **TTL.** As coleções com vida curta usam `expiresAt` com política de TTL em `fieldOverrides`
  (`firestore.indexes.json:124-160`). As regras do Firestore negam tudo ao cliente (`firestore.rules:32-34`), então
  uma coleção nova já nasce fechada.
- **Orçamento de leitura.** `boardNotificationsReadBudget.test.ts:98-160` fixa as leituras de `notifyStageResult`.
  A pergunta só será lida quando `pendingAsk.count === 1` e `cycleId === null`; o caso de teste existente
  (`waiting_input` sem `pendingAsk`) continua com a mesma lista.

### 1.2 Origem, CORS e de onde vem a URL

O service worker roda na origem do app (3000) e a API está em outra (3002). Três caminhos foram avaliados:

| Caminho | Problema |
|---|---|
| Service worker chama a API com URL absoluta vinda no payload | A API não conhece a própria URL pública: `API_PUBLIC_URL` é opcional e existe só para o executor na nuvem (`apps/api/env.ts:31-33`, vazio em `apps/api/.env.example:73`), e `NEXT_PUBLIC_API_URL` não é variável da API. Além disso a CSP do `sw.js` (aplicada pelo `apps/app/proxy.ts:58-66` e `:185-196`) só libera `connect-src` para `'self'` e `NEXT_PUBLIC_API_URL`; se `API_PUBLIC_URL` diferir, a chamada cai. Pediria variável nova em produção. |
| Registrar `/sw.js?api=<url>` | Quem já está inscrito continua com o `sw.js` sem a query até reinscrever (`apps/app/shared/lib/webPush.ts:96-97` só registra ao ativar). |
| **Service worker chama `/api/push-replies` na própria origem; um route handler do app repassa à API pelo SDK** | Nenhuma variável nova, sem CORS, `connect-src 'self'` já liberado (`packages/security/middleware.ts:104`), e o `proxy.ts` do app deixa `/api/*` passar sem sessão (`apps/app/proxy.ts:183-189`). |

Fica o terceiro. A exceção à regra de ouro 1 se resume a isto: `public/sw.js` faz `fetch` para
`/api/push-replies`, um caminho relativo da própria origem. O `sw.js` é JavaScript puro servido como arquivo
estático e não importa módulos do monorepo, então não tem como usar o SDK. Nenhuma URL da API aparece no
service worker; quem fala com a API é o route handler, pelo `Client` do `@repo/sdk` com
`process.env.NEXT_PUBLIC_API_URL`, como `apps/app/lib/server/apiServerClient.ts:14-29` já faz.

### 2. Dados (Firestore)

#### 2.1 Coleção `pushReplyToken` (nova)

| Campo | Tipo | Default | `null`? | Por quê |
|---|---|---|---|---|
| `userId` | string | | não | Quem recebeu o push; vira o autor da resposta |
| `boardId` | string | | não | Para `resolveBoardAccess` |
| `cardId` | string | | não | Card da pergunta |
| `questionEventId` | string | | não | Evento `question` que o token responde |
| `option` | number | | não | Índice recomendado no momento do envio |
| `secretHash` | string | | não | SHA-256 hex do segredo; o segredo nunca é gravado |
| `expiresAt` | Timestamp | `createdAt + 24h` | não | Recusa no consumo e TTL do Firestore |
| `usedAt` | Timestamp | `null` | sim | Uso único, gravado na transação de consumo |
| `createdAt` / `updatedAt` | Timestamp | agora | não | Padrão dos documentos |

Sem `deletedAt`: o documento morre pelo TTL. Ownership: o token só responde com o `userId` gravado nele; não
existe leitura nem listagem pela API.

#### 2.2 Consultas

Só leitura por id do documento (o id vai dentro do token). Nenhum índice composto. Uma política de TTL em
`expiresAt`, declarada em `firestore.indexes.json`.

#### 2.3 Dados existentes

Nenhuma migração. Tokens de notificações antigas não existem; push já entregue sem `reply` continua só abrindo o
card.

### 3. Contrato

#### 3.1 `@repo/kanban-contract` (regra de quando a pergunta cabe na notificação)

Arquivo novo `packages/kanban-contract/src/notificationReply.ts`, exportado no `index.ts`:

```ts
import type { Question } from "./agentContract";
import type { CardPendingAsk } from "./cardEvent";
import type { CardState } from "./cardState";

export const ACCEPT_RECOMMENDATION_ACTION = "accept-recommendation";

const MS_PER_HOUR = 3_600_000;
export const PUSH_REPLY_TTL_MS = 24 * MS_PER_HOUR;

/** Outside a cycle, with exactly one open question: anything else opens the card. */
export function canReplyFromNotification(card: {
    state: CardState;
    cycleId: string | null;
    pendingAsk: Pick<CardPendingAsk, "count"> | null;
}): boolean {
    return (
        card.state === "waiting_input" &&
        card.cycleId === null &&
        card.pendingAsk?.count === 1
    );
}

export type RecommendedReply = { option: number; label: string; question: string };

export function recommendedReplyOf(questions: Question[]): RecommendedReply | null {
    if (questions.length !== 1) return null;
    const [question] = questions;
    if (question.recommended === undefined) return null;
    const option = question.options[question.recommended];
    return option
        ? { option: question.recommended, label: option.label, question: question.question }
        : null;
}
```

As duas funções ficam separadas de propósito: a primeira usa só o card, que `notifyStageResult` já leu, e evita
ler o evento da pergunta quando não há chance de botão.

#### 3.2 `@repo/sdk`

`packages/sdk/src/types/notification/pushReply.ts` (reexportado em `types/notification/index.ts` ou onde os tipos
de notificação são reexportados) e `packages/sdk/src/actions/pushReply/action.ts`, registrada no `Client`
(`packages/sdk/src/client/index.ts`):

```ts
export type AcceptPushReplyRequest = { token: string };
export type PushReplyDTO = { boardId: string; cardSlug: string };

export default class PushReplyActions {
    constructor(private readonly client: Client) { this.client = client; }

    async accept(body: AcceptPushReplyRequest): Promise<PushReplyDTO> {
        const { data } = await this.client.request<Response<PushReplyDTO>>({
            url: "/push-replies",
            method: "POST",
            data: body,
        });
        return data.data;
    }
}
```

Ninguém quebra: o contrato é aditivo.

### 4. API (`apps/api`)

#### 4.1 Rota

`POST /push-replies`, arquivo `apps/api/app/(routes)/push-replies/route.ts`, envolvido em `withFirestoreQuota`
(`apps/api/(shared)/lib/firestore-quota.ts:17`), sem guard de sessão. Ordem:

1. `parseRequestJson` e `parseAcceptPushReply` (Zod, `token` string de 1 a 256).
2. `parsePushReplyToken(token)`; formato inválido → `PUSH_REPLY_TOKEN_INVALID`.
3. `pushReplyTokenRepository.consume(parsed, now)` numa transação: confere existência e hash, depois validade,
   depois uso; grava `usedAt`. Recusas: `PUSH_REPLY_TOKEN_INVALID`, `PUSH_REPLY_TOKEN_EXPIRED`,
   `PUSH_REPLY_TOKEN_USED`.
4. `userRepository.findById(token.userId)`; sem perfil → `PUSH_REPLY_TOKEN_INVALID`.
5. `resolveBoardAccess({ boardId, profile, capability: "answer" })`; recusa devolve a resposta dela
   (`BOARD_NOT_FOUND`, `BOARD_REPOSITORY_ACCESS_LOST`, `BOARD_ROLE_INSUFFICIENT`, erros do GitHub App).
6. `cardRepository.findById(token.cardId)`; ausente ou de outro board → `CARD_NOT_FOUND`.
7. `answerCardQuestions(...)` com `answers: [{ kind: "option", option: token.option }]`; recusa →
   `CARD_QUESTIONS_NOT_PENDING` (já respondida ou substituída), `CARD_ANSWERS_MISMATCH`, `CARD_NOT_FOUND`.
8. `{ data: { boardId, cardSlug } }`.

O token é consumido antes da checagem de papel. Se o papel falhar, o token se perde, e é o comportamento
esperado: o service worker abre o card e a pessoa vê a situação pela tela.

#### 4.2 Reuso do caminho da tela

Helper novo `apps/api/(shared)/lib/answer-card-questions.ts` com o que hoje está dentro do handler de
`answers/route.ts:46-71`: chama `cardEventRepository.answer` e, se der certo, `resumeAfterAnswer` dentro do
`try/catch` que registra `resume_after_answer_failed`. O `REFUSAL_STATUS` sai do handler e vira
`ANSWER_REFUSAL_STATUS` no mesmo arquivo. As duas rotas passam a usar o helper, e o autor, a opção, o horário e
o redisparo ficam iguais nas duas por construção.

#### 4.3 Persistência

- `apps/api/(shared)/mappers/push-reply-token.mapper.ts`: `PUSH_REPLY_TOKEN_TABLE = "pushReplyToken"`,
  `PushReplyTokenRecord`, normaliza `expiresAt`/`usedAt`/`createdAt` com `normalizeFirestoreInstant`.
- `apps/api/(shared)/repositories/push-reply-token.repository.ts`, estendendo `BaseRepository` com o mapper:
  - `issue(input, now): Promise<string>` cria o documento com id do Firestore, grava `secretHash` e devolve o
    token em claro (é a única vez que ele existe fora do push);
  - `consume(parsed, now): Promise<ConsumePushReplyResult>`, transacional.
- `apps/api/(shared)/lib/push-reply/push-reply-token-format.ts` (sem `node:crypto`): prefixo `kbp_`, regex
  `^kbp_([A-Za-z0-9]{1,128})_([A-Za-z0-9_-]{43})$`, `parsePushReplyToken`.
- `apps/api/(shared)/lib/push-reply/push-reply-token.ts`: `mintPushReplySecret()` reaproveita `hashRunSecret` e
  `matchesRunToken` de `run-token.ts` (SHA-256 e comparação em tempo constante); não há segunda implementação de
  hash.

#### 4.4 Geração do token no envio do push

- `board-notifications.ts`: `BoardNotificationDraft` ganha `reply?: PushReplyOffer` (não persistido), com
  `{ boardId, cardId, questionEventId, option, label, question }`. Em `emitBoardNotifications`, cada `write`
  carrega o `reply` do draft **só se o membro pode responder**: `canAnswerQuestions(member.effectiveRole ?? member.role)`
  (`packages/kanban-contract/src/roles.ts:62-64`, exige `operator` ou acima). Um `viewer` também recebe o push
  `waiting_input`, e sem esse filtro veria um botão que sempre falha. `resolveAudience`
  (`board-notifications.ts:58-72`) já lê os membros; passa a devolver também o membro de cada destinatário. O
  papel aqui é o último conferido; a checagem que vale continua sendo a do consumo. `emitNotification` monta o documento campo a campo
  (`apps/api/(shared)/lib/notifications.ts:29-46`), então o campo extra não chega ao Firestore. A notificação do
  sino fica igual.
- `notifyStageResult`: depois de ler o card, se `canReplyFromNotification(card)`, lê o evento
  `card.pendingAsk.eventId` e aplica `recommendedReplyOf(event.questions)`. Com resultado, anexa o `reply` ao draft
  `waiting_input`. A leitura extra fica dentro do `try` de `quietly`; se falhar, o push sai sem botão.
- `push-notifications.ts`: `pushNotifications` passa a receber `PushInput = EmitNotificationInput & { reply?: PushReplyOffer }`.
  Para cada destinatário com `reply` e ao menos um dispositivo válido, chama `pushReplyTokenRepository.issue` e
  monta o payload com corpo e `reply`. Sem dispositivo, nenhum token é criado. Se `issue` falhar, registra
  `logEvent("push", "reply-token-failed", { reason })` e manda o payload de hoje. O token nunca vai para log.

Payload de exemplo (pergunta com recomendação):

```json
{
    "id": "waiting_input_r1_u1",
    "title": "O agente tem perguntas",
    "body": "Login pelo GitHub pergunta: Qual provedor usar no login? Recomendação: GitHub OAuth.",
    "url": "/pt-br/boards/b1/cards/login",
    "reply": {
        "token": "kbp_8cJ2…_Xy…(43)",
        "action": "Aceitar recomendação",
        "doneTitle": "Resposta enviada",
        "doneBody": "Você aceitou \"GitHub OAuth\" em Login pelo GitHub.",
        "failedTitle": "Não deu para responder pela notificação",
        "failedBody": "Toque para abrir o card e responder por lá."
    }
}
```

A pergunta entra no corpo cortada em 160 caracteres com reticências (`question` aceita até 1000,
`agentContract.ts:25`), para o payload ficar bem abaixo do limite de cerca de 4 KB do Web Push. Sem `reply`, o
payload é idêntico ao de hoje.

#### 4.5 Erros

| `error.code` | Status | Quando |
|---|---|---|
| `VALIDATION_FAILED` | 400 | Corpo inválido (helper existente) |
| `PUSH_REPLY_TOKEN_INVALID` | 401 | Formato errado, id desconhecido, segredo errado, perfil apagado |
| `PUSH_REPLY_TOKEN_EXPIRED` | 401 | `expiresAt <= now` |
| `PUSH_REPLY_TOKEN_USED` | 409 | `usedAt` já gravado (segundo clique, segundo dispositivo) |
| `BOARD_NOT_FOUND` | 404 | Board apagado ou a pessoa deixou de ser membro (existente) |
| `BOARD_REPOSITORY_ACCESS_LOST` / `BOARD_ROLE_INSUFFICIENT` | 403 | Papel efetivo atual não permite responder (existentes) |
| `CARD_NOT_FOUND` | 404 | Card apagado ou fora do board (existente) |
| `CARD_QUESTIONS_NOT_PENDING` | 409 | Já respondida pela tela ou substituída por outra pergunta (existente) |
| `CARD_ANSWERS_MISMATCH` | 422 | A opção não existe mais na pergunta (existente; não deve ocorrer) |
| `PUSH_REPLY_UNAVAILABLE` | 503/502 | Só no route handler do app: sem `NEXT_PUBLIC_API_URL` ou API inalcançável |

`PUSH_REPLY_TOKEN_EXPIRED` usa 401, como `AGENT_TOKEN_EXPIRED` (`agent-guard.ts:22-29`).

### 5. Front-end (`apps/app`)

Sem tela nova e sem componente React. Duas mudanças:

- `apps/app/app/api/push-replies/route.ts` (route handler): lê o corpo, cria
  `new Client({ url: process.env.NEXT_PUBLIC_API_URL, project: "app" })` sem cabeçalho de autenticação, chama
  `client.pushReply.accept({ token })` e devolve `{ data }`. Em erro do axios com resposta, repassa status e
  `{ error: { code } }`; sem resposta ou sem URL, `PUSH_REPLY_UNAVAILABLE` (502 ou 503). O `proxy.ts` do app já
  trata `/api/*` sem sessão.
- `apps/app/public/sw.js`:
  - `push`: com `message.reply?.token` e `message.reply?.action`, acrescenta
    `actions: [{ action: "accept-recommendation", title: message.reply.action }]` e põe `reply` em `data`. Sem
    `reply`, as opções passadas a `showNotification` são as de hoje, sem chave `actions`. Navegador sem suporte a
    botões ignora `actions` e o toque segue abrindo o card.
  - `notificationclick`: com `event.action === "accept-recommendation"` e token em `data.reply`, faz
    `fetch("/api/push-replies", { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" }, body })`
    com tempo limite de 8 s (`AbortController`). Resposta `ok` → `showNotification(doneTitle, { body: doneBody, tag, icon, data: { url } })`.
    Qualquer outra coisa (erro HTTP, rede, tempo) → `openOrFocus(url)`; se abrir a janela falhar (Firefox limita
    `openWindow` a pouco tempo depois do clique), mostra `failedTitle`/`failedBody` com a URL do card, e o toque
    nessa segunda notificação abre o card. Clique no corpo da notificação (sem `action`) continua igual.

**Tela · notificação do sistema · estados:** sem botão (hoje), com botão, enviando (sem indicador: o sistema
fecha a notificação), resposta aceita (notificação de confirmação), erro (abre o card ou mostra a notificação de
falha). Não usa componentes do `@repo/design-system`. Sem motion.

### 5.1 i18n

Em `packages/internationalization/translations/apps/app/shared/notifications.ts`, dentro de `"pt-br"`:

```ts
reply: {
    body: "{cardTitle} pergunta: {question} Recomendação: {optionLabel}.",
    action: "Aceitar recomendação",
    doneTitle: "Resposta enviada",
    doneBody: "Você aceitou \"{optionLabel}\" em {cardTitle}.",
    failedTitle: "Não deu para responder pela notificação",
    failedBody: "Toque para abrir o card e responder por lá.",
},
```

Em `packages/internationalization/translations/packages/shared/utils.ts` (`apiErrors`):

```ts
PUSH_REPLY_TOKEN_INVALID: "Este link de resposta não vale. Abra o card para responder.",
PUSH_REPLY_TOKEN_EXPIRED: "Esta notificação venceu. Abra o card para responder.",
PUSH_REPLY_TOKEN_USED: "Esta notificação já foi usada para responder.",
PUSH_REPLY_UNAVAILABLE: "Não deu para falar com o board agora. Abra o card para responder.",
```

### 6. Autorização e segurança

- **Token como credencial.** 32 bytes aleatórios, só o hash no Firestore, comparação em tempo constante. O Web
  Push cifra o payload em trânsito (RFC 8291, já implementado em `web-push-crypto.ts`). Ele vale para uma
  pessoa, um card, uma pergunta e uma opção, uma vez, por 24 horas. Não autoriza nenhuma outra rota.
- **Papel efetivo atual** conferido no consumo, pela mesma função do guard de board (regra 13). Quem perdeu o
  acesso ao repositório ou saiu do board recebe 403/404, e o service worker abre o card.
- **Sem sessão de navegador.** O route handler não lê cookie, e o service worker manda `credentials: "omit"`.
  Sem `Origin` de outra página na chamada servidor a servidor; o `proxy.ts` da API aceita origem ausente
  (`apps/api/(shared)/lib/cors.ts:42-47`). A rota cai no orçamento `standard` de rate limit, como todo POST
  (`apps/api/proxy.ts:63-68`).
- **Segredos fora do log.** Nenhum `logEvent` recebe o token; só nomes de erro.
- **Resposta sem ler a pergunta.** O corpo mostra a pergunta (cortada) e o rótulo recomendado, como pede a spec.
- **Risco aceito:** remover um dispositivo ou sair da conta não invalida um token já entregue. Ele vence em 24
  horas e passa pela checagem de papel.

### 7. Testes (Vitest)

| Teste | Nível | O que prova |
|---|---|---|
| `packages/kanban-contract/__tests__/notificationReply.test.ts` | unit | `canReplyFromNotification`: só `waiting_input`, sem ciclo, `count === 1`. `recommendedReplyOf`: uma pergunta com `recommended` → opção e rótulo; sem `recommended`, duas perguntas, índice fora das opções → `null` |
| `apps/api/__tests__/pushReplyToken.test.ts` | unit | Formato `kbp_`, parse recusa variações, o hash gravado não contém o segredo |
| `apps/api/__tests__/pushReplyTokenRepository.test.ts` | unit, `fakeFirestore` | `issue` grava hash e `expiresAt = now + 24h`; `consume` ok, segredo errado, vencido, usado; segundo `consume` → `PUSH_REPLY_TOKEN_USED` |
| `apps/api/__tests__/pushRepliesRoute.test.ts` | rota com `vi.mock` do repositório, de `resolveBoardAccess`, de `userRepository`, de `cardRepository` e do helper | 400, cada código da tabela 4.5, e o caminho feliz chamando o helper com `option` do token e `login` do membro |
| `apps/api/__tests__/answerCardQuestions.test.ts` | unit com mocks | Resposta recusada não redispara; redisparo com erro não vira erro; os testes da rota `answers` existentes continuam verdes |
| `apps/api/__tests__/pushNotifications.test.ts` (estender) | unit | Com `reply` e dispositivo: payload com `reply` e corpo novo, um `issue` por pessoa; sem dispositivo: nenhum `issue`; `issue` falhando: payload de hoje; sem `reply`: payload byte a byte igual |
| `apps/api/__tests__/boardNotificationsReadBudget.test.ts` (estender) | unit, `fakeFirestore` | `pendingAsk.count === 1` sem ciclo soma só `cardEvent/<id>`; `count === 2` ou com `cycleId` não lê o evento |
| `apps/api/__tests__/boardNotifications.test.ts` (estender) | unit | O `write` de um `viewer` sai sem `reply`; o de um `operator` sai com `reply`; drafts de outro tipo nunca levam `reply` |
| `apps/app/__tests__/serviceWorker.test.ts` (estender) | unit, `vm` | `actions` só com `reply`; clique no botão chama `fetch` em `/api/push-replies` com `credentials: "omit"`; `ok` → confirmação; 409/401/rede → abre o card; `openWindow` rejeitando → notificação de falha; clique no corpo não chama `fetch` |
| `apps/app/__tests__/pushRepliesRoute.test.ts` | rota com `vi.mock` do `Client` | Repassa token; repassa status e código da API; sem URL → 503 |
| `apps/api/__tests__/pushReplyToken.emulator.test.ts` | emulador | Dois `consume` simultâneos do mesmo token: exatamente um `ok`. O `fakeFirestore` serializa transações e não reproduz a disputa; só o emulador prova que a transação segura o segundo clique |

### 8. O que o `/test` vai percorrer

Não há tela nova; a passada no navegador é curta e foca o service worker.

1. **Botão aparece e responde (Chrome desktop, emulador).** Ativar push na conta (aba Notificações), disparar uma
   etapa cujo agente chame `ask` com uma pergunta e `recommended` (no emulador, `POST /agent/tools/ask` com o run
   token da execução, depois `complete_stage` com `needs_input`). Conferir o botão "Aceitar recomendação" e o corpo
   com a pergunta e o rótulo. Clicar: a notificação "Resposta enviada" aparece, o card mostra a resposta com o
   login da pessoa e a etapa volta para a fila ou roda.
2. **Dois cliques.** Chamar `POST /api/push-replies` duas vezes com o mesmo token (pegar o token do payload pelo
   log de teste ou chamando `pushNotifications` no teste; nunca gravar o token no relatório): a segunda devolve
   `PUSH_REPLY_TOKEN_USED` e o card tem uma execução só.
3. **Já respondida pela tela.** Responder pelo card e depois clicar o botão: `CARD_QUESTIONS_NOT_PENDING`, o card
   abre.
4. **Sem botão.** Duas perguntas, ou uma sem `recommended`: notificação igual à de hoje.
5. **Papel insuficiente.** Pessoa `viewer` no board recebe o push sem botão. O caso de quem perdeu o papel
   depois do envio (`BOARD_ROLE_INSUFFICIENT`, `BOARD_REPOSITORY_ACCESS_LOST`) fica coberto pelo teste de rota,
   porque reproduzir a troca de permissão no GitHub fake no meio do fluxo não compensa.

Tema claro/escuro e mobile não se aplicam: a notificação é desenhada pelo sistema operacional.
🔒 Celular real (Android Chrome, iOS na tela de início) e Firefox ficam para depois do deploy; registrar em
`docs/PRE-PRODUCTION.md` junto do item de push existente (`docs/PRE-PRODUCTION.md:511-525`).

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Botão só quando há uma pergunta com recomendação, fora de ciclo**
  A etapa que fecha com `needs_input`, uma pergunta só e `recommended` definido, num card sem `cycleId`, gera o
  push com o botão "Aceitar recomendação" e o corpo com a pergunta e o rótulo da opção recomendada. Com duas ou
  mais perguntas, sem `recommended`, com índice fora das opções ou com o card dentro de ciclo, o push é o de
  hoje, sem `actions` e sem token.

- [ ] **Clique responde como a tela**
  O clique no botão grava um evento `answer` com autor `kind: "person"`, `userId` e `login` de quem recebeu o
  push, a opção recomendada e o horário do servidor, igual ao que a rota `answers` grava. O `pendingAsk` do
  card fica `null` e a pergunta ganha `answeredByEventId`.

- [ ] **Etapa redisparada pelo caminho normal**
  Depois da resposta, `resumeAfterAnswer` roda com a pessoa do token, e a etapa volta à fila com `trigger:
  "answer"`. Se o redisparo falhar (sem runner, pausa de disparos), a resposta continua gravada e a rota devolve
  200; o card oferece "rodar de novo" como hoje.

- [ ] **Dois cliques não geram duas execuções**
  O segundo clique com o mesmo token devolve `PUSH_REPLY_TOKEN_USED` (409) e o service worker abre o card. Dois
  dispositivos da mesma pessoa recebem o mesmo token; o primeiro a clicar responde, o outro abre o card. Mesmo
  com tokens diferentes, a segunda resposta recebe `CARD_QUESTIONS_NOT_PENDING` e não há segunda execução.

- [ ] **Token de uso único, ligado e com validade**
  O token vale 24 horas a partir do envio, para uma pessoa, um card, uma pergunta e a opção recomendada. Token
  com formato errado, id desconhecido ou segredo errado devolve `PUSH_REPLY_TOKEN_INVALID` (401); vencido devolve
  `PUSH_REPLY_TOKEN_EXPIRED` (401). O Firestore guarda só o SHA-256 do segredo, e nenhum log contém o token.

- [ ] **Botão só para quem pode responder**
  Um membro `viewer` recebe o push `waiting_input` sem botão e sem token, porque responder exige `operator` ou
  acima. `operator`, `maintainer` e `owner` recebem o botão. O papel usado no envio é o último conferido; o que
  decide é a checagem no clique.

- [ ] **Papel efetivo conferido no clique**
  Quem perdeu o acesso ao repositório recebe `BOARD_REPOSITORY_ACCESS_LOST` (403); quem não pode responder recebe
  `BOARD_ROLE_INSUFFICIENT` (403); quem saiu do board recebe `BOARD_NOT_FOUND` (404). Em todos esses casos o
  service worker abre o card e nada é gravado no card.

- [ ] **Pergunta já respondida ou substituída**
  Se alguém respondeu pela tela, ou o agente abriu outra pergunta, o clique devolve `CARD_QUESTIONS_NOT_PENDING`
  (409) e o service worker abre o card. Card apagado devolve `CARD_NOT_FOUND` (404).

- [ ] **Confirmação e falha visíveis**
  Resposta aceita troca a notificação por "Resposta enviada" com o rótulo e o título do card. Erro HTTP, falha de
  rede ou mais de 8 s sem resposta abrem o card; se o navegador recusar abrir a janela, aparece "Não deu para
  responder pela notificação", e tocar nela abre o card.

- [ ] **Degradação sem botões e sem configuração**
  Navegador que ignora `actions` mostra a notificação de hoje e o toque abre o card. Sem chave VAPID nada muda
  (não há push). Sem `NEXT_PUBLIC_API_URL` no app, o route handler devolve `PUSH_REPLY_UNAVAILABLE` (503) e o card
  abre. Falha ao gravar o token manda o push sem botão.

- [ ] **Notificação do sino inalterada**
  A notificação `waiting_input` gravada no Firestore e mostrada no sino tem os mesmos `params` de antes; pergunta,
  rótulo e token não entram nela.

- [ ] **Leituras do envio**
  `notifyStageResult` só lê o evento da pergunta quando o card está em `waiting_input`, sem ciclo e com
  `pendingAsk.count === 1`. Um token é criado por pessoa com dispositivo inscrito; pessoa sem dispositivo não gera
  documento.

- [ ] **Erros traduzidos**
  Os códigos `PUSH_REPLY_TOKEN_INVALID`, `PUSH_REPLY_TOKEN_EXPIRED`, `PUSH_REPLY_TOKEN_USED` e
  `PUSH_REPLY_UNAVAILABLE` existem em `apiErrors`, e `apiErrorCodesTranslated.test.ts` passa.

## Etapa 2: blueprint técnico

### 10.1 Árvore de arquivos

```
packages/kanban-contract/src/notificationReply.ts                 (novo)
packages/kanban-contract/src/index.ts                             (export)
packages/kanban-contract/__tests__/notificationReply.test.ts      (novo)

packages/sdk/src/types/notification/pushReply.ts                  (novo; reexportar no barrel de types)
packages/sdk/src/actions/pushReply/action.ts                      (novo)
packages/sdk/src/client/index.ts                                  (registrar pushReply)

apps/api/(shared)/lib/push-reply/push-reply-token-format.ts       (novo)
apps/api/(shared)/lib/push-reply/push-reply-token.ts              (novo)
apps/api/(shared)/mappers/push-reply-token.mapper.ts              (novo)
apps/api/(shared)/repositories/push-reply-token.repository.ts     (novo)
apps/api/(shared)/validation/push-reply.schema.ts                 (novo)
apps/api/(shared)/lib/answer-card-questions.ts                    (novo, extraído da rota answers)
apps/api/app/(routes)/push-replies/route.ts                       (novo)
apps/api/app/(routes)/boards/[id]/cards/[slug]/answers/route.ts   (usa o helper)
apps/api/(shared)/lib/board-notifications.ts                      (reply no draft waiting_input)
apps/api/(shared)/lib/push-notifications.ts                       (token e payload com reply)
apps/api/__tests__/…                                              (ver seção 7)

apps/app/app/api/push-replies/route.ts                            (novo)
apps/app/public/sw.js
apps/app/__tests__/serviceWorker.test.ts, pushRepliesRoute.test.ts

packages/internationalization/translations/apps/app/shared/notifications.ts
packages/internationalization/translations/packages/shared/utils.ts

firestore.indexes.json                                            (TTL de pushReplyToken.expiresAt)
docs/PRE-PRODUCTION.md                                            (TTL e teste em aparelho real)
```

### 10.2 Esqueleto da rota da API

```ts
const TOKEN_REFUSAL_STATUS: Record<PushReplyTokenRefusal, number> = {
    PUSH_REPLY_TOKEN_INVALID: HTTP_STATUS.UNAUTHORIZED,
    PUSH_REPLY_TOKEN_EXPIRED: HTTP_STATUS.UNAUTHORIZED,
    PUSH_REPLY_TOKEN_USED: HTTP_STATUS.CONFLICT,
};

const refuse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

export const POST = withFirestoreQuota(async (req: NextRequest) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = parseAcceptPushReply(body.value);
    if (!parsed.ok) return parsed.response;

    const token = parsePushReplyToken(parsed.value.token);
    if (token === null) return refuse("PUSH_REPLY_TOKEN_INVALID", HTTP_STATUS.UNAUTHORIZED);

    const consumed = await pushReplyTokenRepository.consume(token, new Date());
    if (!consumed.ok) return refuse(consumed.code, TOKEN_REFUSAL_STATUS[consumed.code]);
    const { record } = consumed;

    const profile = await userRepository.findById(record.userId);
    if (!profile) return refuse("PUSH_REPLY_TOKEN_INVALID", HTTP_STATUS.UNAUTHORIZED);

    const access = await resolveBoardAccess({ boardId: record.boardId, profile, capability: "answer" });
    if (!access.ok) return access.response;

    const card = await cardRepository.findById(record.cardId);
    if (!card || card.boardId !== access.board.id) return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);

    const answered = await answerCardQuestions({
        board: access.board,
        card,
        profile,
        login: access.member.login,
        questionEventId: record.questionEventId,
        answers: [{ kind: "option", option: record.option }],
    });
    if (!answered.ok) return refuse(answered.code, ANSWER_REFUSAL_STATUS[answered.code]);

    return Response.json({ data: { boardId: access.board.id, cardSlug: card.slug } });
});
```

Pedido e resposta:

```http
POST /push-replies
Content-Type: application/json

{ "token": "kbp_<id>_<segredo>" }
```

```json
{ "data": { "boardId": "b1", "cardSlug": "login" } }
```

### 10.3 Consumo transacional

```ts
async consume(parsed: ParsedPushReplyToken, now: Date): Promise<ConsumePushReplyResult> {
    const ref = this.db.collection(this.table).doc(parsed.id);
    return await this.db.runTransaction(async (transaction) => {
        const snap = await transaction.get(ref);
        const record = snap.exists ? this.toDTO(snap.id, snap.data() ?? {}) : null;
        if (record === null || !matchesRunToken(parsed.secret, record.secretHash)) {
            return { ok: false, code: "PUSH_REPLY_TOKEN_INVALID" };
        }
        if (now.getTime() >= Date.parse(record.expiresAt)) {
            return { ok: false, code: "PUSH_REPLY_TOKEN_EXPIRED" };
        }
        if (record.usedAt !== null) {
            return { ok: false, code: "PUSH_REPLY_TOKEN_USED" };
        }
        transaction.update(ref, { usedAt: now, updatedAt: now });
        return { ok: true, record };
    });
}
```

`parsed.id` passa por `isUsableDocumentId` (`apps/api/(shared)/lib/pagination.ts`) antes do `doc()`, como em
`card-event.repository.ts:360`.

### 10.4 Pseudo-diffs

`answers/route.ts`:

```diff
-        const result = await cardEventRepository.answer({ … });
-        if (!result.ok) { return Response.json(…REFUSAL_STATUS[result.code]) }
-        try { await resumeAfterAnswer({ … }) } catch (error) { logEvent(…) }
+        const result = await answerCardQuestions({
+            board: ctx.board,
+            card,
+            profile: ctx.profile,
+            login: ctx.member.login,
+            questionEventId: parsed.value.questionEventId,
+            answers: parsed.value.answers,
+        });
+        if (!result.ok) {
+            return Response.json({ error: { code: result.code } }, { status: ANSWER_REFUSAL_STATUS[result.code] });
+        }
```

`board-notifications.ts`:

```diff
 export type BoardNotificationDraft = {
     …
     recipientIds?: readonly string[];
+    /** Sent with the push only; the stored notification never carries it. */
+    reply?: PushReplyOffer;
 };
@@ emitBoardNotifications
             .map((profile) => ({
                 userId: profile.id,
                 type: draft.type,
                 params,
                 dedupeKey: draft.dedupeKey,
+                reply: draft.reply,
             }));
@@ notifyStageResult
         const drafts = stageResultDrafts({ … });
+        const reply = await replyOfferFor(card);
+        const withReply = reply === null ? drafts : drafts.map((draft) =>
+            draft.type === "waiting_input" ? { ...draft, reply } : draft);
```

```ts
async function replyOfferFor(card: CardRecord): Promise<PushReplyOffer | null> {
    if (!(canReplyFromNotification(card) && card.pendingAsk)) return null;
    const event = await cardEventRepository.findById(card.pendingAsk.eventId);
    const recommended = event?.type === "question" ? recommendedReplyOf(event.questions) : null;
    return recommended && {
        boardId: card.boardId,
        cardId: card.id,
        questionEventId: card.pendingAsk.eventId,
        ...recommended,
    };
}
```

`push-notifications.ts`:

```diff
-type PushMessage = { id: string; title: string; body: string; url: string };
+type PushReplyMessage = { token: string; action: string; doneTitle: string; doneBody: string; failedTitle: string; failedBody: string };
+type PushMessage = { id: string; title: string; body: string; url: string; reply?: PushReplyMessage };
@@
-        const sends = pushable.flatMap((input) => {
-            const payload = JSON.stringify(pushMessageFor(input, now));
+        const live = subscriptions.filter((s) => s.vapidPublicKey === keys.publicKey);
+        const messages = await Promise.all(pushable.map(async (input) => ({
+            input,
+            payload: JSON.stringify(await withReply(pushMessageFor(input, now), input, live, now)),
+        })));
+        const sends = messages.flatMap(({ input, payload }) => {
```

`withReply` devolve a mensagem sem mudança quando não há `input.reply` ou a pessoa não tem dispositivo em
`live`; senão chama `pushReplyTokenRepository.issue` e troca o corpo por `copy.reply.body` interpolado (pergunta
cortada em 160 caracteres) e acrescenta `reply`.

`sw.js`:

```diff
+const ACCEPT_RECOMMENDATION = "accept-recommendation";
+const REPLY_PATH = "/api/push-replies";
+const REPLY_TIMEOUT_MS = 8000;
@@ push
-        self.registration.showNotification(message?.title || FALLBACK_TITLE, {
-            body: message?.body || "",
-            tag: message?.id,
-            icon: "/apple-icon.png",
-            data: { url: message?.url || "/" },
-        })
+        self.registration.showNotification(message?.title || FALLBACK_TITLE, notificationOptions(message))
@@ notificationclick
+    const reply = event.notification.data?.reply;
+    if (event.action === ACCEPT_RECOMMENDATION && reply?.token) {
+        event.waitUntil(acceptRecommendation(reply, target.href, event.notification.tag));
+        return;
+    }
     event.waitUntil(openOrFocus(target.href));
```

`notificationOptions` só acrescenta `actions` e `data.reply` quando o payload tem `reply` com `token` e `action`
em texto; o objeto de hoje sai igual nos outros casos (o teste existente em `serviceWorker.test.ts` compara o
objeto exato).

### 10.5 Ordem de implementação e commits

1. `feat(kanban-contract)`: `notificationReply.ts` e teste.
2. `feat(sdk)`: tipos e action `pushReply`.
3. `refactor(api)`: helper `answerCardQuestions`, rota `answers` usando o helper.
4. `feat(api)`: token (formato, mint, mapper, repositório), schema, rota `POST /push-replies`, testes; TTL em
   `firestore.indexes.json`.
5. `feat(api)`: `reply` no draft e no payload do push, testes de envio e de leitura.
6. `feat(app)`: route handler `/api/push-replies` e `sw.js`, com testes.
7. `feat(internationalization)`: textos `reply` e `apiErrors`.
8. `docs`: `docs/PRE-PRODUCTION.md`.

### 10.6 Env e configuração

Nenhuma variável nova. O app já exige `NEXT_PUBLIC_API_URL`; a API já tem a chave VAPID. Infra: publicar a
política de TTL de `pushReplyToken.expiresAt` (`firebase deploy --only firestore:indexes`). Sem ela os
documentos ficam na coleção depois de vencidos; a rota continua recusando por `expiresAt`.

## 11. Riscos

- **Firefox e `openWindow`.** O Firefox só deixa abrir janela logo depois do clique. Se a chamada demorar, a
  abertura do card falha; a notificação de falha cobre esse caso.
- **Chrome no Android mostra no máximo dois botões**, e o macOS só mostra botões em alertas expandidos. Em
  qualquer caso o corpo continua abrindo o card.
- **Rate limit compartilhado.** Todas as respostas pelo push chegam à API a partir do servidor do app, no mesmo
  balde `standard` anônimo por endereço (60 por minuto). Numa ferramenta pessoal isso não chega perto do limite.

## 12. Perguntas em aberto (para revisar depois, já decididas)

1. Confirmação "Resposta enviada" depois do clique: a spec não pede. Decidido mostrar (D6).
2. Pergunta no corpo cortada em 160 caracteres: decidido (D7).
3. Chamada pelo route handler do app em vez de URL da API no payload: decidido (D3); é o único desvio da tabela
   de impacto da spec.

## 13. Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---|---|---|
| D1 | Botão só com `waiting_input`, `pendingAsk.count === 1`, `cycleId === null` e `recommended` válido; regra em `canReplyFromNotification` e `recommendedReplyOf` no `@repo/kanban-contract`. Dentro de ciclo nunca há botão (o agente nem pergunta). | spec | não |
| D2 | Token na coleção `pushReplyToken`, formato `kbp_<id>_<segredo>`, só o SHA-256 gravado, reaproveitando `hashRunSecret`/`matchesRunToken`; consumo numa transação Firestore com `usedAt`. | repo_pattern | não |
| D3 | O service worker chama `/api/push-replies` na própria origem; um route handler do app repassa à API pelo `@repo/sdk` (action `pushReply.accept`). Evita variável nova e CSP para outra origem. Desvia da tabela da spec ("SDK: nenhum"). | least_impact | não |
| D4 | Um token por pessoa (o payload já é por pessoa), criado só se ela tem dispositivo inscrito; vários dispositivos dividem o mesmo token e o primeiro clique vence. | least_impact | não |
| D5 | Responder pela notificação reusa o caminho da tela: helper `answerCardQuestions` extraído da rota `answers` (autor, opção, horário e `resumeAfterAnswer`). | repo_pattern | não |
| D6 | Depois do clique aceito, o service worker mostra "Resposta enviada" com o rótulo; sem isso a pessoa longe do computador não sabe se funcionou. Em erro, abre o card; se não conseguir, mostra "Não deu para responder pela notificação". | least_impact | sim |
| D7 | Corpo com a pergunta cortada em 160 caracteres e o rótulo recomendado; título igual ao de hoje; botão "Aceitar recomendação". | spec | sim |
| D8 | Token consumido antes da checagem de papel: qualquer recusa depois disso gasta o token e abre o card. | least_impact | não |
| D9 | Códigos novos `PUSH_REPLY_TOKEN_INVALID` (401), `PUSH_REPLY_TOKEN_EXPIRED` (401), `PUSH_REPLY_TOKEN_USED` (409), `PUSH_REPLY_UNAVAILABLE` (502/503); já respondida e papel reutilizam `CARD_QUESTIONS_NOT_PENDING`, `BOARD_ROLE_INSUFFICIENT`, `BOARD_REPOSITORY_ACCESS_LOST`, `BOARD_NOT_FOUND`. | repo_pattern | não |
| D10 | A notificação do sino não muda; pergunta, rótulo e token vão só no push. | least_impact | não |
| D11 | TTL de 24 h em `expiresAt` com política de TTL do Firestore; a rota recusa por `expiresAt` mesmo sem a política publicada. | spec | não |
| D12 | Botão e token só para membros que podem responder (`operator` ou acima, pelo último papel conferido); `viewer` recebe o push de hoje. | least_impact | sim |
