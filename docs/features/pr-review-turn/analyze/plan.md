# Plano: revisão da PR aparece no card e muda de quem é a vez

Spec de origem: [`specs/features/pr-review-turn.md`](../../../../specs/features/pr-review-turn.md).
Branch: `feat/pr-review-turn`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões estão na
seção 11, com a regra usada.

## 1. Contexto

**Resumo.** O card com PR aberta mostra "Mudanças pedidas" ou "Aprovada" no quadro e na Lista. Com mudanças pedidas e
nada rodando, a vez é da pessoa e o próximo passo aponta para a review. A confirmação do merge diz quem pediu, a linha
do tempo registra a review, e os membros do board recebem um aviso que dá para desligar.

**Objetivos:** os oito itens do corte de MVP da spec, sem alteração.

**Fora do escopo** (da spec): escolher revisor pelo board, conversas não resolvidas, bloquear o merge por falta de
aprovação, push no celular para esse aviso, ler reviews na atualização manual da PR.

**Áreas:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization` e docs
(`docs/board/ARCHITECTURE.md`, `docs/SETUP.md`).

**Papel no board.** Quem vê o board vê o selo e o evento. O aviso vai aos membros ativos com acesso ao repositório,
pela regra de `reachesBoard` (`apps/api/(shared)/lib/board-notifications.ts:63-66`). Ninguém ganha ação nova.

**Dependências:** só o webhook do GitHub. Nenhuma variável de ambiente, coleção, índice ou rota nova.

### 1.1 Como funciona hoje

| Ponto | Evidência |
|-------|-----------|
| `cardTurn` devolve `you` para pergunta, falha, aprovação de etapa ou PR pronta para merge | `packages/kanban-contract/src/run.ts:349-376` |
| `readyToMerge` só consulta `pullRequestActionRefusal("merge")`: rascunho, mergeability e checks | `run.ts:332-343` |
| `reviewsSummary` sai no DTO para todo card com PR, com `[]` virando `null` | `apps/api/(shared)/mappers/card.mapper.ts:803`, `packages/kanban-contract/src/pullRequest.ts:756-766` |
| O webhook grava a review no card dentro de uma transação e depois chama o `onPrComment` | `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:333-383` |
| `submitted` e `dismissed` são lidos; `edited` é ignorado | `pull-request-webhook.ts:148-155` |
| O schema da review lê só `user.login`, `state` e `body`: sem id da review, sem id nem tipo do autor | `apps/api/(shared)/validation/github-webhook.schema.ts:36-45` |
| A entrega repetida é barrada por `x-github-delivery`, mas a marca só é gravada no fim | `apps/api/app/(routes)/github/webhook/route.ts:77-109` |
| Push só sai para `waiting_input`, `stage_failed` e `pr_conflict` | `packages/sdk/src/types/notification/push.ts:4-8`, filtro em `push-notifications.ts:215-222` |

Quem consome `cardTurn`: `cardTurnStatus` (selo e próximo passo), `CardNextStep`, `BoardCardItem` (borda de aviso) e
`cardMatchesFilter` (filtro "Sua vez"). Todos recebem `CardDTO`, que já traz `reviewsSummary`. A API não chama
`cardTurn` em lugar nenhum. Não há ordenação por vez: a Lista ordena por resultado de etapa (`sortByStageResult`).

A contagem de "Meus boards" (`countWaiting`, `apps/api/(shared)/repositories/card.repository.ts:149-169`) não usa a
vez: ela conta cards parados na etapa de PR, e um card com mudanças pedidas já entra ali.

### 1.2 O que a leitura do código acrescenta à spec

- **Uma review antiga pode apagar uma nova.** `withReview` (`pullRequest.ts:265-280`) aceita qualquer entrega que
  chegar por último. Se o pedido de mudanças for reprocessado depois da aprovação, o selo volta para "Mudanças
  pedidas". A dispensa tem o mesmo defeito: remove por login (`:435-441`), então dispensar uma review já superada
  apagaria a aprovação que veio depois. Guardar o id da review resolve os dois casos.
- **Duas entregas concorrentes passam pela trava.** Ambas leem `isProcessed` como falso antes de qualquer uma gravar.
  O evento e o aviso precisam de id fixo, derivado da review.
- **A Lista não mostra a PR nem o ponto de checks** (`BoardListView.tsx:100-151`). O pedido "ao lado do ponto de
  checks" vale para o quadro. Na Lista o selo fica depois do selo de vez.
- **Repositório que exige review na proteção da branch** devolve `mergeable_state: blocked`, que já recusa o merge
  (`UNMERGEABLE` em `pullRequest.ts`). Nesses repositórios o card dizia "PR aberta", e agora diz "Sua vez". O convite
  errado ao merge acontecia só onde a review não é obrigatória.

### 1.3 Fontes

- Spec, lida inteira.
- **Referências não lidas:** a página do GitHub sobre
  [reviews de pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews)
  e a do [webhook `pull_request_review`](https://docs.github.com/en/webhooks/webhook-events-and-payloads#pull_request_review).
  A sessão não tinha permissão para acessar a web. Os campos do payload (`review.id`, `review.submitted_at`,
  `review.user.id`, `review.user.type`) vêm de conhecimento prévio da API do GitHub e não foram conferidos na
  documentação. O schema trata como opcionais os que não são indispensáveis.

## 2. Dados (Firestore)

| Onde | Campo | Tipo | Ausente | Por quê |
|------|-------|------|---------|---------|
| `card.pullRequest.reviews[]` | `reviewId` | `number` | review gravada antes desta versão; aceita qualquer review nova ou dispensa do mesmo login | Reconhecer a mesma review e a review atrasada |
| `card.pullRequest.reviews[]` | `at` | instante | não muda de tipo | Passa a ser o `submitted_at` do GitHub, com a hora de chegada como reserva |
| `cardEvent` | id do documento | `pr-review_<cardId>_<número da PR>_<reviewId>` | n/a | O segundo processamento encontra o evento e não grava outro |
| `notification` | tipo `pr_reviewed` | documento já existente | n/a | Id `pr_reviewed_<dedupeKey>_<userId>`, pelo `notificationDocumentId` |

Nome alternativo considerado para `reviewId`: `githubReviewId`. Ficou o curto, igual a `deploymentId` e `statusId` em
`previews`.

Nenhum backfill. Card antigo sem `reviews` já é lido como `[]` pelo `listOf` do mapper, e o resumo fica `null`.
Preferência antiga sem a chave nova vale o padrão (`resolveNotificationPreferences`, `notification.ts:127-145`).

**Custo por review recebida:** a leitura dos membros e de cada perfil (a mesma de `pr_merged`), mais uma leitura e uma
gravação de evento. Só `approved` e `changes_requested` com a PR aberta pagam isso.

## 3. Regra de quem é a vez

`CardTurnInput.pullRequest` passa a exigir `reviewsSummary` (`PullRequestReviewState | null`). Obrigatório, para o
TypeScript acusar quem monta a entrada sem ele; `pullRequestActionRefusal` continua com o `PullRequestActionTarget`
atual, porque a API também o usa.

Ordem de decisão com PR aberta, card em etapa e nenhuma execução ativa:

| Ordem | Situação | Vez | Próximo passo |
|-------|----------|-----|---------------|
| 1 | Pergunta aberta | pessoa | `answer` |
| 2 | `state: failed` | pessoa | `failed` |
| 3 | Etapa anterior espera aprovação | pessoa | `approve` |
| 4 | `waiting_input` sem pergunta e sem escalada de checks | pessoa | `rerun` |
| 5 | **Mudanças pedidas**, com checks, rascunho, conflito ou bloqueio em qualquer estado | pessoa | **`review`** |
| 6 | Checks escalados para a pessoa | pessoa | `checks` |
| 7 | Pronta para merge | pessoa | `merge` |
| 8 | O resto | ninguém | "PR aberta" |

Execução ativa vem antes de tudo e a vez é do agente, o que cobre o `/mediate` na fila ou rodando. A linha 5 fica acima
da 6 porque a spec pede a review "com qualquer estado dos checks" e só dá prioridade a pergunta, falha e aprovação. A
linha 4 fica com as perguntas: é a etapa que parou esperando a pessoa.

Entre a gravação da review e o início do `/mediate`, o card pode aparecer como "Sua vez" por um instante. Se o limite
por hora já foi atingido ou o board não tem `onPrComment`, ele fica assim, e está certo.

## 4. API (`apps/api`)

Nenhuma rota e nenhum `error.code` novos. Tudo entra pelo `POST /github/webhook`, que continua protegido pela
assinatura, e o board continua sendo achado por repositório e instalação.

**Fluxo de `pull_request_review` com `action: submitted`:**

1. `parseReview` lê `review.id`, `submitted_at`, `user.id` e `user.type`.
2. A transação do card aplica a review. Mesma review ou review mais antiga que a guardada não muda nada.
3. Se o resultado é `approved` ou `changes_requested` e a PR está aberta, `recordPullRequestReview` grava o evento com
   id fixo e, se o autor não for bot, emite o aviso com `dedupeKey` fixa.
4. `onPullRequestComment` segue como hoje. A linha da review vem antes da execução que ela dispara.

| Situação | Selo | Evento e aviso |
|----------|------|----------------|
| Mesma entrega repetida, ou duas ao mesmo tempo | não muda | nenhum a mais: os ids já existem |
| Falha no meio (503) e reenvio | não muda | grava só o que faltou |
| A mesma pessoa aprova de novo, em outra review | continua "Aprovada" | um evento e um aviso da review nova |
| A mesma pessoa pede mudanças de novo depois da correção | continua "Mudanças pedidas" | um evento e um aviso da review nova |
| Review só com comentário | não muda se havia aprovação ou pedido | nenhum |
| `dismissed` da review que vale | sai, ou passa ao resultado das outras pessoas | nenhum |
| `dismissed` de uma review já superada | não muda | nenhum |
| `edited` | não muda (só o texto é editável) | nenhum |
| PR fechada ou mergeada | não aparece | nenhum |

**Bot:** `user.type === "Bot"` ou login terminado em `[bot]`. O selo e a linha do tempo contam a review do bot; o aviso
não sai. Conta de pessoa usada como robô não é reconhecida.

**Quem não recebe:** o membro com o mesmo `githubId` do autor. Se um dos lados não tem id, vale `loginLower`. O
`githubId` do membro é gravado no primeiro acesso (`board-member.mapper.ts:74-81`) e o login pode mudar no GitHub
(`packages/kanban-contract/src/identity.ts:10-13`). Autor que não é membro do board não exclui ninguém.

## 5. Front-end (`apps/app`)

Sem rota, hook ou `queryKey` novos. A transação já sobe a revisão do board, então a leitura incremental traz o card.

- **Tela · quadro (o card) · estados: sem review, comentada, aprovada, mudanças pedidas.** O selo fica na linha da PR
  (`CardMeta`, `BoardCardItem.tsx:220-253`), depois de "PR #12" e antes do preview. O ponto de checks não muda. A linha
  já quebra (`flex-wrap`) e o resultado da etapa fica em outra linha.
- **Tela · Lista (a linha do card) · os mesmos estados.** O selo entra em `RowBadges`, depois de `CardTurnBadge`.
- **Tela · detalhe do card (próximo passo) · mudanças pedidas.** `nextStepOf` já resolve `your_turn` por
  `stepCopy[reason]`; basta o motivo novo.
- **Tela · confirmação do merge · com e sem mudanças pedidas.** O bloco entra antes das pendências de infraestrutura.
- **Tela · conta, Notificações.** Um interruptor a mais, depois de "PR em conflito".

O selo usa o `Badge` do design system com `success` e `warning`, os tons de `REVIEW_TONE` no painel da PR
(`CardPullRequest.tsx:81-85`), e o `GitPullRequestIcon` que `CardTurnBadge` já usa. O ícone e o `title` "Review da PR:
Aprovada" distinguem o selo de um resultado de etapa como "Aprovada · 33/35". O resultado sempre aparece em texto, não
só na cor. A direção é a da [`design-overhaul`](../../design-overhaul/spec.md): nenhuma cor, fonte ou animação nova.
Não houve referência visual da Uizze (MCP pago ausente).

**A 390 px:** a coluna tem 320 px e a linha da PR fica com uns 280 px úteis. "PR #1234" e "Mudanças pedidas" com ícone
devem caber na mesma linha; o preview quebra para a de baixo. É estimativa por classe CSS, e o `/test` mede.

## 6. Autorização e segurança

- O webhook só é processado com assinatura válida e instalação igual à do board. Nada disso muda.
- Login de autor e nome do card são dados: o app os mostra como texto e o login só tem letras, dígitos, hífen e, em
  bot, `[bot]`.
- O corpo da review não é gravado, nem no evento nem no aviso.
- `reviewId` sai no DTO dentro de `reviews`. É um id público da PR.
- O destinatário do aviso sai dos membros lidos no servidor, nunca do payload.
- Regras do Firestore e Arcjet: nada muda.

## 7. Testes

| Workspace | Arquivo | O que prova |
|-----------|---------|-------------|
| contrato | `__tests__/run.test.ts` | Mudanças pedidas dão `you` com checks pendentes, vermelhos, rascunho e conflito; com execução ativa, `waiting_runner`/`runner`; PR fechada e `reviewsSummary: null` seguem como antes; aprovada não torna a PR pronta |
| contrato | `__tests__/cardFilter.test.ts` | "Sua vez" inclui o card com mudanças pedidas e o exclui enquanto roda |
| contrato | `__tests__/pullRequest.test.ts` | Mesma review não muda a lista; review atrasada não sobrescreve; comentário mantém a decisão inteira, com o `reviewId` dela; dispensa só remove a review que vale; review gravada sem `reviewId` aceita review nova e dispensa |
| api | `__tests__/pullRequestWebhook.test.ts` | Parse dos campos novos e da reserva de `submitted_at`; evento com texto e id; aviso com autor e resultado; bot grava evento e não avisa; comentário, PR fechada e dispensa não gravam; a review é gravada antes do `onPrComment`; duas entregas passam o mesmo id e a mesma chave |
| api | `__tests__/boardNotifications.test.ts` | Exclui o autor por `githubId`, por login sem diferença de caixa e não exclui quando o autor não é membro; preferência desligada; padrão ligado |
| api | `__tests__/pushNotifications.test.ts` | `pr_reviewed` não vira push |
| api | `__tests__/cardMapper.test.ts` | `reviewId` ida e volta; review antiga sem o campo |
| api | `__tests__/githubWebhookScript.test.ts` | O script gera payload que o parser aceita, inclusive `review-dismissed` |
| api, emulador | `__tests__/cardEventOnce.emulator.test.ts` (novo) | Duas chamadas simultâneas de `appendAgentEvent` com o mesmo `eventId` deixam um documento. Só a transação real do Firestore prova a concorrência; o mock provaria apenas que o id foi passado |
| app | `__tests__/boardCardItem.test.tsx`, `boardListView.test.tsx` | Selo nos dois resultados; ausente com comentário, sem PR aberta e fora de etapa |
| app | `__tests__/cardNextStep.test.tsx` | Texto `review`; prioridade de pergunta, falha, aprovação e `rerun`; `review` acima de `checks` |
| app | `__tests__/cardPullRequest.test.tsx` | Uma, duas e três pessoas na confirmação; nada quando não há pedido; o botão de merge continua ativo |
| app | `__tests__/notificationCopy.test.ts`, `accountNotificationsForm.test.tsx` | Os dois textos, o link para o card e o interruptor; `FULL_PARAMS` ganha `reviewerLogin` |

Outras suítes que mockam `board-notifications` e chegam ao webhook precisam do export novo no mock. Pelo `rg`, só
`pullRequestWebhook.test.ts` percorre esse caminho.

## 8. O que o `/test` vai percorrer

**Preparação.** Emulador com seed, API e app, `GITHUB_WEBHOOK_SECRET` de sessão (`docs/SETUP.md`, "Eventos da PR no
emulador") e um card do `sample-app` em Aguardando PR. O executor de teste responde ao `/mediate` em cerca de 3 s; o
roteiro `silent` mantém a execução viva.

```bash
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards review-changes --login qa-ana
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards review-approved --login qa-ana
pnpm --filter api github-webhook agent-board-demo--sample-app search-cards review-dismissed --login qa-ana
```

- **F1 · pedido de mudanças.** Com `checks-success` antes, o card sugere o merge. Depois de `review-changes`: selo
  "Mudanças pedidas", vez do agente enquanto o `/mediate` roda, "Sua vez" quando ele termina e o texto da review no
  próximo passo. O filtro "Sua vez" acompanha.
- **F2 · aprovação da mesma pessoa.** O selo troca para "Aprovada" e o próximo passo volta ao merge. Repetir com
  `checks-failure`: o selo fica, ao lado do ponto vermelho.
- **F3 · dispensa.** O selo sai.
- **F4 · confirmação do merge.** Com uma e com duas pessoas pedindo mudanças, os nomes aparecem e o botão funciona.
- **F5 · repetição.** O mesmo `--delivery` duas vezes; depois o mesmo `--review-id` com entregas diferentes, em
  sequência e em paralelo. Um evento na linha do tempo e um aviso por membro. Contar os documentos `cardEvent` e
  `notification`.
- **F6 · avisos.** O autor que é membro não recebe, os outros recebem, o link abre o card, `--bot` não avisa ninguém e o
  interruptor desligado silencia. Conferir que não há `[push] sent` para o tipo.
- **F7 · prioridade.** Pergunta aberta (`seed:timeline`) e falha com mudanças pedidas: o próximo passo segue a pergunta
  ou a falha.
- **F8 · card antigo.** Um card com `reviews` sem `reviewId` recebe aprovação e dispensa.

**Combinações:** quadro e Lista em claro e escuro, 390 px e desktop, com o card mais cheio possível (resultado de etapa,
"Sua vez", "Mudanças pedidas", ponto de checks, preview). Medir se a linha estoura, a altura dos selos e o contraste.
Papel `viewer`: vê o selo e a linha do tempo.

**Não observável sem infra externa:** a entrega real do GitHub, que depende do evento assinado no App, e o formato real
do payload. Se houver acesso ao App de teste, conferir em Recent Deliveries os quatro campos da seção 1.3.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Selo no quadro e na Lista**
  Um card em etapa com PR aberta mostra "Mudanças pedidas" se pelo menos uma pessoa pediu mudanças, e "Aprovada" se há
  aprovação e nenhum pedido. Review só com comentário, PR sem review, PR fechada ou mergeada e card fora de etapa não
  mostram selo. O leitor de tela ouve "Review da PR:" antes do resultado.

- [ ] **Aprovada com checks em qualquer estado**
  O selo "Aprovada" aparece com checks pendentes, verdes ou vermelhos, na mesma linha do ponto de checks do quadro. A
  aprovação sozinha não muda a vez: com checks vermelhos ou pendentes, o card não sugere o merge.

- [ ] **Vez da pessoa com mudanças pedidas**
  Sem execução ativa, o card diz "Sua vez", ganha a borda de aviso e entra no filtro "Sua vez", com os checks em
  qualquer estado e também em rascunho ou conflito. O próximo passo fala da review e não do merge, e serve a quem já
  corrigiu. Um push não tira o selo.

- [ ] **Prioridades**
  Com pergunta aberta, falha, aprovação de etapa ou etapa parada esperando a pessoa, o próximo passo continua sendo o
  delas, e o selo aparece mesmo assim. Se os checks já foram escalados e há mudanças pedidas, vale o texto da review.
  Enquanto o `/mediate` está na fila ou rodando, a vez é do agente.

- [ ] **Volta ao merge**
  A aprovação da mesma pessoa troca o selo e devolve o próximo passo ao merge quando os checks permitem. Se outra pessoa
  ainda pede mudanças, o selo continua "Mudanças pedidas".

- [ ] **Dispensa da review**
  A dispensa tira a review do cálculo: o selo some ou passa ao resultado das outras pessoas. Dispensar uma review já
  superada por outra da mesma pessoa não muda nada. A dispensa não gera aviso nem linha do tempo.

- [ ] **Confirmação do merge**
  O diálogo diz "@ana pediu mudanças nesta PR." com uma pessoa e "@ana, @bia e @caio pediram mudanças nesta PR." com
  mais. O botão continua ativo quando o GitHub aceita o merge. Sem mudanças pedidas, o diálogo fica como antes.

- [ ] **Aviso da review**
  Aprovação e pedido de mudanças geram um aviso com o autor, o número da PR e o título, com link para o card. Todos os
  membros ativos com acesso recebem, menos quem fez a review. Comentário, dispensa e PR fechada não avisam.

- [ ] **Review de bot**
  Review de conta do tipo Bot, ou com login terminado em `[bot]`, muda o selo e entra na linha do tempo, sem avisar
  ninguém.

- [ ] **Preferência**
  "Review na PR" aparece em Notificações, ligada para quem nunca a salvou. Desligada e salva, o aviso para de chegar, e
  as outras escolhas não mudam. O aviso não vira push no celular.

- [ ] **Linha do tempo**
  Cada aprovação ou pedido de mudanças gera uma linha com o autor e o resultado, como "@ana aprovou a PR #12.", antes da
  execução que a review disparou.

- [ ] **Entrega repetida**
  A mesma entrega, em sequência ou ao mesmo tempo, não gera segunda linha nem segundo aviso. Uma entrega antiga
  reprocessada não desfaz a review mais nova da mesma pessoa.

- [ ] **Compatibilidade**
  Card sem reviews, review gravada sem `reviewId` e preferências salvas antes desta versão continuam funcionando. Uma aba
  aberta com o app antigo mostra o aviso novo com o texto genérico.

- [ ] **Tema e tela estreita**
  A 390 px, em claro e escuro, o card com resultado de etapa, vez, review, checks e preview não estoura a coluna, e os
  textos dos selos ficam inteiros.

## 10. Blueprint técnico

### 10.1 Contrato

`packages/kanban-contract/src/pullRequest.ts`:

```ts
/** The review that counts for one person: the latest approval or change request, or a comment before any. */
export type PullRequestReview = {
    login: string;
    state: PullRequestReviewState;
    at: string;
    /** GitHub's review id; absent on reviews stored before it was kept. */
    reviewId?: number;
};

// PullRequestEvent
| {
      kind: "review_submitted";
      login: string;
      state: PullRequestReviewState;
      hasBody: boolean;
      reviewId: number;
      /** GitHub account id, which survives a login change. */
      authorId: string | null;
      byBot: boolean;
      at: string;
  }
| { kind: "review_dismissed"; login: string; reviewId: number; at: string }

const isStaleReview = (stored: PullRequestReview, incoming: PullRequestReview) =>
    stored.reviewId !== undefined &&
    (stored.reviewId === incoming.reviewId ||
        Date.parse(incoming.at) < Date.parse(stored.at));

function withReview(reviews: PullRequestReview[], review: PullRequestReview) {
    const previous = reviews.find((item) => item.login === review.login);
    // A plain comment does not take back an approval or a change request, as on GitHub.
    const keepsDecision =
        review.state === "commented" &&
        previous !== undefined &&
        previous.state !== "commented";
    if (previous && (keepsDecision || isStaleReview(previous, review))) {
        return reviews;
    }
    const others = reviews.filter((item) => item.login !== review.login);
    return [...others, review].slice(-MAX_PULL_REQUEST_REVIEWS);
}

// review_dismissed
reviews: pullRequest.reviews.filter(
    (review) =>
        review.login !== event.login ||
        (review.reviewId !== undefined && review.reviewId !== event.reviewId)
),
```

O comentário posterior passa a manter a entrada inteira, com o `reviewId` da decisão; sem isso, a dispensa dela não a
encontraria. A ordem usa o horário e não o id: uma review pendente criada antes pode ser enviada depois de um
comentário, com id menor.

`packages/kanban-contract/src/run.ts`:

```ts
export type CardTurnInput = CardRunActionsInput & {
    activeRun?: CardActiveRun | null;
    pullRequest:
        | (PullRequestActionTarget & { reviewsSummary: PullRequestReviewState | null })
        | null;
};

/** Someone asked for changes on the open pull request and no run is on it. */
export function hasRequestedChanges(card: CardTurnInput): boolean {
    return (
        card.lane === "stage" &&
        card.activeRunId === null &&
        card.pullRequest?.state === "open" &&
        card.pullRequest.reviewsSummary === "changes_requested"
    );
}

// cardTurn: mais um termo no `||` que devolve "you"
hasRequestedChanges(card) || readyToMerge(card, options)
```

`readyToMerge` não muda: a vez já é da pessoa nos dois casos, e o motivo decide o texto. O comentário de `cardTurn`
passa a citar a review.

### 10.2 SDK

`packages/sdk/src/types/notification/notification.ts`:

```ts
// NOTIFICATION_TYPES, depois de "pr_conflict"
"pr_reviewed",

// NotificationParamsByType
pr_reviewed: CardParams & {
    prNumber: number;
    reviewerLogin: string;
    reviewState: "approved" | "changes_requested";
};

// DEFAULT_NOTIFICATION_PREFERENCES
pr_reviewed: true,
```

`PUSH_NOTIFICATION_TYPES` não muda, e é isso que mantém o push fora. `updateAccountSchema` e o schema do formulário
derivam de `NOTIFICATION_TYPES`. `CardPullRequestDTO` herda o `reviewId` sozinho.

### 10.3 API

`(shared)/validation/github-webhook.schema.ts`:

```ts
review: z.object({
    id: z.number().int(),
    user: loginSchema.extend({
        id: z.number().int().nullish(),
        type: z.string().nullish(),
    }),
    state: z.string(),
    body: z.string().nullish(),
    submitted_at: z.iso.datetime({ offset: true }).nullish().catch(null),
}),
```

`(shared)/lib/pull-request/pull-request-webhook.ts`:

```ts
const BOT_LOGIN_SUFFIX = "[bot]";

// parseReview, submitted
event: {
    kind: "review_submitted",
    login: review.user.login,
    state,
    hasBody: (review.body ?? "").trim().length > 0,
    reviewId: review.id,
    authorId: review.user.id == null ? null : String(review.user.id),
    byBot: review.user.type === "Bot" || review.user.login.endsWith(BOT_LOGIN_SUFFIX),
    at: review.submitted_at ?? at,
},

// applyToCard, depois da transação e antes da cadeia que trata closed, comentário e checks
if (event.kind === "review_submitted") {
    await recordPullRequestReview(board, updated, event);
}
```

Novo `(shared)/lib/pull-request/pull-request-reviews.ts`, no padrão de `pull-request-closure.ts`:

```ts
/** The timeline line and the notice of an approval or a change request, once per GitHub review. */
export async function recordPullRequestReview(
    board: NotifiedBoard,
    card: CardRecord,
    review: Extract<PullRequestEvent, { kind: "review_submitted" }>
): Promise<void> {
    const { pullRequest } = card;
    if (pullRequest?.state !== "open" || review.state === "commented") {
        return;
    }
    const { number } = pullRequest;
    const key = `${card.id}_${number}_${review.reviewId}`;
    await appendBoardUpdate(
        card,
        review.state === "approved"
            ? pullRequestEventText.approved(number, review.login)
            : pullRequestEventText.changesRequested(number, review.login),
        `pr-review_${key}`
    );
    if (!review.byBot) {
        await notifyPullRequestReviewed(board, card, {
            dedupeKey: key,
            number,
            state: review.state,
            reviewer: { login: review.login, githubId: review.authorId },
        });
    }
}
```

`pull-request-events.ts`: `appendBoardUpdate(card, markdown, eventId?)` e dois textos:

```ts
approved: (number: number, login: string) => `@${login} aprovou a PR #${number}.`,
changesRequested: (number: number, login: string) =>
    `@${login} pediu mudanças na PR #${number}.`,
```

`(shared)/repositories/card-event.repository.ts:280`:

```ts
/** With `eventId`, a second write of the same event answers with the stored one and changes nothing. */
async appendAgentEvent(card, write, options: { eventId?: string } = {}) {
    const events = this.db.collection(this.table);
    const ref = options.eventId === undefined ? events.doc() : events.doc(options.eventId);
    // dentro da transação, antes de qualquer escrita:
    const stored = options.eventId === undefined ? null : await transaction.get(ref);
    if (stored?.exists) {
        return "stored"; // sem set, sem updatedAt e sem subir a revisão do board
    }
    // resto igual
}
```

O retorno do caso repetido é `{ ok: true, event }` com o evento que tentou gravar: nenhum chamador que passa `eventId` usa
o conteúdo. `fakeCardEventRepository.ts` acompanha a assinatura.

`(shared)/lib/board-notifications.ts`:

```ts
// BoardNotificationDraft
/** Left out of the audience: the GitHub account the notice is about. */
exceptGithubUser?: { login: string; githubId: string | null };

// Audience ganha `reached: BoardMemberRecord[]`, que resolveAudience já calcula

const isGithubUser = (
    member: BoardMemberRecord,
    user: { login: string; githubId: string | null }
) =>
    member.githubId !== null && user.githubId !== null
        ? member.githubId === user.githubId
        : member.loginLower === user.login.toLowerCase();
```

`emitBoardNotifications` resolve o `userId` excluído a partir de `audience.reached` e o tira no mesmo `filter` de
`recipientIds`. `notifyPullRequestReviewed` chama `notifyBoardQuietly` com `type: "pr_reviewed"` e os params
`prNumber`, `reviewerLogin` e `reviewState`.

`(shared)/mappers/card.mapper.ts:522-530`: `toReview` devolve `reviewId` só quando é número. A chave não pode ir como
`undefined`, porque `pullRequestDocument` espalha a review no documento.

Aviso gravado, de exemplo:

```json
{
  "type": "pr_reviewed",
  "params": {
    "boardId": "agent-board-demo--sample-app",
    "boardName": "sample-app",
    "cardSlug": "search-cards",
    "cardTitle": "Busca",
    "stageKey": "pr",
    "stageTitle": "Aguardando PR",
    "prNumber": 12,
    "reviewerLogin": "qa-ana",
    "reviewState": "changes_requested"
  }
}
```

**Script do emulador** (`scripts/githubWebhookPayload.mjs` e `github-webhook.mjs`): a review ganha `id`, `submitted_at` e
`user.type`; entram o evento `review-dismissed` (usa o `reviewId` guardado no card para aquele login) e as opções
`--review-id <n>` e `--bot`.

### 10.4 App

Em `app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/`:

```
PullRequestReviewBadge.tsx  ← novo
BoardCardItem.tsx           ← CardMeta, entre PullRequestLine e PreviewLinks
BoardListView.tsx           ← RowBadges, depois de CardTurnBadge
cardTurnStatus.ts           ← motivo "review"
CardPullRequest.tsx         ← bloco no AlertDialog do merge
```

```tsx
const VARIANT_OF = { approved: "success", changes_requested: "warning" } as const;

/** What the reviews of the open pull request add up to; nothing while they are only comments. */
export function PullRequestReviewBadge({ card, boardsDictionary }: Props) {
    const { pullRequest } = card;
    const summary = pullRequest?.reviewsSummary;
    if (
        card.lane !== "stage" ||
        pullRequest?.state !== "open" ||
        !(summary === "approved" || summary === "changes_requested")
    ) {
        return null;
    }
    const reviewCopy = boardsDictionary.board.card.pullRequest.review;
    return (
        <Badge
            data-review={summary}
            title={`${reviewCopy.prefix} ${reviewCopy[summary]}`}
            variant={VARIANT_OF[summary]}
        >
            <GitPullRequestIcon aria-hidden />
            <span className="sr-only">{reviewCopy.prefix} </span>
            {reviewCopy[summary]}
        </Badge>
    );
}
```

```ts
// cardTurnStatus.ts, yourTurnReason
if (card.pendingAsk !== null) return "answer";
if (isAwaitingApproval(card)) return "approve";
const escalated = /* a condição de checksEscalatedSha que já existe */;
if (card.state === "waiting_input" && !escalated) return "rerun";
if (hasRequestedChanges(card)) return "review";
return escalated ? "checks" : "merge";
```

```tsx
// CardPullRequest.tsx, depois de AlertDialogDescription
const { locale } = getDictionary();
const askers = pullRequest.reviews
    .filter((review) => review.state === "changes_requested")
    .map((review) => `@${review.login}`);

{askers.length > 0 ? (
    <div className="flex flex-col gap-1 text-sm">
        <p className="break-words font-medium text-warning">
            {fillMessage(
                askers.length === 1
                    ? copy.mergeConfirm.changesRequestedOne
                    : copy.mergeConfirm.changesRequestedOther,
                { logins: new Intl.ListFormat(locale).format(askers) }
            )}
        </p>
        <p className="text-muted-foreground text-xs">
            {copy.mergeConfirm.changesRequestedNote}
        </p>
    </div>
) : null}
```

`shared/lib/notifications.ts`: `pr_reviewed` em `LEVELS` (`info`) e `ORIGINS` (`task`), e `describeNotification` escolhe
`changesRequestedBody` quando `params.reviewState === "changes_requested"`, no molde do `failedBody`. O link sai do
`cardSlug`, sem código novo.

`account/(components)/AccountNotificationsForm.tsx`: `pr_reviewed` em `TYPE_ORDER`, depois de `pr_conflict`. Essa lista
não é checada pelo TypeScript, então o interruptor some em silêncio se ela for esquecida.

### 10.5 i18n (pt-br)

```ts
// pages/common/boards.ts · board.card.pullRequest
review: {
    prefix: "Review da PR:",
    approved: "Aprovada",
    changes_requested: "Mudanças pedidas",
},

// boards.ts · cardDetail.nextStep
review: "Sua vez: há mudanças pedidas na PR. Leia a review no GitHub, corrija e dê push. Se já corrigiu, peça uma nova review a quem pediu.",

// boards.ts · cardDetail.pullRequest.mergeConfirm
changesRequestedOne: "{logins} pediu mudanças nesta PR.",
changesRequestedOther: "{logins} pediram mudanças nesta PR.",
changesRequestedNote: "O merge segue liberado, a menos que o GitHub recuse.",

// shared/notifications.ts · types
pr_reviewed: {
    title: "Review na PR",
    body: "@{reviewerLogin} aprovou a PR #{prNumber} de {cardTitle}, no board {boardName}.",
    changesRequestedBody:
        "@{reviewerLogin} pediu mudanças na PR #{prNumber} de {cardTitle}, no board {boardName}.",
},

// pages/common/account.ts · notifications.types
pr_reviewed: {
    label: "Review na PR",
    description: "Alguém aprovou ou pediu mudanças na PR de um card.",
},
```

`apiErrors`: nada.

### 10.6 Docs

- `docs/board/ARCHITECTURE.md`, no trecho da etapa de PR: o efeito da review na vez, o evento e o aviso com id da review.
- `docs/SETUP.md`, "Eventos da PR no emulador": `review-dismissed`, `--review-id` e `--bot`.

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): requested changes put the card on the person's turn`: contrato e testes.
2. `feat(sdk): pull request review notification type`.
3. `feat(api): write an agent event once per event id`: repositório, fake e teste de emulador.
4. `feat(api): record pull request reviews and notify the board`: schema, webhook, mapper, evento, aviso e testes.
5. `chore(api): review ids, bots and dismissals in the webhook script`.
6. `feat(internationalization): copy for pull request reviews`.
7. `feat(app): review badge and next step on the card`.
8. `feat(app): warn about requested changes before the merge`.
9. `feat(app): pull request review notification and preference`.
10. `docs(board): pull request reviews on the card`.
11. `docs(features): pr-review-turn`.

O dicionário vem antes do app porque os componentes e os testes leem as chaves novas.

### 10.8 Riscos

| Risco | Tratamento |
|-------|------------|
| O payload real difere do suposto e o `id` obrigatório devolve 400 | O `/test` confere numa entrega real, se houver App de teste; o log `webhook-payload-invalid` acusa |
| Falha ao gravar o evento devolve 503 antes de disparar o `/mediate` | É o comportamento do fechamento da PR. O reenvio completa sem duplicar |
| Reenvio de uma review depois da dispensa a recolocaria no card | A trava por entrega cobre 7 dias, e o GitHub só reenvia os 3 últimos (`webhook-delivery.repository.ts:9-10`) |
| Quem pediu mudanças some da lista com mais de 20 revisores | Limite que já existe (`MAX_PULL_REQUEST_REVIEWS`) |
| Aviso demais em PR com muitas rodadas | Preferência própria, um aviso por review, nenhum para comentário |

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | Mudanças pedidas dão a vez à pessoa também com PR em rascunho, conflito ou bloqueio, já que a spec fala em qualquer estado dos checks e só dá prioridade a pergunta, falha e aprovação | `spec` | sim |
| 2 | O texto da review vence o dos checks escalados; a etapa parada esperando a pessoa (`rerun`) continua antes da review | `spec` | sim |
| 3 | Cada review do GitHub gera uma linha e um aviso, mesmo que a pessoa repita o resultado. O id da review é a chave de repetição | `spec` | sim |
| 4 | A dispensa tira o selo sem linha do tempo nem aviso: a spec só pede registro de aprovação e pedido de mudanças | `spec` | sim |
| 5 | Review de bot muda o selo e entra na linha do tempo; só o aviso não sai | `spec` | sim |
| 6 | Um tipo de aviso só, `pr_reviewed`, com um interruptor "Review na PR" ligado por padrão e texto por resultado, como `cycle_finished` | `repo_pattern` | sim |
| 7 | O aviso vai aos membros ativos com acesso, menos o autor, achado por `githubId` e, sem id, por login | `spec` | não |
| 8 | Selo "Aprovada"/"Mudanças pedidas" com ícone de PR: na linha da PR no quadro e depois do selo de vez na Lista, que não tem ponto de checks | `repo_pattern` | sim |
| 9 | A confirmação do merge nomeia todos que pediram mudanças e não desativa o botão | `spec` | sim |
| 10 | `reviewId` opcional em cada review guardada. Evita que entrega atrasada ou dispensa de review superada mude o selo; review antiga segue a regra de hoje | `least_impact` | não |
| 11 | O evento usa id fixo em `appendAgentEvent`, em vez de confiar na transação do card. Um reenvio depois de falha parcial grava o que faltou | `least_impact` | não |
| 12 | `reviewsSummary` obrigatório em `CardTurnInput`, para o TypeScript acusar quem esquecer | `least_impact` | não |
| 13 | A contagem de "Meus boards" não muda: ela conta cards parados na etapa de PR e já inclui o card com mudanças pedidas | `least_impact` | não |
| 14 | Push fora do corte: o tipo novo não entra em `PUSH_NOTIFICATION_TYPES`. O aviso do navegador com o painel aberto vale para ele como para os outros | `spec` | não |

## 12. Pós-entrega

- **Infraestrutura:** assinar o evento `Pull request review` no GitHub App. Já está registrado e em aberto em
  `docs/PRE-PRODUCTION.md:120` e na tarefa T4 de `specs/BACKLOG.md:43`; não precisa de entrada nova. Sem ele, a entrega
  sobe e nada muda na tela. O arquivo registra o que foi feito e pode estar atrasado em relação ao painel do App.
- **Ordem de publicação:** API antes do app, ou juntas. Um app novo com a API antiga teria a preferência `pr_reviewed`
  recusada pelo schema estrito (`account.schema.ts:13-21`).
- **Rollback:** reverter os commits. O `reviewId` gravado some na próxima escrita da PR pelo mapper antigo, e os avisos do
  tipo novo aparecem com o texto genérico.
- **Repositório importado:** nada a ajustar.
