# Handoff do develop: auditoria do backlog

Implementado o plano inteiro do `analyze/plan.md`, nada commitado. Branch `feat/backlog-sync-audit`.

## Blueprint → arquivos

**Contrato (`packages/kanban-contract`)**
- `src/backlogAudit.ts` (novo): `BACKLOG_AUDIT_STATUSES`, `isBacklogAuditLive`, `backlogSuspects`,
  `backlogAuditBranch`, `backlogAuditCommandPath`, `hasBacklogAuditSection`, `BACKLOG_AUDIT_MARKER` e os dois
  tetos (50 suspeitas, 10 cards por suspeita). Exportado em `src/index.ts`.
- `src/run.ts`: `RUN_KINDS` com `audit`, `RUN_TRIGGERS` com `backlog_audit`. Comentários de `runner.ts` e
  `agentContract.ts` citam a auditoria.
- Teste: `__tests__/backlogAudit.test.ts`.

**SDK (`packages/sdk`)**
- `src/types/board/backlogAudit.ts` (novo, reexportado), `BoardBacklogSyncDTO.suspects/suspectTotal` em
  `types/board/card.ts`, action `actions/boardBacklogAudit/action.ts` (`findLatest`, `create`) registrada no
  `Client` como `boardBacklogAudit`.

**API (`apps/api`)**
- Sync: `app/(routes)/boards/[id]/cards/sync/route.ts` calcula as suspeitas com o que já leu e grava em
  `backlogSync`; `(shared)/mappers/board.mapper.ts` lê `suspects`/`suspectTotal` (ausente vira `[]` e `0`).
- Coleção `backlogAudit`: `(shared)/mappers/backlog-audit.mapper.ts`,
  `(shared)/repositories/backlog-audit.repository.ts`.
- Run: `auditId` em `run.mapper.ts` e `decide.ts`; `enqueueBacklogAudit`, `finishBacklogAudit` e a marcação
  `running` no `promote` em `run.repository.ts`. O ramo de `promote` virou o helper `cardlessParentRef`
  (descoberta e auditoria), porque o `if` duplicado estourava a complexidade do Biome.
- Rota: `app/(routes)/boards/[id]/backlog-audit/route.ts` (`GET` com `view`, `POST` com `trigger`).
  Helpers em `(shared)/lib/backlog-audit/` (`backlog-audit-start.ts`, `backlog-audit-kit.ts`,
  `backlog-audit-pull-request.ts`) e `(shared)/lib/orchestrator/executor-refusal.ts`, usado também pela rota
  de descoberta.
- Conclusão: `completeBacklogAuditRun` e o ramo `audit` de `endRun` em `orchestrator.ts`; `collectFakeAudits`
  para o executor falso (`FAKE_AUDIT_REPORT` em `fake-discovery.ts`); `executor.ts` só anota no card quando a
  run é de card.
- Agente: `AuditAgentContext`, `loadAuditContext` e `audit-tools.ts` (só `complete_stage`).
- `runner-job.ts`: `cardId` = auditoria, `slug` vazio. `pull-request-open.ts` exporta `openOrAdopt`,
  `fitPullRequestBody` e `boardUrlOf` (extraídos do corpo da PR de card, sem mudar o comportamento).
- Repositório de amostra do emulador ganha `.claude/commands/spec.md` com o marcador.

**Runner (`apps/runner`)**: `job.ts` (kind `audit`, slug vazio fora de card), `session.ts` (prompt
`--sync`, allow list com `git add/mv/commit`, push só da branch, sem web, sem upload e sem `gh`),
`protected-branch-hook.ts`, `report.ts` e `run-job.ts` (rótulo "auditoria").

**App (`apps/app`)**: `queryKeys.boards.backlogAudit`; hooks `useFindBoardBacklogAudit` e
`useBoardBacklogAuditCrud`; componentes `BacklogAuditNotice`, `BacklogAuditConfirmDialog`,
`BacklogAuditReportDialog`, `backlogAuditRefetch.ts`, `backlogAuditStatusText.ts`; `BoardClient.tsx` renderiza
o aviso para quem tem `prioritize`; `useBoardCardCrud.tsx` usa `syncSummaryWithSuspects` e invalida a
auditoria depois do sync.

**i18n**: bloco `board.backlogAudit` e `board.syncSummaryWithSuspects` em `boards.ts`; três entradas em
`apiErrors`.

**Kit e `.claude`**: subseção "Auditoria do backlog" (aberta por `<!-- board-mode:backlog-audit -->`) em
`.claude/commands/spec.md` e `kit/commands/spec.md`; exceção no §1 de `.claude/rules/board-mode.md` e
`kit/.claude/rules/board-mode.md`; passo 0 de idempotência em `spec-audit/SKILL.md`; seção nova no
`kit/README.md`. Documentação: `docs/board/ARCHITECTURE.md` e `docs/board/CONTRACT.md`.

## Contrato e raio de impacto

- `BoardBacklogSyncDTO` ganhou `suspects` e `suspectTotal` (obrigatórios no tipo). Quem monta o DTO à mão
  (fixtures de teste) passa por `as never` hoje; nada quebrou no typecheck.
- `RunRecord`/`NewRun` ganharam `auditId`. Os fixtures de teste da API receberam `auditId: null`.
- `RUN_KINDS` aceita `audit`: o runner relata `kinds` com o tipo novo; runner antigo não pega a run.

## Códigos de erro novos

`BACKLOG_AUDIT_ALREADY_ACTIVE` (409), `BACKLOG_AUDIT_KIT_OUTDATED` (422) e `BACKLOG_AUDIT_NOT_FOUND` (404),
todos em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts`).

## Desvios do plano

- A confirmação usa `Dialog`, não `AlertDialog`: é o padrão dos outros diálogos de confirmação do app
  (`StopRunDialog`).
- O motivo do botão desabilitado aparece como texto ao lado do botão, com o link, e não num `Tooltip`: o
  texto precisa estar visível e legível por leitor de tela.
- `completeBacklogAuditRun` usa `run.branch` (gravada igual à da auditoria na criação) em vez de reler a
  auditoria. Evita um repositório a mais no orquestrador, cujos testes mockam módulos um a um.
- A chave `board.backlogAudit.blocks` virou só "bloqueia", e os cards vêm em seguida como links; o template
  `bloqueia {cards}` do plano não deixaria o card ser um link.
- O aviso só liga a consulta `GET` da auditoria para quem tem `prioritize` e sempre, mesmo sem suspeitas,
  para saber se há auditoria ativa.
- Os testes de orquestrador e de agente que mockam módulo a módulo ganharam um `vi.mock` do
  `backlog-audit-pull-request` e do `backlog-audit.repository`, porque o orquestrador e o guard passaram a
  importá-los.

## Decisões em aberto e pendências

- A lista de runners em andamento (`RunnerList.tsx`, `RunnersStatus.tsx`) só conhece `card` e `discovery`.
  Uma auditoria rodando aparece ali com slug vazio e link para um card inexistente. Não tratei: a spec e o
  plano não pedem, e exige copy nova. Vale um card pequeno.
- O aviso não tem botão para abrir a PR de novo quando a abertura falha (decisão D13 do plano).
- Sem execução real do `claude -p` seguindo a seção nova do `/spec` e sem PR real no GitHub.

## Validação

Todos os comandos rodados na raiz do worktree, com a saída lida:

- `pnpm turbo run typecheck test`: 26 de 26 tarefas passaram.
- `pnpm check`: sem diagnósticos (depois de `pnpm fix`).
- `pnpm --filter api test apiErrorCodes`: 2 testes passam, inclusive o que exige copy para todo `error.code`.
- `pnpm --filter <ws> typecheck` em app, api, runner, `@repo/sdk`, `@repo/kanban-contract` e
  `@repo/internationalization`: sem erro.
- Não rodei `pnpm test:emulator` nem subi o app. Nenhum smoke local.

Testes novos: contrato (`backlogAudit`), API (`backlogAuditMapper`, `backlogAuditRoute`,
`backlogAuditRun`, `backlogAuditPullRequest`, `auditTools`, `runRepositoryBacklogAudit`, casos novos em
`boardMapper`, `boardCardsRoutes`, `runnerJob`), runner (`session`, `protectedBranchHook`, `api`), app
(`backlogAuditNotice`, `useBoardBacklogAuditCrud`, `backlogAuditRefetch`).

## A verificar no `/test`

Nada abaixo foi medido; o instrumento é o que o `/test` usa.

1. Aviso com suspeita no emulador: importar a amostra, levar `slack-alerts` a Concluído com a PR mergeada,
   sincronizar e conferir o toast com a contagem e a lista com `cycle-alerts` como card bloqueado, com link.
   Instrumento: `agent-browser` em light, dark e 390 px. O `boardCardsRoutes.test.ts` só cobre a gravação das
   suspeitas, não a tela real.
2. Auditoria ponta a ponta com o executor falso: clicar, confirmar, ver "na fila", "rodando" e "PR #n aberta".
   Instrumento: `agent-browser`. O `collectFakeAudits` não tem teste próprio; o tick do executor falso só foi
   exercitado nos testes de descoberta.
3. 409 no duplo clique: `curl` com a sessão no `POST /boards/<id>/backlog-audit` com a PR ainda aberta.
4. Kit antigo: tirar o marcador do `.claude/commands/spec.md` da amostra e disparar; esperar toast com
   `BACKLOG_AUDIT_KIT_OUTDATED`.
5. Papel: `qa-reader` não vê o aviso e o `POST` direto responde 403 (o teste da rota prova o 403 com guard
   simulado; o guard real não foi exercido).
6. Foco visível nos links e botões do aviso, quebra dos slugs longos e ausência de rolagem horizontal em 390 px.
7. Runner real: criar o worktree na branch `specs/backlog-audit-...` a partir da base e o push inicial criar a
   branch no remoto. Só li `worktreePlan`; não rodei.
8. Sessão real do `claude -p` seguindo a seção nova do `/spec`, abrindo PR real e o sumiço do aviso depois do
   merge e de um novo sync (🔒 infra externa).

## Lacunas de teste conhecidas

- `collectFakeAudits` e o ramo `audit` do tick (sem teste dedicado).
- `useFindBoardBacklogAudit` (só o intervalo de refetch tem teste).
- Toast `syncSummaryWithSuspects` no `useBoardCardCrud`.
- `executorRefusalResponse` só é exercida indiretamente pelas rotas.
