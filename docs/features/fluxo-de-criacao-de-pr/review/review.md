# Revisão: PR do card sincronizada com o GitHub e com ações

Escopo: `git diff origin/main...HEAD` da branch `feat/fluxo-de-criacao-de-pr` (80 arquivos), lido contra
`docs/review-checklist.md`. Revisão feita em modo board, fora de ciclo. Não executei o produto nem a suíte de
testes.

## Branch

- `feat/fluxo-de-criacao-de-pr`, reutilizada. Quem nomeou foi o board (`branchPattern`); no modo board a
  revisão não renomeia nem cria branch. Base `origin/main`, upstream `origin/feat/fluxo-de-criacao-de-pr`.
- Não é protegida. O regex do `/review` respondeu `branch OK: feat/fluxo-de-criacao-de-pr`.

## Revisão: fluxo-de-criacao-de-pr

### 🔴 Bloqueante

Nenhum. Nada exige reimplementar.

### 🟡 Atenção

- `apps/api/(shared)/lib/pull-request/pull-request-actions.ts:132` (corrigido): o merge pelo board gravava
  `wasOpen` a partir do card lido antes do merge. Se o webhook `pull_request.closed` chegasse entre o
  `PUT /merge` e a gravação, a linha do tempo recebia duas entradas de merge. Agora `wasOpen` sai do documento
  dentro da transação, como já faziam o webhook e a conferência.
- `packages/kanban-contract/src/pullRequest.ts:151` (corrigido): depois de um merge feito pelo board, o
  webhook `closed` traz `merged_by` igual ao bot do App e sobrescrevia `closedByLogin`. O card passava a
  mostrar "Mergeada por @<app>[bot]" no lugar de quem clicou. Um `closed` que encontra a PR já no mesmo estado
  agora não muda o registro.
- `kit/.claude/commands/resolve-conflicts.md:37` e `.claude/commands/resolve-conflicts.md:37` (corrigido): o
  passo `git merge --no-ff origin/<base>` sem conflito cria o commit na hora, e no `claude -p` pode abrir um
  editor sem ninguém no teclado. Depois disso o `git commit` do Passo 4 falharia por não haver o que commitar.
  O passo passou a usar `--no-commit` e a tratar `Already up to date`. As duas cópias continuam idênticas.
- `apps/api/(shared)/lib/orchestrator/tick-safely.ts:30`: a conferência automática roda dentro da leitura do
  board (`GET /boards/:id/cards`, `cards/route.ts:25`) e é aguardada. Uma vez por minuto por board, essa
  leitura paga até 5 cards × 3 chamadas ao GitHub (PR, compare, check suites, em sequência por card). É o
  desenho do plano (decisão 13); não mudei. A latência vai para a lista do `/test`.

### 🟢 Sugestão / nit

- `packages/kanban-contract/src/pullRequest.ts:316` e `apps/api/(shared)/lib/pull-request/pull-request-sync.ts:83`
  (corrigido): `readSnapshot` gravava `nodeId: ""` quando o GitHub não mandava `node_id`. O guard de
  `markReady` (`pull-request-actions.ts:65`) só testa `null`, então a string vazia ia para a mutation GraphQL.
  `PullRequestSnapshot.nodeId` agora aceita `null`, e `applyPullRequestSnapshot` mantém o id já gravado.
- `apps/api/(shared)/lib/github/github-client.ts:108` (corrigido): `mergePullRequest` declarava a união
  `"merge" | "squash" | "rebase"` à mão. Passou a usar `PullRequestMergeMethod` do contrato (regra 12).
- `packages/kanban-contract/src/boardConfig.ts:45` (corrigido): o JSDoc de `stagePullRequestSchema` tinha
  ficado em cima de `PULL_REQUEST_MERGE_METHODS`. Voltou para o schema.
- `apps/api/(shared)/lib/pull-request/pull-request-actions.ts:66`: "Marcar como pronta" sem `nodeId` lança
  `unprocessable`, que vira `GITHUB_PULL_REQUEST_REJECTED`, com uma copy sobre abrir a PR. Com a correção do
  `nodeId` esse caminho fica raro (PR antiga, gravada antes do campo existir). Não mexi.
- `apps/app/.../boards/(hooks)/useBoardCardCrud.tsx:230`: `expectedHeadSha` cai para `""` quando o card não
  tem `headSha`, e a API responde `VALIDATION_FAILED`. `pullRequestActionRefusal` não olha `headSha`, então o
  botão fica habilitado nesse caso. Também é dado antigo. Não mexi.
- `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts:22`: chama `tickSafely(board)` sem o estado de
  sync, então cada fim de execução faz a transação `claimPullRequestCheck` (1 leitura) mesmo dentro dos 60 s.
  O custo é pequeno e limitado ao número de execuções.

### ✅ OK

- Guards espelhados: o sync usa `requireBoardApi("view")`; ready, update-branch, merge e resolve-conflicts
  usam `"trigger"`, o mesmo papel (`operator`) das rotas `runs` e `pull-request` que já existiam. O app só
  mostra as ações com `canTriggerStages(effectiveRole)` (`CardPullRequest.tsx:533`).
- Segredos: o token de instalação só aparece em `github-rest-client.ts`; as rotas devolvem `toCardDTO`, que
  remove `nodeId`, `dispatchAs`, `commentRunsAt` e `pullRequestCheckedAt`.
- `error.code`: os oito códigos novos estão em `apiErrors`. Os reaproveitados (`CARD_RUN_ACTIVE`,
  `CARD_NOT_IN_PULL_REQUEST_STAGE`, `RUN_NO_CREDENTIAL_FOR_STAGE`, `RUN_EXECUTOR_UNAVAILABLE`,
  `GITHUB_APP_NOT_CONFIGURED`) já tinham copy. `apiErrorCodes` passa.
- i18n: nenhuma string solta no JSX novo. O texto da linha do tempo em `pull-request-events.ts` segue o padrão
  que já existia para esses eventos.
- Transições: o merge e a conferência levam o card para fora da etapa só por `settlePullRequest`, via
  `recordPullRequestClosed`. O gatilho `pr_conflict` não abre PR nem conta no limite por hora de
  comentários, e a execução termina na mesma etapa porque `resolveTransition` mantém em `idle` a etapa que
  tem `pullRequest` (`cardState.ts:89`).
- Corridas: a ação relê a PR com `respectFloor: false` e recusa se o `headSha` mudou. O merge manda `sha` e o
  update manda `expected_head_sha`, então o GitHub recusa de novo se a cabeça andar entre a leitura e a
  escrita. A execução ativa é conferida no dado relido.
- Orçamento de leitura: a trava de 60 s fica no documento do board, que o guard já lê. Dentro do intervalo
  a conferência retorna antes de qualquer leitura; fora dele são 1 transação e 1 consulta por igualdade
  (`listByStage`). As gravações de controle (`claimPullRequestSync`, `markPullRequestChecked`,
  `claimPullRequestCheck`) não mexem em `updatedAt` nem na revisão.
- `mergeable` nulo vira `unknown`, que desabilita o merge e mostra "Calculando se dá para mergear…". O compare
  roda mesmo assim, então "Atualizar com <base>" continua disponível se a branch está atrás.
- Contrato como fonte única: `PullRequestMergeability`, `PullRequestSnapshot`, `pullRequestActionRefusal` e
  os intervalos moram em `@repo/kanban-contract`. O app usa a mesma função de recusa que a API.
- `.claude/commands/resolve-conflicts.md` existe (commit `e52d534`) e é igual ao do kit. O item "incompleto"
  do handoff está fechado.

### 👁 Verificar no `/test`

1. Roteiro principal do plano (8.1) no emulador: card em Aguardando PR com "Em dia com main" e "Conferido às
   …", merge desabilitado por rascunho, marcar pronta, merge com diálogo, card em Concluído com "PR #n
   mergeada por @login pelo board (merge)". Repro: `pnpm emulators` + `pnpm seed` + `pnpm dev`.
2. Recusas por slug (`qa-pr-behind`, `qa-pr-conflict`, `qa-pr-checks-failing`, `qa-pr-head-moved`,
   `qa-pr-merged`): `curl -i -X POST .../cards/<slug>/pull-request/<ação> -H 'Cookie: …' -d
   '{"expectedHeadSha":"<sha do card>"}'` e conferir status e `error.code`.
3. Merge seguido do webhook `closed` (correção desta revisão): depois do merge pelo board, reenviar o
   `pull_request.closed` com `merged_by.login` de um bot. A linha do tempo deve ter uma entrada só e o card
   deve continuar com "Mergeada por @<quem clicou>".
4. `qa-pr-conflict` com "Resolver conflitos": execução com gatilho `pr_conflict` e comando
   `/resolve-conflicts` na linha do tempo; ao terminar, o card continua na etapa de PR.
5. `viewer` com sessão real: vê "Sincronizar agora", não vê as ações, e o POST nas rotas de ação responde 403.
   O teste de rota cobre só com guard mockado.
6. Latência da leitura do board no minuto da conferência: medir o `GET /boards/:id/cards` com 3 a 5 cards
   abertos na etapa de PR, dentro e fora da janela de 60 s.
7. Duas abas no mesmo board: a ação feita numa aparece na outra em até 15 s. No painel de rede, leituras
   `unchanged` entre conferências, e conferência sem mudança não move a revisão.
8. 375 px, light e dark: bloco da PR com estado, conferência e até quatro botões, com o motivo da recusa
   embaixo, sem rolagem horizontal.
9. GitHub App real (pendência de infra em `docs/PRE-PRODUCTION.md`): Contents write,
   `markPullRequestReadyForReview` com token de instalação, check suites reais e `behind_by`.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `applyPullRequestEvent` com `closed` sobre PR já mergeada mantém `closedAt` e `closedByLogin` | aberta, nova (correção desta revisão) |
| `applyPullRequestSnapshot` com `nodeId: null` mantém o id gravado | aberta, nova (correção desta revisão) |
| Ação de merge quando o documento já está `merged` (webhook antes da gravação) não escreve a linha do tempo de novo | aberta, nova (correção desta revisão) |
| `BoardColumnsPreview` com `onConflict` sem teste próprio | continua aberta (handoff) |
| `listByStage` e transações de claim contra o Firestore real | fora de escopo: o plano decidiu não ter teste de emulador (só igualdades); o `fakeFirestore` cobre a lógica |
| `/resolve-conflicts` é prosa, nenhum teste o exerce | fora de escopo para teste automatizado; o item 4 da lista acima confere o disparo |

As suítes de `@repo/kanban-contract` e `api` precisam rodar no `/test`, porque esta revisão mudou
`applyPullRequestEvent`, `applyPullRequestSnapshot` e o merge.

## Decisões em aberto

Nenhuma de produto. Decisões técnicas tomadas na revisão, todas pela regra `least_impact`:

1. `closed` redundante não reescreve quem fechou. A alternativa era filtrar o bot no webhook, o que exigiria
   saber o login do App.
2. `resolve-conflicts` com `--no-commit` e saída `success` em `Already up to date`.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm turbo run typecheck` (`api`, `app`, `@repo/kanban-contract`, `@repo/sdk`, `runner`) | 5 de 5 ok, sem cache, depois das correções |
| `pnpm check` | 1004 arquivos, sem diagnóstico |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

## Plano de commits

Os commits da implementação já estão na branch. Ficam só as correções desta revisão, na ordem de
dependência:

1. `fix(kanban-contract): keep the recorded closer and node id when a pull request is read again`
   `packages/kanban-contract/src/pullRequest.ts`, `packages/kanban-contract/src/boardConfig.ts`
2. `fix(api): record a board merge once and keep the stored pull request node id`
   `apps/api/(shared)/lib/pull-request/pull-request-actions.ts`,
   `apps/api/(shared)/lib/pull-request/pull-request-sync.ts`, `apps/api/(shared)/lib/github/github-client.ts`
3. `fix(claude): merge the base without auto-commit in resolve-conflicts`
   `.claude/commands/resolve-conflicts.md`, `kit/.claude/commands/resolve-conflicts.md`
4. `docs(features): fluxo-de-criacao-de-pr`
   `docs/features/fluxo-de-criacao-de-pr/review/review.md`, `docs/features/fluxo-de-criacao-de-pr/STATE.md`

## Commits realizados

- `87782f2` fix(kanban-contract): keep the recorded closer and node id when a pull request is read again
- `b117a0f` fix(api): record a board merge once and keep the stored pull request node id
- `a8459bb` fix(claude): merge the base without auto-commit in resolve-conflicts
- `docs(features): fluxo-de-criacao-de-pr`, com este arquivo e o `STATE.md`

A etapa rodou em modo board, então os commits e o push foram feitos sem confirmação, na branch
`feat/fluxo-de-criacao-de-pr`, e foram enviados ao remoto.
