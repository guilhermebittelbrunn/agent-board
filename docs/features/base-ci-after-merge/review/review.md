# Revisão: CI da base depois do merge

Escopo: `git diff origin/main...HEAD` na branch `feat/base-ci-after-merge` (40 arquivos, cerca de 1.800
linhas em `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization` e `docs`). A revisão rodou em modo board, dentro de um ciclo.

## Branch

- `feat/base-ci-after-merge`, reutilizada. No modo board quem nomeia a branch é o board, então o revisor
  não renomeia nem cria outra. Base `main`, já mergeada na branch.
- Regex de validação do nome: passou (`branch OK: feat/base-ci-after-merge`).

## Revisão — base-ci-after-merge

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:195`: a suite só vira suite da base quando
  `pull_requests` vem vazio. O GitHub preenche `pull_requests` com toda PR aberta cuja head tenha o mesmo
  `head_branch` e `head_sha`. Num repositório com PR de release aberta a partir da base (ex.: `main` →
  `production`), a suite do commit de merge chega com essa PR na lista, segue o caminho da PR aberta e o
  card mergeado nunca recebe o aviso. Não é regressão (antes a suite também não chegava ao card) e a
  correção muda o formato do parser, então ficou registrada como decisão e não foi aplicada.
- `packages/internationalization/translations/apps/app/shared/notifications.ts:61`: o corpo da notificação
  dizia "O CI de {cardTitle} falhou na base", como se o CI fosse do card. **Corrigido**: "Depois do merge da
  PR #{prNumber} de {cardTitle}, o CI da base falhou ({checkName}), no board {boardName}." Mesmos
  placeholders. É texto visível, registrado como decisão de produto.

### 🟢 Sugestão / nit

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:252-256`: o JSDoc de
  `parsePullRequestWebhook` ainda dizia que uma suite sem PR devolve `null`. **Corrigido**: agora diz
  "a suite with neither pull requests nor a branch".
- `apps/api/(shared)/lib/pull-request/pull-request-base-checks.ts:39`: cada suite com falha na base lê
  todos os cards do board (`listByBoard`). Só acontece para suite com falha na branch base, depois da
  checagem de branch e de conclusão, então o custo fica restrito. Fica como nota, sem mudança.
- `apps/app/.../boards/(components)/CardBaseChecksFailure.tsx:75`: o link abre em nova aba sem aviso para
  leitor de tela. O link da própria PR em `CardPullRequest.tsx:167` segue o mesmo padrão; mudar só aqui
  deixaria os dois diferentes. Sem mudança.
- A base só é observada por `check_suite`. CI que reporta por `status` (status de commit legado) não gera
  aviso. Está dentro do corte da spec, que fala em `check_suite`.

### ✅ OK

- Contrato primeiro: `BaseCheckFailure`, `BaseCheckSuite`, `baseChecksWatching`, `applyBaseCheckFailure` e
  `BASE_CHECKS_WATCH_MS` vivem em `@repo/kanban-contract` (`pullRequest.ts`); o app importa o tipo de lá.
- Fronteira do webhook: o ramo da base (`pull-request-webhook.ts:379`) roda depois de achar o board pelo
  repositório e conferir `installationId`. A URL do check é montada no servidor com o `full_name` do
  repositório e um `head_sha` que precisa ser igual ao `mergeCommitSha` gravado, então o link mostrado no
  card não vem livre do payload.
- Casamento pelo sha do merge: `closed` grava `merge_commit_sha`; `closed` repetido só preenche o sha que
  faltava e preserva `closedByLogin`; o merge pelo botão grava o `sha` da resposta do `PUT .../merge`; o
  sync e a adoção passam por `applyPullRequestSnapshot`, que mantém o sha guardado quando o snapshot não
  traz e limpa quando a PR está aberta. O REST client só devolve `mergeCommitSha` para PR mergeada.
- Janela de 24h: `baseChecksWatching` compara `closedAt` com a hora do webhook (expiração preguiçosa,
  decisão 2 do plano) e para na primeira falha gravada.
- Idempotência: `applyBaseCheckFailure` roda de novo dentro da transação de `updatePullRequest`
  (`pull-request-base-checks.ts:52`); segunda entrega devolve `null`, não escreve evento nem notifica. A
  notificação ainda leva `dedupeKey` `<cardId>_<mergeCommitSha>`.
- Fluxo da PR aberta: o caminho com `pull_requests` não vazio é o mesmo de antes. Suites sem PR em outra
  branch passam a ler o board uma vez e voltam `handled: false` sem ler cards, como antes.
- Notificação: `notifyBaseChecksFailed` usa `quietly`, manda só para `triggeredBy` da última run (fallback
  `dispatchAs`, `board-notifications.ts:383`) e passa pela audiência do board e pelas preferências
  (`base_checks_failed`, ligada por padrão no SDK).
- Autorização espelhada: o botão "Abrir card de correção" exige `canTriggerStages` e executor; a rota
  `POST /boards/[id]/drafts` exige `requireBoardApi("trigger")`.
- `NewSpecDialog` com `initialText` não lê, grava nem apaga o rascunho guardado em nenhum dos quatro
  pontos (`NewSpecDialog.tsx:102` e usos).
- i18n: todo texto novo vem do dicionário; nenhum `error.code` novo.
- Mapper: `toBaseCheckFailure` descarta registro sem `url` e normaliza `at`; `pullRequestDocument`
  converte `at` para `Date`.
- Segurança (`security-audit`, modo guidance, por leitura): sem achado. Superfícies tocadas: webhook do
  GitHub e cliente REST. Nenhum segredo novo, nenhuma rota nova.
- UI (`web-design-guidelines`, por leitura): bloco com `h3` abaixo do `h2` do cartão, link com texto
  descritivo, botão com `type="button"`. O diff não tem animação, então a `review-animations` não se
  aplica.

### 👁 Verificar no `/test`

- Selo "CI da base falhou" em Concluído, em claro, escuro e 390px. Repro: gravar no emulador um card
  `done` com `pullRequest.state: "merged"`, `mergeCommitSha` e `baseCheckFailure`.
- Posição do bloco "CI da base" dentro do cartão da PR, acima do link da PR, sem card dentro de card; o
  link abre o check em nova aba.
- "Abrir card de correção": abre o diálogo com o texto preenchido, cria o rascunho e navega para o card
  novo; o rascunho guardado do diálogo normal continua intacto depois (abrir "Nova spec" e conferir).
- Papel `read` e board sem executor: sem botão, link visível.
- Notificação no sino só para quem disparou a última etapa, com o texto novo. Repro: `check_suite`
  assinado com o segredo de dev, `head_branch` igual à base, `pull_requests: []`, `head_sha` igual ao
  `mergeCommitSha`.
- Entrega repetida do mesmo webhook contra o emulador (transação real do Firestore): um evento e uma
  notificação. Os testes cobrem só com repositório falso.
- Merge pelo botão contra o GitHub real: o `sha` da resposta do `PUT .../merge` só foi lido em teste com
  resposta simulada. Sem GitHub real no ambiente, registrar como não medido.

## Lacunas de teste

- `reconcilePullRequests` adotando PR já mergeada sem asserção de `mergeCommitSha`: continua aberta.
- Bloco com `board.executor` nulo: continua aberta para o caso visual; o botão escondido já tem teste.
- Teste de lib isolado `pull-request-base-checks.test.ts` previsto no plano: fora de escopo, porque os
  casos (branch diferente não lê cards, grava uma vez, verde não grava, destinatário) estão em
  `pullRequestWebhook.test.ts` e `boardNotifications.test.ts`.
- Nova: suite da base com `pull_requests` preenchido por PR de release aberta (achado 🟡) não tem teste;
  vale um teste que documente o comportamento atual.
- O texto da notificação mudou; nenhum teste afirma o texto antigo (`notificationCopy.test.ts` confere só
  a presença do tipo).

## Decisões em aberto

1. Suite da base com PR de release aberta (achado 🟡): não aplicado. Recomendação: em follow-up, quando
   `head_branch` for a base do board, chamar também `recordBaseCheckSuite` no caminho com PR. Regra:
   menor impacto (a mudança altera o formato do parser num arquivo disputado com outras specs).
2. Texto do corpo da notificação reescrito para não atribuir o CI ao card. Regra: menor impacto, mesmos
   placeholders. Decisão de produto (texto visível).

## Gates

- Typecheck: `api`, `app`, `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization`, 5 de 5 sem
  erro.
- `pnpm check`: 1.551 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 2 passando.
- Suíte de testes não rodada aqui (é do `/test`).

## Plano de commits

1. `docs(api): describe base suites in the webhook parser doc` em
   `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts`
2. `fix(internationalization): clarify base CI failure notification body` em
   `packages/internationalization/translations/apps/app/shared/notifications.ts`
3. `docs(features): base-ci-after-merge review` em
   `docs/features/base-ci-after-merge/review/review.md` e `docs/features/base-ci-after-merge/STATE.md`

Commits realizados:

- `6855799b` docs(api): describe base suites in the webhook parser doc
- `42b2ffc0` fix(internationalization): clarify base CI failure notification body
- `docs(features): base-ci-after-merge review`, com este arquivo e o `STATE.md`

Os três commits foram enviados para `origin/feat/base-ci-after-merge` pelo disparo do board.
