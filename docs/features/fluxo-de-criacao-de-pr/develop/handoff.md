# Handoff do develop: PR do card sincronizada com o GitHub e com ações

Plano: `analyze/plan.md`. Nada foi commitado nem enviado; tudo está no working tree da branch
`feat/fluxo-de-criacao-de-pr`.

## O que ficou incompleto

- **`.claude/commands/resolve-conflicts.md` deste repositório não foi criado.** A gravação em `.claude/` foi
  negada pelo ambiente. O texto completo está em `kit/.claude/commands/resolve-conflicts.md`; basta copiar o
  arquivo para `.claude/commands/`. Sem ele, o `onConflict: /resolve-conflicts` do `.kanban/board.yml` deste
  repositório aponta para um comando que não existe aqui (o kit e o código estão prontos).
- `docs/board/DECISIONS.md` ganhou duas linhas na tabela "Decisões tomadas"; o plano pedia o arquivo, não o
  texto exato.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Contrato: mergeabilidade, snapshot, recusas, constantes | `packages/kanban-contract/src/pullRequest.ts` |
| `mergeMethod`, `onConflict`, diff | `packages/kanban-contract/src/boardConfig.ts`, `boardConfigDiff.ts` |
| Gatilho `pr_conflict` | `packages/kanban-contract/src/run.ts` |
| SDK: DTO, 5 actions | `packages/sdk/src/types/board/card.ts`, `packages/sdk/src/actions/boardCard/action.ts` |
| Cliente GitHub (7 métodos), erros, falso do emulador | `apps/api/(shared)/lib/github/github-client.ts`, `github-rest-client.ts`, `github-errors.ts`, `github-fake-client.ts`, `github-sample-repositories.ts` (o repositório de exemplo ganhou `onConflict` e `mergeMethod`) |
| Dados: mapper do card e do board, repositórios | `mappers/card.mapper.ts`, `mappers/board.mapper.ts`, `repositories/card.repository.ts` (`listByStage`, `claimPullRequestSync`, `markPullRequestChecked`, `pullRequestSyncedAt` no `updatePullRequest`), `repositories/board.repository.ts` (`claimPullRequestCheck`) |
| Conferência (sync, reconcile, fechamento reaproveitado) | `lib/pull-request/pull-request-sync.ts` (novo), `pull-request-closure.ts` (novo), `pull-request-events.ts` (textos novos), `pull-request-webhook.ts`, `pull-request-open.ts`, `lib/orchestrator/tick-safely.ts` |
| Ações e validação | `lib/pull-request/pull-request-actions.ts` (novo), `validation/pull-request-action.schema.ts` (novo) |
| Rotas | `app/(routes)/boards/[id]/cards/[slug]/pull-request/{sync,ready,update-branch,merge,resolve-conflicts}/route.ts` |
| Conflito com agente | `lib/orchestrator/decide.ts` (`planPrConflictRun`), `lib/orchestrator/orchestrator.ts` |
| App | `boards/(hooks)/useBoardCardCrud.tsx` (5 mutations), `boards/(components)/CardPullRequest.tsx`, `BoardColumnsPreview.tsx` |
| i18n | `translations/apps/app/pages/common/boards.ts` (bloco `pullRequest`, `configPreview`, `columns.prConflict`), `translations/packages/shared/utils.ts` (`apiErrors`) |
| Kit e config | `kit/.claude/commands/resolve-conflicts.md` (novo), `kit/apply.mjs`, `kit/.kanban/board.yml`, `.kanban/board.yml`, `kit/README.md` |
| Docs | `docs/board/ACCESS.md`, `docs/PRE-PRODUCTION.md`, `docs/board/CONTRACT.md`, `docs/board/DECISIONS.md`, `docs/board/ARCHITECTURE.md` |

Todos os caminhos da API são relativos a `apps/api/`, e os do app, a
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/`.

## Contrato

- `CardPullRequest` ganhou `nodeId`, `mergeability` e `behindBy`. Quem consome: mapper do card, `pull-request-open.ts`,
  `decide.ts`, webhook, sync, ações e o app. `CardPullRequestDTO` omite `nodeId`.
- `CardDTO` ganhou `pullRequestSyncedAt`. `CardRecord` ganhou `pullRequestCheckedAt`, que `toCardDTO` remove.
- `BoardSyncState` ganhou `pullRequestCheckedAt` (não entra no `BoardDTO`).
- `StageConfig` ganhou `onConflict` e `pullRequest.mergeMethod` (padrão `merge`). `RUN_TRIGGERS` ganhou `pr_conflict`.
- `GithubClient` ganhou `getPullRequest`, `findLatestPullRequest`, `compareBehindBy`, `listCheckSuites`,
  `markReadyForReview`, `updatePullRequestBranch`, `mergePullRequest`. Quem implementa: o cliente REST e o falso.

## Códigos de erro novos

`PULL_REQUEST_NOT_OPEN`, `PULL_REQUEST_HEAD_CHANGED`, `PULL_REQUEST_NOT_MERGEABLE`,
`PULL_REQUEST_CHECKS_NOT_PASSING`, `PULL_REQUEST_NOT_BEHIND`, `PULL_REQUEST_UPDATE_REJECTED`,
`PULL_REQUEST_NOT_IN_CONFLICT`, `PULL_REQUEST_CONFLICT_COMMAND_MISSING`. Os oito estão em `apiErrors`
(`pnpm --filter api test apiErrorCodes` → 2 testes passando). Os dois `GithubApiErrorKind` novos
(`head_changed`, `not_mergeable`) respondem `PULL_REQUEST_HEAD_CHANGED` e `PULL_REQUEST_NOT_MERGEABLE`, 409.

## Desvios do plano e decisões tomadas sem você

1. **`recordPullRequestClosed` está em `pull-request-closure.ts`, não em `pull-request-events.ts`.**
   `pull-request-events.ts` é importado pelo orquestrador e a função chama `settlePullRequest`, que vive no
   orquestrador; no mesmo arquivo isso viraria import circular. (`repo_pattern`)
2. **Ações usam `respectFloor: false` na leitura forçada.** O plano mandava `force: true` com o piso de 5 s;
   um "Sincronizar agora" seguido de "Fazer merge" em menos de 5 s agiria sobre o estado gravado. Só o botão de
   sincronizar respeita o piso. (`least_impact`)
3. **Botões visíveis por condição**, além do `disabled` do plano: "Marcar como pronta" só com rascunho,
   "Atualizar com `<base>`" só atrás da base, "Resolver conflitos" só em conflito e com `onConflict`. "Fazer
   merge" sempre aparece com PR aberta. O motivo da recusa aparece embaixo do botão desabilitado.
   (`least_impact`)
4. **PR fechada sem merge, lida pela conferência, vira "fechada sem merge por @GitHub".** O GitHub não diz
   quem fechou, só quem mergeou. O webhook continua trazendo o login real. Nome visível ao usuário: se preferir
   outro texto sem "por @…", é troca em `pull-request-sync.ts` (`UNKNOWN_CLOSER_LOGIN`).
5. **Adoção de PR pela conferência automática** usa o dono do board como `dispatchAs` (via
   `boardMemberRepository.findActive(ownerGithubId)`); no "Sincronizar agora" usa quem clicou. Se o dono não
   tem registro ativo, não adota.
6. Cliente falso: `findOpenPullRequest` também registra a PR na sobreposição; número desconhecido depois de
   reiniciar a API só é reconhecido para as branches `feat/qa-pr-*` (o número sai do nome da branch).
7. Em `resolve-conflicts` a API confere o executor (`chooseExecutorFor`) como a rota de runs, e responde
   `RUN_NO_CREDENTIAL_FOR_STAGE` ou `RUN_EXECUTOR_UNAVAILABLE`.

## Decisões em aberto

Nenhuma de produto. Só o item "O que ficou incompleto" (copiar o comando para `.claude/commands/`).

## Validação (instrumentos)

- `pnpm turbo run lint typecheck test` → 27 tarefas, todas com sucesso. Testes: `kanban-contract` 317, `api` 1428 em 111 arquivos, `app` 847 em 107 arquivos, `sdk` 12, `runner` 94, `e2e` 16.
- `pnpm check` → sem diagnóstico (1004 arquivos).
- `pnpm --filter @repo/internationalization typecheck` → ok. `pnpm --filter api test apiErrorCodes` → 2 passando.
- Não rodei `test:emulator`, e2e nem subi app ou browser.

Testes novos ou ampliados (todos Vitest, nível barato): `pullRequest.test.ts`, `boardConfig*.test.ts` (contrato);
`githubRestClient`, `githubFakeClient`, `pullRequestSync` (novo), `pullRequestActions` (novo),
`pullRequestActionRoutes` (novo), `tickSafely` (novo), `cardReadBudget`, `boardRevisionWrites`,
`orchestratorDecide`, `orchestratorPullRequest`, `cardMapper` (API); `cardPullRequest`, `useBoardCardCrud` (app).
O que cada um mediu: o sync e o `cardReadBudget` provam, com `vi.mock` dos repositórios, que não há leitura
dentro de 60 s, que a trava do board é pedida uma vez, que o limite é 5 cards e que sem mudança o card não é
escrito (`updatePullRequest` não é chamado). O `boardRevisionWrites` prova, contra o `fakeFirestore`, que
`claimPullRequestSync`, `markPullRequestChecked` e `claimPullRequestCheck` não escrevem revisão nem `updatedAt`.

## A verificar no `/test`

Nada abaixo foi medido; só o código e os testes unitários acima.

1. Emulador (`pnpm emulators` + `pnpm seed` + `pnpm dev`), roteiro 8.1 do plano: card até Aguardando PR com
   "Em dia com main", "Conferido às …", merge desabilitado por rascunho → marcar pronta → merge com diálogo →
   Concluído com "PR #n mergeada por @login pelo board (merge)".
2. Slugs `qa-pr-behind`, `qa-pr-conflict`, `qa-pr-checks-failing`, `qa-pr-head-moved`, `qa-pr-merged`: os
   estados, as recusas e o toast. Repro de cada um: `curl -i -X POST .../pull-request/<ação> -H 'Cookie: …' -d
   '{"expectedHeadSha":"<sha do card>"}'` e conferir o `error.code`.
3. `qa-pr-conflict` com `/resolve-conflicts`: o executor falso não resolve o conflito; conferir só o disparo
   (gatilho `pr_conflict`, comando, linha do tempo). Exige o arquivo `.claude/commands/resolve-conflicts.md`
   para o runner real.
4. `viewer` (logins de `SAMPLE_COLLABORATOR_ROLES`): vê "Sincronizar agora", não vê ações; POST nas rotas de
   ação responde 403 (o teste de rota cobre com guard mockado, não com sessão real).
5. Duas abas no mesmo board: a ação feita numa aparece na outra em até 15 s. Painel de rede: leituras
   `unchanged` entre conferências, e conferência sem mudança não move a revisão.
6. Layout em 375 px, light e dark: bloco da PR com estado, conferência e até quatro botões sem rolagem
   horizontal. Nenhuma medição de layout foi feita.
7. Com o GitHub App real (pendência de infra): Contents write, `markPullRequestReadyForReview` com o token de
   instalação, check suites reais e `behind_by`. Registrado em `docs/PRE-PRODUCTION.md`.

## Lacunas de teste conhecidas

- Sem teste de emulador para `listByStage` e as transações de claim contra o Firestore real; o plano decidiu
  não ter (só igualdades, mesmo padrão do `updatePullRequest`). O `fakeFirestore` cobre a lógica.
- `BoardColumnsPreview` com `onConflict` não tem teste próprio.
- O comando `/resolve-conflicts` é prosa; nenhum teste automatizado o exerce.
