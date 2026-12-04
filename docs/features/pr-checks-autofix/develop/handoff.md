# Handoff: correção automática de CI na PR do card

Implementação do plano `analyze/plan.md`, sem commit (o orquestrador commita). Uma parte do blueprint ficou
de fora por bloqueio de permissão: os arquivos sob `.claude/` (ver "Bloqueios").

## Blueprint → arquivos

**Contrato (`packages/kanban-contract`)**
- `src/boardConfig.ts`: `onChecksFailed` na etapa, `limits.maxCheckFixRunsPerPr` (padrão 2, máximo 5),
  constantes `DEFAULT_CHECK_FIX_RUNS_PER_PR` e `MAX_CHECK_FIX_RUNS_PER_PR`.
- `src/boardConfigDiff.ts`: `onChecksFailed` em `STAGE_FIELDS`. `src/run.ts`: gatilho `pr_checks`.
- `src/pullRequest.ts`: campos `checksAttemptSha`, `checksAttempts`, `checksRunsAt`, `checksEscalatedSha`;
  `failedChecks`, `checksSettled`, `autoChecksDecision`, `personPushPatch`, `MAX_AUTO_CHECK_FIX_RUNS_PER_DAY`.
  A janela de 24 h reaproveita `pruneConflictRuns`.
- `src/agentResults.ts`: `AgentCardView.pullRequest` ganha `headSha` e `failedChecks`.
- Testes: `boardConfig.test.ts`, `boardConfigDiff.test.ts`, `pullRequest.test.ts`.

**SDK**: `src/types/board/card.ts`, `CardPullRequestDTO` omite `checksRunsAt`.

**API (`apps/api`)**
- Novo `(shared)/lib/pull-request/pull-request-checks.ts` (`fixChecksAutomatically`): filtro com os dados
  guardados, leitura fresca de `listCheckSuites`, reivindicação transacional por `updatePullRequest`, disparo
  `pr_checks`, texto na linha do tempo, escalada para `waiting_input`.
- `pull-request-events.ts` (`checksAuto`, `checksLimit`), `pull-request-webhook.ts` (gancho em
  `check_suite_completed` e reset por `personPushPatch` no `synchronize` sem execução ativa),
  `tick-safely.ts` (roda depois do conflito, só se o conflito não disparou), `decide.ts` (`planPrChecksRun`),
  `orchestrator.ts` (não abre PR em `pr_checks`), `agent-card-view.ts`, `card.repository.ts` (patch com
  `state`, campos extraídos para `pullRequestPatchFields`), `card.mapper.ts` (campos novos em
  `toChecksFields`, DTO sem `checksRunsAt`), `github-sample-repositories.ts` (`onChecksFailed` e
  `maxCheckFixRunsPerPr` no exemplo).
- Testes: `pullRequestChecks.test.ts` (novo), `orchestratorDecide.test.ts`, `pullRequestWebhook.test.ts`,
  `tickSafely.test.ts`, `cardMapper.test.ts`, `agentToolsRoutes.test.ts`; `fakeCardRepository.ts` aceita
  `state`; `githubWebhookScript.test.ts` ganhou o mock do módulo novo.

**App**: `cardTurnStatus.ts` (motivo `checks`), `BoardColumnsPreview.tsx` (linha "CI vermelho na PR roda …"),
teste em `cardNextStep.test.tsx`. `BoardReloadResult.tsx` não mudou: ele lê o dicionário pelo nome do campo.

**i18n**: `boards.ts` com `prChecks`, `cardDetail.nextStep.checks` e `reload.fields.onChecksFailed`.
Nenhum `error.code` novo, nenhuma entrada em `apiErrors`.

**Kit e docs**: `kit/.kanban/board.yml` e `.kanban/board.yml` (chaves comentadas), `kit/README.md`,
`docs/board/{CONTRACT,ARCHITECTURE,IMPORT,DECISIONS}.md`.

## Contrato e raio de impacto

- `AgentCardView.pullRequest` mudou de forma (dois campos novos, obrigatórios no tipo). Consumidores: a rota
  `get_card` e o MCP do runner; o teste de `agentToolsRoutes` cobre o novo formato.
- `CardPullRequest` ganhou quatro campos opcionais; documentos antigos leem `null`/`0`/`[]`.
- `CardPullRequestPatch` ganhou `state`. Só `fixChecksAutomatically` e o reset do webhook o usam.
- `RUN_TRIGGERS` ganhou `pr_checks`; o typecheck do app e da API não apontou switch exaustivo quebrado.

## Desvios do plano

- Escalada só grava quando o card está em `idle` (checagem na transação). O plano não pedia isso; evita
  sobrescrever um `failed` ou um `waiting_input` com pergunta pendente.
- `checksAuto` recebe `{ command, attempt, max }` num objeto, porque o Biome recusa função com 5 parâmetros.
  O texto final é o do plano.
- `toChecksFields` e `pullRequestPatchFields` foram extraídos para ficar abaixo do limite de complexidade
  cognitiva do Biome.
- `.kanban/board.yml` deste repositório ganhou `onChecksFailed` só como comentário (D13).

## Bloqueios

A ferramenta de escrita recusou qualquer arquivo sob `.claude/` ("sensitive file"). Ficaram sem fazer:

1. `kit/.claude/commands/fix-checks.md` (o comando `/fix-checks`, texto no §10.5 do plano).
2. `.claude/commands/fix-checks.md` (cópia idêntica).
3. `kit/apply.mjs`: `KIT_COMMANDS` não ganhou `fix-checks.md`, de propósito: apontar para um arquivo que
   ainda não existe quebraria o `apply`.
4. `.claude/settings.json`: allow list de `gh run list`, `gh run view` e `gh pr checks`.
5. `.claude/commands/commands.md`, se listar `/resolve-conflicts`.

Enquanto o item 1 não existe, ligar `onChecksFailed: /fix-checks` num board dispara um comando que o
repositório não tem. O `kit/README.md` já avisa que o `apply.mjs` ainda não leva o comando; ajuste esse
trecho quando o item 3 for feito.

## Decisões em aberto

Nenhuma nova além das 14 do plano, e do bloqueio acima.

## Validação (instrumentos)

- `pnpm --filter @repo/kanban-contract typecheck` e `test`: sem erro; 410 testes passaram.
- `pnpm --filter api typecheck`: sem erro. `pnpm --filter api test`: 134 arquivos, 1775 testes passaram.
- `pnpm --filter app typecheck`: sem erro. `cardNextStep.test.tsx` isolado: 24 passaram. A suíte inteira do
  app (`pnpm --filter app test`): 127 de 128 arquivos passaram; `scheduledTaskSection.test.tsx` falhou uma
  vez na suíte cheia e passou isolado (13 testes), arquivo que o diff não toca. Tratar como instável sob
  carga até o `/test` repetir.
- `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm --filter api test apiErrorCodes`: 2 testes passaram.
- `pnpm check`: sem erro depois dos refactors.

Os testes de comportamento rodam com repositório, GitHub e orquestrador mockados (`pullRequestChecks.test.ts`
prova: uma execução por cabeça, reivindicação concorrente não dispara, sem runner não marca, suíte
`in_progress` não dispara, erro do GitHub devolve `false`, ciclo e conflito ignorados, escalada uma vez só).

## A verificar no `/test`

- Disparo ponta a ponta no emulador: card `qa-pr-checks-failing` em Aguardando PR e uma leitura do board
  criam a execução `pr_checks` e a linha "Checks da PR #n falharam (...)". Não rodei o emulador.
- Segunda leitura depois do fim da execução falsa não dispara de novo (uma vez por SHA). Não medido fora do
  teste com mocks.
- Transação real do `updatePullRequest` com dois chamadores simultâneos (webhook e leitura): só o fake em
  memória foi exercitado.
- Texto "Sua vez" do motivo `checks` com um card gravado no Firestore do emulador com `waiting_input` e
  `checksEscalatedSha` igual à cabeça; light, dark e 375 px. Só o texto foi conferido por teste de unidade.
- Linha "CI vermelho na PR roda /fix-checks" na prévia das colunas da Configuração, com o campo no YAML.
- Rótulo "CI vermelho da PR" no resultado do recarregamento depois de mudar `onChecksFailed`.
- PR real com lint quebrado recebendo o commit do agente (precisa de GitHub real e do comando `/fix-checks`).

## Lacunas de teste conhecidas

- `BoardColumnsPreview` e `BoardReloadResult` sem teste novo (só o typecheck cobre a chave nova).
- Sem teste de emulador para o `Timestamp[]` de `checksRunsAt`; segue o caminho de `conflictRunsAt`.
