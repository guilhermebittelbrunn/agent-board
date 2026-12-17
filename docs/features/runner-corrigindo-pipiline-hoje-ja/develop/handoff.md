# Handoff do develop: runner corrige a pipeline da PR

Implementado na ordem do plano (contrato, API, runner, app, i18n, comando, kit, board.yml, docs). Nada foi
commitado. A escrita em `.claude/commands/` funcionou, então o comando existe nos dois lugares.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| Contrato: commit status como check | `packages/kanban-contract/src/pullRequest.ts` (`source`, `description`, evento `commit_status`, `commitStatusCheck`, chave `source:app` em `withCheck`, `checksSettled` com `now` e `STALE_PENDING_STATUS_MS`, teto 20) |
| Contrato: relatório "nada corrigível" | `packages/kanban-contract/src/agentContract.ts` (`checksReportSchema`, `unfixableCheckSchema`, `isUnfixableChecksRun`, campo em `completeStageInputSchema`); `settleUnfixableChecks` em `pullRequest.ts` |
| API: leitura de status | `github-client.ts` (`listCommitStatuses`), `github-rest-client.ts`, `github-fake-client.ts` (devolve `[]`), novo `pull-request/pull-request-head-checks.ts` (`listHeadChecks`), `pull-request-checks.ts`, `pull-request-sync.ts`, `mappers/card.mapper.ts` (`toCheck` lê `source`/`description`), `agent-card-view.ts` |
| API: webhook `status` | `pull-request-webhook.ts` (`parseStatus`, `headSha` no parsed, busca por cabeça com `listByBoard`), `validation/github-webhook.schema.ts` (`statusEventSchema`) |
| API: run sem correção | `agent-tools.ts`, `orchestrator.ts` (`completeRun`, `appendUnfixableChecks`), `decide.ts` (`planCompletion`, `settledByUnfixableChecks`), `pull-request-events.ts` (`checksUnfixable`) |
| Runner | `apps/runner/src/session.ts` (`GH_READ_TOOLS`) |
| App | `CardDetailClient.tsx` (PR logo abaixo de `CardDetails`, `aside` só com histórico), `CardPullRequest.tsx` (key por `source:app`) |
| i18n | `boards.ts`: `conclusion.in_progress = "Em andamento"` |
| Comando | `.claude/commands/fix-checks.md`, `kit/.claude/commands/fix-checks.md` (mesmo texto; só o passo dos gates muda: o do repo cita `pnpm check` e `pnpm turbo run typecheck test`) |
| Kit e board.yml | `kit/apply.mjs` (`KIT_COMMANDS`), `kit/README.md`, `kit/.kanban/board.yml`, `.kanban/board.yml` (`onChecksFailed: /fix-checks` ligado) |
| Docs | `docs/board/CONTRACT.md`, `ACCESS.md`, `ARCHITECTURE.md`, `docs/PRE-PRODUCTION.md` (nova pendência de infra) |

Testes novos ou alterados: `pullRequest.test.ts` e `agentContract.test.ts` (contrato), `pullRequestWebhook`,
`orchestratorDecide`, `githubRestClient`, `agentToolsRoutes` (API), `session.test.ts` (runner),
`cardPullRequest.test.tsx` (app). Os mocks de `GithubClient` em `boardAccess`, `pullRequestSync`,
`pullRequestActions` e `pullRequestChecks` ganharam `listCommitStatuses`.

## Contrato

- `PullRequestCheck` ganha `source?` e `description?`; `CardPullRequestDTO` herda sem mudar o SDK.
  Consumidores: mapper do card, `agent-card-view`, `CardPullRequest`, `summarizeChecks`/`failedChecks`.
- `PULL_REQUEST_WEBHOOK_EVENTS` inclui `status`; `completeStageInputSchema` aceita `checksReport` opcional
  (retrocompatível).
- `get_card.pullRequest.failedChecks[]` agora traz `source` (`"suite"` quando ausente) e `description`.

## Códigos de erro novos

Nenhum. `status` inválido usa `GITHUB_WEBHOOK_PAYLOAD_INVALID`; `checksReport` inválido cai em
`VALIDATION_FAILED`. Sem entrada nova em `apiErrors`.

## Desvios do plano

- `completeRun` recebe `checksReport` e `trigger` (o trigger vem de `ctx.run.trigger` em `agent-tools`) e calcula
  `isUnfixableChecksRun` uma vez; `planCompletion` recebe só o booleano `checksUnfixable`, como no plano.
- `listHeadChecks` captura `GithubApiError` só da leitura de status e segue com as suítes. O plano dizia "segue o
  tratamento atual (null)" na seção 4.1 e "o board segue só com as suítes" na 10.6; escolhi a segunda, porque sem a
  permissão nova o gatilho de checks deixaria de funcionar para suítes.
- `kit/.claude/commands/fix-checks.md` é genérico no passo dos gates (o plano pedia a mesma versão com os gates do
  agent-board só no repo).
- Teste do `CardDetailClient` (posição do bloco da PR) não foi escrito: o componente depende de muitos hooks e
  não tem teste de render; fica para o `/test` (ver abaixo).
- Dois `docs/board/` além dos listados: `ARCHITECTURE.md` descrevia o gatilho `onChecksFailed` e ficaria
  desatualizado.

## Decisões em aberto

Nenhuma. Pendência de infra registrada em `docs/PRE-PRODUCTION.md` (permissão Commit statuses: read, evento
Status, `gh auth status` nas máquinas).

## Validação

Comandos: `pnpm check` e, por workspace, `pnpm --filter <w> typecheck` e `pnpm --filter <w> test`.

- `pnpm check`: sem erros (1360 arquivos).
- Typecheck de `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization`, `api`, `runner`, `app`: sem erro.
- `@repo/kanban-contract`: 28 arquivos, 528 testes. `@repo/sdk`: 16. `@repo/internationalization`: 33.
- `api`: 152 arquivos, 2033 testes (inclui `apiErrorCodesTranslated`, sem código novo).
- `runner`: 26 arquivos, 350 testes.
- `app`: na rodada completa, 3 falhas (`boardColumnsMove`, `boardListView`, `cardQuestionsForm`) com o
  processo sob carga. Rodados sozinhos com `cardPullRequest`, os 4 arquivos passam (69 testes). Uma rodada
  anterior do `app` passou inteira (179 arquivos, 1507 testes). Tratei como instabilidade de tempo; não toquei
  nesses arquivos.
- `pnpm turbo run typecheck test` com filtros falhou por timeout de worker em `@repo/shared` (pacote que não
  alterei) e abortou o resto; por isso rodei por workspace.

## A verificar no `/test`

- Tela do card com PR nos três modos (página inteira, janela lado a lado, painel lateral): bloco da PR logo
  abaixo de "Detalhes" e histórico sozinho na lateral. Instrumento que falta: `agent-browser` com card seedado com
  `pullRequest`. Sem PR, o layout deve ficar igual.
- Check `source: "status"` `in_progress` mostra "Em andamento" na tela (o componente foi testado em jsdom, a tela
  não foi vista).
- Linha do tempo com o texto `checksUnfixable` depois de um `complete_stage` com `checksReport` numa run
  `pr_checks` real no emulador. O caminho `planCompletion` está coberto por teste unitário; a gravação do evento
  em `completeRun` não tem teste.
- Chamada HTTP real de `complete_stage` com `checksReport` inválido (esperado 400 `VALIDATION_FAILED`).
- `/fix-checks` contra GitHub e Vercel reais: depende da permissão nova do App; está em `docs/PRE-PRODUCTION.md`.
- Runner com `sandbox.enabled`: `gh run view` precisa de rede para `api.github.com`; não medi.

## Lacunas de teste conhecidas

- `appendUnfixableChecks` (evento na linha do tempo) e o repasse do `checksReport` em `agent-tools` sem teste
  direto.
- Webhook `status` com `listByBoard` em memória testado com repositório fake, não com o Firestore.
