# Plano: card concluído avisa quando o CI da base quebra depois do merge

Spec de origem: `specs/features/base-ci-after-merge.md` (aprovada no board). Análise feita dentro de um
ciclo, sem perguntas: as decisões estão em "Decisões tomadas sem você", cada uma com a regra usada.

## Etapa 1: análise

### 1. Contexto

Várias specs andam em paralelo e cada PR passa no CI dela. Depois do merge, a combinação pode quebrar a
branch base. Hoje o board move o card para Concluído no merge e não olha mais nada:
`parseCheckSuite` descarta a suite sem PR associada (`apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:181-186`),
e o commit de merge na base chega justamente com `pull_requests` vazio. O resultado é que o próximo card
falha nos checks por um motivo que não é dele e o `/fix-checks` tenta corrigir o que não deve.

Objetivo: no merge, o card guarda o sha do commit de merge. Uma `check_suite` concluída na base com esse
sha, dentro de 24 horas, que falhou, grava a falha no card, escreve um evento na linha do tempo, mostra um
selo vermelho e notifica quem disparou a última etapa. O card oferece "Abrir card de correção", que abre o
diálogo de rascunho já preenchido com o link do check e a referência do card de origem.

**Corte de MVP (da spec, não re-litigado):**

- No merge, o card guarda o sha do commit de merge e a branch base.
- `check_suite` concluída na base com sha igual ao de um card mergeado: verde não muda nada; falha grava o
  nome e o link do check.
- Selo `negative` e evento na linha do tempo; notificação para quem disparou a última etapa.
- "Abrir card de correção" cria um rascunho com o link do check e a referência do card de origem. Não
  dispara nada sozinho.
- O acompanhamento termina no primeiro resultado (de falha) da base ou em 24 horas.

**Fora de escopo:** correção automática na base; descobrir qual de dois cards mergeados juntos quebrou a
base (cada um recebe o aviso do próprio sha; dois merges no mesmo commit não existem, então só o card cujo
sha bate recebe); commit statuses (`status`) na base; cron de expiração; reabrir o card.

**Apps impactados:** `packages/kanban-contract` (tipo e regras), `packages/sdk` (tipo de notificação),
`apps/api` (webhook, merge, sync, notificação, evento), `apps/app` (selo, bloco no detalhe, diálogo),
`packages/internationalization` (textos). Nenhuma rota nova e nenhum `error.code` novo.

### 1.1 Fontes

- A spec e o código citado nela. Não há link externo além da documentação de webhooks do GitHub citada na
  spec. Referências não lidas: nenhuma.
- Payload do GitHub usado: `pull_request.closed` traz `pull_request.merge_commit_sha`; `check_suite`
  traz `id`, `head_branch`, `head_sha`, `conclusion`, `app` e `pull_requests`. A resposta de
  `PUT /repos/{repo}/pulls/{n}/merge` traz `sha`. Hoje os schemas Zod não leem nenhum desses três campos
  (`apps/api/(shared)/validation/github-webhook.schema.ts:19-33,67-80`,
  `apps/api/(shared)/lib/github/github-rest-client.ts:82-98,707-717`).

### 2. Dados (Firestore)

Coleção `card`, dentro do mapa `pullRequest` (tipo `CardPullRequest`,
`packages/kanban-contract/src/pullRequest.ts:63-103`). Dois campos novos, opcionais como os campos
`checks*` que o `pr-checks-autofix` acrescentou, para não exigir migração:

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `pullRequest.mergeCommitSha` | `string \| null` | ausente/`null` | sim, até o merge e em PR fechada sem merge | O sha que a check suite da base vai trazer. Com squash é um sha novo, então não serve `headSha`. |
| `pullRequest.baseCheckFailure` | `BaseCheckFailure \| null` | ausente/`null` | sim, enquanto ninguém falhou | A falha gravada; também é a trava de idempotência. |

```ts
type BaseCheckFailure = {
    app: string;        // check_suite.app.slug
    name: string;       // check_suite.app.name ?? slug
    conclusion: string; // failure | timed_out | startup_failure
    url: string;        // https://github.com/<repo>/commit/<sha>/checks?check_suite_id=<id>
    at: string;         // ISO; vira Date no documento
};
```

A branch base já está no card: `pullRequest.baseRef` (`pullRequest.ts:70`). O instante do merge já está
em `pullRequest.closedAt` (`pullRequest.ts:78`). Não há campo de "acompanhando": o card está em
acompanhamento quando `state === "merged"`, `mergeCommitSha` existe, `baseCheckFailure` é nulo e
`closedAt + 24h > agora`. A expiração é preguiçosa: o webhook compara o horário na hora em que chega. O
único cron da API roda uma vez por dia (`apps/api/vercel.json`, `/cron/cycle-schedules`), então um cron
novo não traria ganho.

**Consulta.** Para casar a suite com o card: `cardRepository.listByBoard(boardId)` e filtro em memória
por `pullRequest.mergeCommitSha === head_sha`. É o mesmo padrão de `findByPullRequest`
(`apps/api/(shared)/repositories/card.repository.ts:284-292`) e de `openPullRequestNumbersAt`
(`pull-request-webhook.ts:310-320`). Para não ler o board a cada push de branch de card sem PR, o handler só
consulta quando `head_branch === board.config.baseBranch` (`packages/kanban-contract/src/boardConfig.ts:182`).
Sem índice novo.

**Mapper.** `pullRequestDocument` (`apps/api/(shared)/mappers/card.mapper.ts:533-560`) grava
`mergeCommitSha ?? null` e `baseCheckFailure` com `at` como `Date`; `toPullRequest`
(`card.mapper.ts:481`) lê de volta com `instantOrNull`/normalização para ISO, devolvendo `null` quando o
documento é antigo.

**Dados existentes:** cards mergeados antes da entrega não têm `mergeCommitSha` e nunca casam. Nada a
migrar.

### 3. Contrato `@repo/sdk`

`CardPullRequestDTO` é `Omit<CardPullRequest, ...>` (`packages/sdk/src/types/board/card.ts:70-84`), então
os dois campos novos chegam ao app sem mudança no tipo do card. Mudam:

- `packages/sdk/src/types/notification/notification.ts`: tipo novo `base_checks_failed` em
  `NOTIFICATION_TYPES`, params `CardParams & { prNumber: number; checkName: string }`, default `true` em
  `DEFAULT_NOTIFICATION_PREFERENCES`.

Ninguém quebra: o campo é opcional e o tipo de notificação novo cai no fallback genérico em builds antigos
(`NotificationDTO.type` é `string`, `notification.ts:73`).

### 4. API

#### 4.1 Rotas e guard

Nenhuma rota nova. A entrada é o webhook do GitHub, que já valida assinatura e instalação
(`handlePullRequestWebhook`, `pull-request-webhook.ts:327-377`: o board é achado pelo repositório e precisa
pertencer à instalação que mandou o evento). "Abrir card de correção" reusa `POST /boards/[id]/drafts`
(`apps/api/app/(routes)/boards/[id]/drafts/route.ts:28`), que já exige `requireBoardApi("trigger")`.

#### 4.2 Validação (Zod)

`apps/api/(shared)/validation/github-webhook.schema.ts`:

- `pullRequestEventSchema.pull_request`: `merge_commit_sha: z.string().nullish()`.
- `checkSuiteEventSchema.check_suite`: `id: z.number().int()`, `head_branch: z.string().nullish()`.

`apps/api/(shared)/lib/github/github-rest-client.ts`: `pullRequestSchema` ganha
`merge_commit_sha: z.string().nullish()`; `toPullRequest` devolve `mergeCommitSha` só quando o estado é
`merged`; `mergePullRequest` lê `{ sha }` da resposta e devolve `{ sha: string | null }`.

#### 4.3 Fluxo

1. **Guardar o sha no merge** (três caminhos, os mesmos que terminam em `recordPullRequestClosed`):
   - webhook `closed`: `PullRequestEvent.closed` ganha `mergeCommitSha: string | null`;
     `applyPullRequestEvent` grava o sha. Quando o board já marcou `merged` pelo botão
     (`pullRequest.ts:215-217` hoje devolve o PR intacto), preenche só o `mergeCommitSha` que faltava;
   - botão de merge (`pull-request-actions.ts:121-165`): usa o `sha` devolvido por `mergePullRequest`;
   - sync (`pull-request-sync.ts`): `PullRequestSnapshot.mergeCommitSha`, mantido por
     `applyPullRequestSnapshot` quando o snapshot não traz.
2. **Suite da base**: `parseCheckSuite` deixa de devolver `null` quando `pull_requests` é vazio e
   `head_branch` existe. Devolve `{ kind: "base", repositoryFullName, installationId, suite }`, separado do
   caminho por número de PR. O handler, depois de validar board e instalação, chama
   `recordBaseCheckSuite(board, suite, now)`.
3. **`recordBaseCheckSuite`** (arquivo novo `pull-request-base-checks.ts`):
   - sai se `suite.headBranch !== board.config.baseBranch` ou se a conclusão não é falha corrigível;
   - lê os cards do board, filtra por `baseChecksWatching(pr, suite.headSha, now)`;
   - para cada um, `cardRepository.updatePullRequest` com `applyBaseCheckFailure`. A transação só grava se
     o card ainda está em acompanhamento; uma variável `recorded` (padrão do `wasOpen`,
     `pull-request-webhook.ts:269-276`) diz se esta entrega gravou;
   - só quando gravou: `appendBoardUpdate` com `pullRequestEventText.baseChecksFailed(...)` e
     `notifyBaseChecksFailed(board, card)`.
4. **Notificação**: destinatário é quem disparou a última etapa
   (`runRepository.findById(card.lastRun.id).triggeredBy.userId`, mesmo caminho de `runnerOfflineDraft`,
   `board-notifications.ts:279-300`). Sem `lastRun` ou sem run, cai para `pullRequest.dispatchAs.userId`.
   `dedupeKey: ${card.id}_${mergeCommitSha}`; usa `recipientIds` (`board-notifications.ts:41`).

Verde não muda o card. A suite `cancelled` também não: com `concurrency: cancel-in-progress`, um push novo
na base cancela a suite anterior, e isso não é quebra. Valem as conclusões de `FIXABLE_CONCLUSIONS`
(`failure`, `timed_out`, `startup_failure`, `pullRequest.ts:352-356`).

#### 4.4 Erros

Nenhum `error.code` novo. O webhook mantém `GITHUB_WEBHOOK_PAYLOAD_INVALID` (400) e
`GITHUB_WEBHOOK_PROCESSING_FAILED` (503). A criação do rascunho mantém os códigos que a rota de drafts já
devolve (`RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_UNAVAILABLE` etc.).

### 5. Front-end

- **Board** (`BoardCardItem.tsx:96-126`): `CardStatusBadges` hoje devolve `null` para card em `done`. Passa
  a mostrar `<Badge variant="destructive">` com `board.card.baseChecksFailed` quando
  `card.pullRequest?.baseCheckFailure` existe, também em `done`.
- **Detalhe do card** (`CardPullRequest.tsx`, montado em `CardDetailClient.tsx:486`): componente novo
  `CardBaseChecksFailure.tsx`, renderizado no topo de `CardPullRequest` quando há falha. Mostra o selo, o
  texto "O CI de {base} falhou depois do merge", o nome do check como link externo (`url`, `target="_blank"`,
  `rel="noreferrer"`) e o botão "Abrir card de correção".
- **Botão**: visível só com `canTriggerStages(board.access.effectiveRole)` e `board.executor !== null`, a
  mesma condição dos outros pontos de entrada de rascunho (`BoardClient.tsx:185,231`). Abre um
  `NewSpecDialog` local com `initialText`, porque a página isolada do card não monta o
  `NewSpecDialogHost` (só o `BoardClient.tsx:621` monta). `onCreated` navega para o card novo, como o host
  faz.
- **`NewSpecDialog`** ganha a prop opcional `initialText?: string`; no `open`,
  `form.reset({ text: initialText ?? readDraftText(board.id) ?? "" })` (`NewSpecDialog.tsx:105-109`). Com
  `initialText`, não grava no `newSpecDraftStorage` para não sobrescrever o rascunho guardado da pessoa.
- Texto do rascunho: montado no app pelo dicionário (`fixDraftText`), com título do card de origem, slug,
  número da PR, base, nome e link do check. O slug do card novo sai das primeiras palavras do texto
  (`slugFromRequest`, `spec-draft.ts:51`), então o texto começa por "Corrigir o CI de {base}".
- **Notificações**: `apps/app/shared/lib/notifications.ts` ganha o tom de `base_checks_failed` (o mesmo de
  `stage_failed`); `AccountNotificationsForm.tsx:40` lista o tipo novo.
- Estados: sem falha, nada aparece (inclusive em acompanhamento); com falha, selo e bloco; sem permissão ou
  sem executor, bloco sem botão. Carregando e erro são os do card, que já existem.
- Sem tela nova, sem motion novo. A direção visual é a do `design-overhaul`; reusa `Badge`, `Button` e
  `Dialog` do `@repo/design-system`. Não houve consulta de referência visual (Uizze).

Tela · bloco "CI da base" no detalhe do card · estados: vazio (não renderiza), cheio (falha com link e
botão), cheio sem permissão (sem botão). Componentes: `Badge`, `Button`, `NewSpecDialog`.

### 5.4 i18n (pt-br)

```
boards.board.card.baseChecksFailed: "CI da base falhou"
boards.cardDetail.pullRequest.baseChecks: {
  title: "CI da base",
  failed: "O CI de {base} falhou depois do merge.",
  checkLink: "Ver {name} no GitHub",
  openFix: "Abrir card de correção",
  fixDraftText: "Corrigir o CI de {base} que quebrou depois do merge de {cardTitle} ({cardSlug}, PR #{prNumber}).\n\nCheck que falhou: {checkName}\n{checkUrl}"
}
shared.notifications.types.base_checks_failed: {
  title: "CI da base falhou",
  body: "O CI de {cardTitle} falhou na base depois do merge da PR #{prNumber} ({checkName}), no board {boardName}."
}
account.notifications.base_checks_failed: { label: "CI da base falhou depois do merge", description: "Quando um card que você disparou quebra a branch base." }
```

O caminho exato de cada bloco segue os arquivos existentes: `pages/common/boards.ts` (blocos
`board.card` e `cardDetail.pullRequest`, `boards.ts:1176`), `shared/notifications.ts:55` e
`pages/common/account.ts:123`. O texto do evento da linha do tempo fica em `pullRequestEventText`
(`pull-request-events.ts:7`), que é onde a API escreve os eventos do board hoje:

```ts
baseChecksFailed: (number: number, base: string, check: string, url: string) =>
    `O CI de ${base} falhou depois do merge da PR #${number}: [${check}](${url}).`,
```

### 6. Autorização e segurança

- O webhook só toca cards do board ligado ao repositório e à instalação que assinou o evento
  (`pull-request-webhook.ts:345-354`). O casamento por sha acontece dentro desse board.
- A URL do check é montada pela API a partir de `repository.full_name`, sha e `check_suite.id` (inteiro
  validado pelo Zod); não vem como texto livre do payload.
- O botão não cria nada no servidor; o rascunho passa pela rota de drafts, que exige papel `trigger` e
  executor. O botão escondido não é a única barreira.
- O texto do rascunho é dado do card (regra 16): vira `request.text`, como qualquer rascunho escrito à mão.

### 7. Testes (Vitest, nível mais barato)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| contrato (puro) | `packages/kanban-contract/src/__tests__/pullRequest.test.ts` (ou o teste existente do módulo) | `closed` grava `mergeCommitSha`; `closed` repetido preenche o sha sem mexer em `closedByLogin`; `baseChecksWatching` (sha diferente, sem sha, PR não mergeada, 24h exatas e 24h+1ms, falha já gravada); `applyBaseCheckFailure` devolve `null` para verde, `cancelled` e card fora de acompanhamento. |
| schema | teste do `github-webhook.schema` | `check_suite` com `id`/`head_branch`; `merge_commit_sha` nulo e ausente. |
| parser | teste do `pull-request-webhook` | suite sem PR e com `head_branch` vira `kind: "base"`; sem `head_branch` continua `null`; suite com PR segue o caminho atual. |
| lib com `vi.mock` | `pull-request-base-checks.test.ts` | branch diferente da base não lê cards; falha grava, escreve evento e notifica uma vez; segunda entrega não repete evento nem notificação; verde não grava; destinatário é o `triggeredBy` da última run, com fallback para `dispatchAs`. |
| lib com `vi.mock` | testes de `pull-request-actions` e `pull-request-sync` | o merge pelo botão guarda o `sha` da resposta; o sync guarda o `merge_commit_sha` do snapshot. |
| mapper | teste do `card.mapper` | ida e volta de `mergeCommitSha` e `baseCheckFailure` (Date ↔ ISO), documento antigo lê `null`. |
| componente | `apps/app/__tests__/cardBaseChecksFailure.test.tsx` | renderiza link e selo; botão some sem papel `trigger` ou sem executor; clique abre o diálogo com o texto preenchido. |
| componente | `boardCardItem` (teste existente, se houver) | card `done` com falha mostra o selo. |
| i18n | testes existentes de notificações/dicionário | o tipo novo tem título e corpo. |

Nenhum teste com emulador: não há consulta nova nem regra do Firestore.

### 8. O que o `/test` vai percorrer

Fluxo: card concluído com falha na base. Para produzir o estado sem GitHub real, grave no emulador
(`pnpm emulators` + `pnpm seed`) um card em `done` com `pullRequest.state: "merged"`, `mergeCommitSha` e
`baseCheckFailure` preenchidos, ou envie um `check_suite` assinado com o segredo de webhook de dev para o
`POST` do webhook. Percorrer:

1. Board: o card em Concluído mostra o selo "CI da base falhou" (claro, escuro e mobile 390px).
2. Detalhe do card: bloco com o texto, link do check (abre em nova aba) e o botão.
3. Botão abre o diálogo com o texto preenchido; enviar cria o rascunho em Rascunhos.
4. Com papel `read`, o botão não aparece.
5. Card concluído sem falha: nada muda.
6. Notificação aparece no sino para quem disparou a última etapa.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **O merge guarda o sha do commit de merge**
  Quando a PR do card é mergeada pelo GitHub, pelo botão do board ou detectada pelo sync, `pullRequest.mergeCommitSha` recebe o sha do commit de merge, não o `headSha`. No merge pelo botão, o webhook que chega depois não troca o `closedByLogin` gravado e só preenche o sha se ele ainda faltar. PR fechada sem merge fica com `mergeCommitSha` nulo.

- [ ] **Falha na base grava o aviso no card**
  Uma `check_suite` concluída em `failure`, `timed_out` ou `startup_failure`, sem PR associada, na `board.config.baseBranch`, com `head_sha` igual ao `mergeCommitSha` de um card mergeado há menos de 24 horas, grava `baseCheckFailure` com nome, app, conclusão, link e horário. O card ganha um evento na linha do tempo com o nome do check como link. A resposta do webhook é `handled: true`.

- [ ] **Verde e cancelado não mudam o card**
  Uma suite `success`, `neutral`, `skipped` ou `cancelled` no commit de merge não escreve nada no card, não cria evento e não notifica. O card continua em acompanhamento até a primeira falha ou até 24 horas depois do merge.

- [ ] **O acompanhamento termina em 24 horas ou na primeira falha**
  Uma suite que falha mais de 24 horas depois de `pullRequest.closedAt` é ignorada. Depois da primeira falha gravada, outra suite com falha no mesmo sha não troca o registro, não cria evento e não notifica de novo.

- [ ] **Entrega repetida é idempotente**
  O mesmo webhook entregue duas vezes grava uma vez, escreve um evento e gera uma notificação. A gravação roda na transação de `updatePullRequest` e a notificação usa `dedupeKey` `<cardId>_<sha>`.

- [ ] **Push em outra branch não lê o board**
  Uma suite sem PR em branch que não é a base (a branch de um card antes de abrir PR, por exemplo) não consulta os cards e responde `handled: false`. Suite sem `head_branch` também é ignorada.

- [ ] **Selo no board e no detalhe**
  O card com `baseCheckFailure` mostra o selo "CI da base falhou" na variante `destructive`, também em Concluído, onde hoje nenhum selo de status aparece. No detalhe, o bloco "CI da base" mostra o texto, o link do check (nova aba) e o botão. Sem falha, o bloco não aparece.

- [ ] **Notificação para quem disparou a última etapa**
  A falha notifica só quem disparou a última run do card, respeitando a preferência `base_checks_failed` (ligada por padrão). Sem última run, notifica quem abriu a PR (`dispatchAs`). Os demais membros não recebem.

- [ ] **Abrir card de correção**
  O botão abre o diálogo de rascunho preenchido com o título e o slug do card de origem, o número da PR, a base, o nome e o link do check. Nada é criado até a pessoa enviar; ao enviar, o fluxo é o de qualquer rascunho, inclusive os erros `RUN_NO_CREDENTIAL_FOR_STAGE` e `RUN_EXECUTOR_UNAVAILABLE`. O texto pré-preenchido não sobrescreve o rascunho guardado do diálogo normal.

- [ ] **Permissão do botão**
  Sem papel efetivo `trigger` ou sem executor no board, o botão não aparece, e a API recusa a criação do rascunho mesmo com chamada direta (`requireBoardApi("trigger")`).

- [ ] **Cards antigos**
  Cards mergeados antes da entrega não têm `mergeCommitSha`, não casam com nenhuma suite e continuam abrindo sem erro.

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/pullRequest.ts`)

```ts
export type BaseCheckFailure = {
    app: string;
    name: string;
    conclusion: string;
    url: string;
    at: string;
};

export type CardPullRequest = {
    // ...campos atuais
    /** The commit the merge left on the base; squash makes it differ from the head. */
    mergeCommitSha?: string | null;
    /** The first failed suite of the base on the merge commit, within a day of the merge. */
    baseCheckFailure?: BaseCheckFailure | null;
};

export type PullRequestEvent =
    | { kind: "closed"; merged: boolean; byLogin: string; mergeCommitSha: string | null; at: string }
    // ...demais

export const BASE_CHECKS_WATCH_MS = 86_400_000;

export type BaseCheckSuite = {
    id: number;
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    headBranch: string;
};

export function baseChecksWatching(
    pullRequest: CardPullRequest | null,
    sha: string,
    now: Date
): boolean;
// state merged && mergeCommitSha === sha && !baseCheckFailure && closedAt && now - closedAt <= BASE_CHECKS_WATCH_MS

export function applyBaseCheckFailure(
    pullRequest: CardPullRequest,
    suite: BaseCheckSuite,
    url: string,
    now: Date
): CardPullRequest | null;
// null quando não está em acompanhamento ou a conclusão não está em FIXABLE_CONCLUSIONS
```

`PullRequestSnapshot` ganha `mergeCommitSha: string | null`; `applyPullRequestSnapshot` faz
`mergeCommitSha: snapshot.mergeCommitSha ?? pullRequest.mergeCommitSha ?? null`. Exportar tudo em
`src/index.ts`.

Pseudo-diff do `closed`:

```diff
 case "closed": {
     const state = event.merged ? "merged" : "closed";
     if (pullRequest.state === state) {
-        return pullRequest;
+        return event.mergeCommitSha && !pullRequest.mergeCommitSha
+            ? { ...pullRequest, mergeCommitSha: event.mergeCommitSha }
+            : pullRequest;
     }
     return {
         ...pullRequest,
         state,
         closedAt: event.at,
         closedByLogin: event.byLogin,
+        mergeCommitSha: event.merged ? event.mergeCommitSha : null,
     };
 }
```

### 10.2 SDK

```diff
 // packages/sdk/src/types/notification/notification.ts
     "pr_merged",
+    "base_checks_failed",
 ...
+    base_checks_failed: CardParams & { prNumber: number; checkName: string };
 ...
+    base_checks_failed: true,
```

### 10.3 API

Arquivos:

```
apps/api/(shared)/validation/github-webhook.schema.ts          (merge_commit_sha, check_suite.id, head_branch)
apps/api/(shared)/lib/github/github-client.ts                  (mergePullRequest → Promise<{ sha: string | null }>; GithubPullRequest.mergeCommitSha)
apps/api/(shared)/lib/github/github-rest-client.ts             (schema + toPullRequest + resposta do merge)
apps/api/(shared)/lib/github/github-fake-client.ts             (devolver sha no merge e mergeCommitSha no PR mergeado)
apps/api/(shared)/lib/pull-request/pull-request-webhook.ts     (parseCheckSuite: ramo "base"; closed com mergeCommitSha; handler chama recordBaseCheckSuite)
apps/api/(shared)/lib/pull-request/pull-request-base-checks.ts (novo)
apps/api/(shared)/lib/pull-request/pull-request-actions.ts     (merge grava o sha devolvido)
apps/api/(shared)/lib/pull-request/pull-request-sync.ts        (snapshot com mergeCommitSha)
apps/api/(shared)/lib/pull-request/pull-request-events.ts      (baseChecksFailed)
apps/api/(shared)/lib/board-notifications.ts                   (notifyBaseChecksFailed)
apps/api/(shared)/mappers/card.mapper.ts                       (documento e leitura dos dois campos)
```

Parser:

```ts
export type ParsedBaseCheckSuite = {
    kind: "base";
    repositoryFullName: string;
    installationId: number | null;
    suite: BaseCheckSuite;
};

// parseCheckSuite
if (parsed.data.action !== "completed" || !suite.conclusion) return null;
if (suite.pull_requests.length === 0) {
    return suite.head_branch
        ? { kind: "base", repositoryFullName, installationId, suite: { id: suite.id, app, name, conclusion, headSha: suite.head_sha, headBranch: suite.head_branch } }
        : null;
}
// ...caminho atual
```

`parsePullRequestWebhook` passa a devolver `ParsedPullRequestWebhook | ParsedBaseCheckSuite | null | "invalid"`.
No handler, depois da checagem de board e instalação:

```ts
if ("kind" in parsed && parsed.kind === "base") {
    return { ok: true, handled: await recordBaseCheckSuite(board, parsed, now) };
}
```

Esqueleto do arquivo novo:

```ts
export function baseCheckUrl(repositoryFullName: string, suite: BaseCheckSuite): string {
    return `https://github.com/${repositoryFullName}/commit/${suite.headSha}/checks?check_suite_id=${suite.id}`;
}

export async function recordBaseCheckSuite(
    board: Board,
    parsed: ParsedBaseCheckSuite,
    now: Date
): Promise<boolean> {
    const { suite } = parsed;
    if (suite.headBranch !== board.config.baseBranch || !FIXABLE_CONCLUSIONS.has(suite.conclusion)) {
        return false;
    }
    const cards = await cardRepository.listByBoard(board.id);
    const watching = cards.filter((card) => baseChecksWatching(card.pullRequest, suite.headSha, now));
    const url = baseCheckUrl(parsed.repositoryFullName, suite);
    let handled = false;
    for (const card of watching) {
        let recorded = false;
        const updated = await cardRepository.updatePullRequest(card.id, (stored) => {
            const next = stored.pullRequest && applyBaseCheckFailure(stored.pullRequest, suite, url, now);
            recorded = Boolean(next);
            return next ? { pullRequest: next } : null;
        });
        if (!(recorded && updated?.pullRequest)) continue;
        handled = true;
        await appendBoardUpdate(updated, pullRequestEventText.baseChecksFailed(
            updated.pullRequest.number, updated.pullRequest.baseRef, suite.name, url));
        await notifyBaseChecksFailed(board, updated);
    }
    return handled;
}
```

`FIXABLE_CONCLUSIONS` hoje é `const` local (`pullRequest.ts:352`); `applyBaseCheckFailure` usa ele dentro
do contrato, e a API não precisa importar o conjunto (a checagem antecipada pode chamar uma função
exportada `isFixableConclusion`).

Notificação:

```ts
export async function notifyBaseChecksFailed(board: NotifiedBoard, card: CardRecord): Promise<void> {
    // quietly(...)
    const run = card.lastRun ? await runRepository.findById(card.lastRun.id) : null;
    const recipient = run?.triggeredBy.userId ?? card.pullRequest?.dispatchAs.userId;
    if (!recipient || !card.pullRequest?.baseCheckFailure) return;
    await emitBoardNotifications(board, [{
        type: "base_checks_failed",
        dedupeKey: `${card.id}_${card.pullRequest.mergeCommitSha}`,
        card,
        recipientIds: [recipient],
        params: { prNumber: card.pullRequest.number, checkName: card.pullRequest.baseCheckFailure.name },
    }]);
}
```

Payload de exemplo (trecho relevante do `check_suite`):

```json
{
  "action": "completed",
  "check_suite": {
    "id": 9876543,
    "head_branch": "main",
    "head_sha": "a1b2c3d",
    "conclusion": "failure",
    "app": { "slug": "github-actions", "name": "GitHub Actions" },
    "pull_requests": []
  },
  "repository": { "full_name": "dono/repo" },
  "installation": { "id": 42 }
}
```

Estado gravado no card:

```json
"pullRequest": {
  "state": "merged",
  "baseRef": "main",
  "closedAt": "2026-12-16T10:00:00.000Z",
  "mergeCommitSha": "a1b2c3d",
  "baseCheckFailure": {
    "app": "github-actions",
    "name": "GitHub Actions",
    "conclusion": "failure",
    "url": "https://github.com/dono/repo/commit/a1b2c3d/checks?check_suite_id=9876543",
    "at": "2026-12-16T10:04:12.000Z"
  }
}
```

Tabela de erros: sem mudança (`GITHUB_WEBHOOK_PAYLOAD_INVALID` → 400, `GITHUB_WEBHOOK_PROCESSING_FAILED`
→ 503).

### 10.4 App

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/
  CardBaseChecksFailure.tsx   (novo: selo, texto, link, botão e NewSpecDialog local)
  CardPullRequest.tsx         (renderiza CardBaseChecksFailure quando pullRequest.baseCheckFailure existe)
  BoardCardItem.tsx           (CardStatusBadges mostra o selo também em done)
  NewSpecDialog.tsx           (prop initialText; não grava no storage quando ela vem)
apps/app/shared/lib/notifications.ts                       (tom de base_checks_failed)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountNotificationsForm.tsx (tipo novo na lista)
```

`CardPullRequest` já recebe `board` e `card` (`CardDetailClient.tsx:486-490`); o componente novo deriva
`canTrigger` de `board.access.effectiveRole` e `board.executor`. Com o diálogo local, `onCreated(slug)`
chama `router.push` para a rota do card novo (mesmo `cardHref` do `BoardClient`).

### 10.5 i18n

Chaves na seção 5.4. Nenhuma entrada nova em `apiErrors`.

### 10.6 Documentação

Uma linha em `docs/board/` onde o fluxo da PR descreve o que acontece no merge (procurar a seção do
`pr-flow`), dizendo que o board acompanha o CI da base por 24 horas no commit de merge.

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract)`: campos, evento `closed` com sha, `baseChecksWatching`, `applyBaseCheckFailure`, snapshot; testes.
2. `feat(sdk)`: tipo de notificação `base_checks_failed`.
3. `feat(api)`: schemas, cliente do GitHub (rest e fake) e mapper.
4. `feat(api)`: sha no merge (webhook, botão, sync); testes.
5. `feat(api)`: `recordBaseCheckSuite`, evento e notificação; testes.
6. `feat(app)`: `NewSpecDialog.initialText`, `CardBaseChecksFailure`, selo no board, preferência de notificação; testes.
7. `feat(internationalization)`: chaves novas.
8. `docs(board)` e, por último, `docs(features): base-ci-after-merge`.

Env nova: nenhuma.

## Riscos

- **CI instável na base** gera aviso falso. O card de correção é opcional, e `cancelled` não conta.
- **Mais de uma suite por commit** (Actions e outro App): a primeira falha encerra o acompanhamento; uma
  falha de outro App depois dela não aparece. Aceito no corte ("primeiro resultado").
- **Merge pelo botão sem o `sha` na resposta**: o webhook `closed` preenche depois; o sync é a terceira
  rede.
- **Leitura do board**: cada suite concluída na base lê os cards do board uma vez. A frequência é a de
  pushes na base vezes Apps de CI, próxima da de `findByPullRequest` em cada webhook de PR.
- **Contenção**: a spec marca `pull-request-webhook.ts` como arquivo disputado; outro card que mexa nele
  em paralelo vai conflitar no `parseCheckSuite`.

## Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| 1 | Notificar só quem disparou a última etapa (`lastRun` → `triggeredBy`), com fallback para `dispatchAs` da PR. | spec | sim |
| 2 | Expiração de 24h preguiçosa, comparando `closedAt` com a hora do webhook; sem cron (o único cron da API é diário). | least_impact | não |
| 3 | Guardar `mergeCommitSha` e `baseCheckFailure` dentro de `pullRequest`; base = `baseRef` e instante = `closedAt`, que já existem. | least_impact | não |
| 4 | Casar por `listByBoard` + filtro em memória, só quando `head_branch === config.baseBranch`; sem índice novo. | repo_pattern | não |
| 5 | Só `failure`, `timed_out` e `startup_failure` contam; `cancelled` e verdes não mudam o card. | least_impact | não |
| 6 | "Primeiro resultado" lido como primeira falha: suites verdes não encerram o acompanhamento, porque outro App de CI ainda pode falhar no mesmo commit. | spec | sim |
| 7 | "Abrir card de correção" abre o diálogo de rascunho existente já preenchido; nada é criado até a pessoa enviar. Sem rota nova nem `error.code` novo. | repo_pattern | sim |
| 8 | Botão visível só com papel `trigger` e executor no board, como os outros pontos de rascunho; a API já exige `trigger`. | repo_pattern | não |
| 9 | Selo derivado de `pullRequest.baseCheckFailure`, em `Badge` `destructive`, e não uma entrada em `stageResults`, que é de etapas. | least_impact | não |
| 10 | Commit statuses (`status`) na base ficam fora; só `check_suite`, como na spec. | spec | não |
| 11 | Sha do merge gravado nos três caminhos (webhook, botão, sync), com o webhook só completando o que faltar. | repo_pattern | não |
| 12 | Tipo de notificação novo `base_checks_failed`, ligado por padrão. | repo_pattern | sim |

## Pendências de infra

Nenhuma. A spec confirma que o GitHub App já assina `Check suite` (item T4 do backlog), o
`merge_commit_sha` vem no evento `pull_request` que já é assinado, e não há índice novo nem variável de
ambiente.

## Perguntas em aberto

Nenhuma bloqueante. Registro para revisão: as decisões 1, 6, 7 e 12 são de produto e foram tomadas pela
recomendação da spec ou pelo padrão do repositório.
