# Revisão: auditoria do backlog

Escopo: `git diff origin/main...HEAD` na branch `feat/backlog-sync-audit` (94 arquivos), mais o
`develop/handoff.md`. Revisão por leitura e gates estáticos; o produto não foi executado.

## Branch

- `feat/backlog-sync-audit`, reutilizada. No modo board quem nomeia a branch é o board, e a revisão não
  renomeia nem cria outra. Base `origin/main`, já mergeada sem conflito.
- Regex do repositório: `branch OK: feat/backlog-sync-audit` (forma sem `project`, aceita para mudança que
  atravessa vários apps).

## Revisão: backlog-sync-audit

### 🔴 Bloqueante

Nenhum. Nada exige reimplementar.

### 🟡 Atenção

- `apps/app/.../boards/(components)/BacklogAuditNotice.tsx:248`: o botão "Auditar backlog" só habilitava
  com `board.executor === "local"`. Com o executor falso do emulador (`"fake"`) o botão ficava desabilitado
  com "Nenhum runner seu está online", embora a API aceite e rode a auditoria falsa (`collectFakeAudits`). O
  plano pedia desabilitar só para `null` ou `cloud`, como a `NewDiscoveryForm` faz. Sem a correção, o roteiro
  2 do `/test` (auditoria ponta a ponta com executor falso) não passava do clique. **Corrigido.**
- `apps/app/shared/components/runners/RunnersStatus.tsx:62` e
  `apps/app/.../boards/(components)/RunnerList.tsx:54`: as duas listas de runners só conheciam `card` e
  `discovery`. Uma auditoria rodando aparecia como "Rodando  · spec", com link para `/boards/<id>/cards/`
  (slug vazio, rota inexistente). O handoff deixou isso como pendência, mas é defeito que o novo tipo de run
  introduziu. **Corrigido**: rótulo próprio e link para o quadro, onde fica o aviso da auditoria.
- `apps/runner/src/session.ts:72-74`: a allow list do runner restringe o push à branch da auditoria, mas só
  no modo padrão (`acceptEdits`). No modo `skip`, ou se a allow list do próprio repositório tiver
  `Bash(git push:*)`, a sessão consegue dar push em qualquer branch que não seja protegida; o hook
  (`protected-branch-hook.ts`) só barra as protegidas. É o mesmo nível de proteção das runs de card, então
  não bloqueia, mas a spec pede "restringir o push à branch da auditoria". Fica em Decisões em aberto.

### 🟢 Sugestão / nit

- `packages/internationalization/.../boards.ts` (`syncSummaryWithSuspects`): com uma suspeita o toast dizia
  "1 parecem entregues e não foram arquivadas". **Corrigido** com a chave `syncSummaryWithOneSuspect`, e o
  plural passou a dizer "specs".
- `kit/commands/spec.md:46`: a seção da auditoria manda seguir a `spec-audit` do §1 ao §8, mas o kit não
  distribui essa skill. Num repositório importado sem ela, o agente improvisa a auditoria. O `kit/commands/test.md`
  já condiciona ("se o repositório tiver a skill"). Registrado, sem correção: mexe no texto do kit.
- `BacklogAuditNotice.tsx:210`: o aviso usa `Alert`, que tem `role="alert"`; cada troca de status
  (fila, rodando, PR aberta) é anunciada de forma assertiva. Segue o padrão do `BoardSyncSkipped`, por isso
  ficou como está.
- `apps/app/shared/lib/runnerAvailability.ts:37`: "desatualizado" só olha `discovery`. Um runner que já
  pega descobertas e ainda não pega auditoria aparece como atualizado, e a auditoria termina em
  `runner_outdated`. O aviso mostra o motivo depois da falha.
- `pumpBoard` (`orchestrator.ts:613`) não promove nada com o quadro pausado; o `POST` aceita a auditoria
  mesmo assim e ela segura a trava até a retomada. Comportamento igual ao da descoberta.

### ✅ OK

- Contrato: `RUN_KINDS` com `audit` e `RUN_TRIGGERS` com `backlog_audit`. Todo `run.kind` da API foi
  conferido (`agent-guard`, `agent-tools`, `runner-job`, `executor-choice`, `runner.repository.cardOfRun`,
  `dispatch-pause`, `tick`, `executor.note`, rota de artefatos): o que é de card filtra `kind === "card"`. O
  runner antigo não declara `audit` e a run termina como `runner_outdated` (`executorsForRuns`).
- `BoardBacklogSyncDTO.suspects/suspectTotal`: o mapper devolve `[]` e `0` para sync antigo; consumidores
  são só `useBoardCardCrud` e `BacklogAuditNotice`.
- SDK: `BoardBacklogAuditActions` segue o padrão (`request<Response<T>>`, erro cru, registrada no `Client`).
- API: guards `view` no `GET`, `trigger` no `POST` e `prioritize` no sync, iguais ao plano (D5). Erros em
  `{ error: { code } }` com os três códigos novos em `apiErrors`. Repositório estende `BaseRepository` com o
  mapper no `super`; `Timestamp` normalizado no mapper.
- Trava de uma por board: leitura da consulta e escrita da auditoria e da run na mesma transação
  (`run.repository.ts`, `enqueueBacklogAudit`). `finishBacklogAudit` ignora run que já não está ativa.
- Token do agente: `loadAuditContext` exige auditoria do mesmo board; `callAuditTool` só aceita
  `complete_stage` com `cardId` igual ao `auditId` da run e a etapa da run. `post_update`, `ask`,
  `attach_artifact` e o upload de print são recusados. O hook só avisa o card em run de card.
- Runner: auditoria sem `WebSearch`/`WebFetch`, sem `gh`, sem `agent-board-upload`; worktree na branch da
  auditoria (não destacado); `isSafeJob` exige slug vazio fora de card; o nome
  `specs/backlog-audit-AAAA-MM-DD-xxxxxxxx` passa no `BRANCH` do runner.
- Firestore: a coleção `backlogAudit` cai no `allow read, write: if false` das regras; consulta só por
  igualdade em `boardId`, sem índice composto.
- Corpo da PR: o relatório do agente vai como dado, cortado em 60 mil caracteres por `fitPullRequestBody`.
- UI: nenhuma string solta; links e botões com `focus-visible`; slugs com `break-all`; link externo da PR com
  `rel="noreferrer"`. Sem animação nova (só o `Dialog` do design system), então `review-animations` não se
  aplica.
- Comentários: nenhum cita artefato do fluxo.
- Corte de MVP da spec atendido. Uma divergência registrada: a spec diz "com suspeitas (ou a pedido)", e o
  disparo só existe no aviso de suspeitas. É a resposta dada no board em 2026-12-07 (`STATE.md`, Notas).

### 👁 Verificar no `/test`

1. Aviso com suspeita. Repro: importar a amostra no emulador, levar `slack-alerts` a Concluído com a PR
   mergeada, sincronizar; esperar o toast com a contagem (singular com uma suspeita) e `cycle-alerts` listado
   como card bloqueado, com link. Light, dark e 390 px. Conferir se o título do `Alert` (`line-clamp-1`)
   corta a frase em 390 px.
2. Auditoria ponta a ponta com executor falso. Repro: clicar em "Auditar backlog" (agora habilitado com
   `fake`), confirmar, ver "na fila", "rodando" e, depois do atraso do executor falso, "PR #n aberta" com o
   link e "Ver relatório". O `collectFakeAudits` não tem teste próprio.
3. Lista de runners durante a auditoria. Repro: com a auditoria rodando num runner, abrir o popover de
   runners e a aba de runners em credenciais; esperar "Rodando a auditoria do backlog" e "Ocupado com a
   auditoria do backlog", com link para o quadro.
4. 409 no duplo disparo. Repro: `POST /boards/<id>/backlog-audit` com a sessão enquanto a PR está aberta;
   esperar `BACKLOG_AUDIT_ALREADY_ACTIVE`.
5. Kit antigo. Repro: tirar o marcador do `.claude/commands/spec.md` da amostra e disparar; esperar
   `BACKLOG_AUDIT_KIT_OUTDATED` no toast.
6. Papel. Repro: `qa-reader` não vê o aviso, e o `POST` direto responde 403 com o guard real (o teste da rota
   simula o guard).
7. Merge libera a trava. Repro: mergear a PR falsa e recarregar o quadro; o `GET` relê a PR no máximo uma vez
   por minuto e o status vira "mergeada". Novo disparo deve ser aceito.
8. Runner real (🔒 infra externa): worktree criado em `specs/backlog-audit-...` a partir da base, push inicial
   criando a branch no remoto, sessão do `claude -p` seguindo a seção nova do `/spec`, PR real e sumiço do
   aviso depois do merge e de um novo sync.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/app/.../boards/(components)/BacklogAuditNotice.tsx` | `hasRunner` passa a ser `executor !== null && executor !== "cloud"`; o executor falso habilita o botão. |
| `apps/app/shared/components/runners/RunnersStatus.tsx` | `RunLink` resolve caminho e rótulo por `run.kind`; auditoria leva ao quadro com `runningAudit`. |
| `apps/app/.../boards/(components)/RunnerList.tsx` | `runLine` devolve `busyAudit` para run de auditoria. |
| `apps/app/.../boards/(hooks)/useBoardCardCrud.tsx` | Toast do sync usa `syncSummaryWithOneSuspect` quando há uma suspeita. |
| `packages/internationalization/.../pages/common/boards.ts` | Chaves `busyAudit` e `syncSummaryWithOneSuspect`; `syncSummaryWithSuspects` diz "{suspects} specs". |
| `packages/internationalization/.../shared/runners.ts` | Chave `runningAudit`. |

## Raio de impacto

- `@repo/kanban-contract`: `RUN_KINDS` e `RUN_TRIGGERS` ganham valores; quem faz `switch` exaustivo em
  `RunKind` sem `default` quebraria no typecheck, e os seis workspaces passam. O runner mantém a cópia
  `RUN_KINDS` em `apps/runner/src/job.ts`, atualizada.
- `@repo/sdk`: `BoardBacklogSyncDTO` com dois campos obrigatórios; fixtures montadas à mão usam `as never`.
  Tipo novo `BacklogAuditDTO` e action `boardBacklogAudit`, consumidos só pelo app.
- `RunnerCurrentRunDTO.kind` agora pode ser `audit`: as duas listas de runners do app foram ajustadas aqui.
- `pull-request-open.ts`: `openOrAdopt`, `fitPullRequestBody` e `boardUrlOf` exportados; o corpo da PR de
  card continua igual (mesma URL do card, mesmo corte).

## Lacunas de teste

Do handoff:

- `collectFakeAudits` e o ramo `audit` do tick: continua aberta.
- `useFindBoardBacklogAudit` (só o intervalo de refetch tem teste): continua aberta.
- Toast `syncSummaryWithSuspects` no `useBoardCardCrud`: continua aberta, agora com o caso singular.
- `executorRefusalResponse` só exercida pelas rotas: continua aberta, baixo risco.

Novas:

- `BacklogAuditNotice` com `executor: "fake"` habilitando o botão (o teste atual só cobre `null` e `cloud`).
- `RunnersStatus` e `RunnerList` com run de `kind: "audit"`.

## Decisões em aberto

1. Push restrito à branch da auditoria fora do modo `acceptEdits`. Recomendação: aceitar a paridade com as
   runs de card agora e abrir um card para o hook recusar, numa run de auditoria, push para branch diferente
   da `cardBranch`.
2. Seção da auditoria no kit pressupõe a skill `spec-audit`. Recomendação: condicionar o texto como no
   `kit/commands/test.md` ou distribuir a skill no kit; card próprio, ligado à `kit-updates`.

Decisões tomadas na revisão sem perguntar: habilitar a auditoria com o executor falso (está no plano) e dar
rótulo próprio à auditoria nas listas de runners, com cópia no molde da descoberta.

## Gates

- `pnpm turbo run typecheck` em `api`, `app`, `runner`, `@repo/kanban-contract`, `@repo/sdk` e
  `@repo/internationalization`: 6 de 6 tarefas passaram (4 do cache, `app` e `internationalization`
  executados depois das correções).
- `pnpm check`: 1389 arquivos, sem diagnóstico.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passaram.
- Suíte de testes não rodada (é do `/test`). O handoff mediu `pnpm turbo run typecheck test` com 26 de 26.

## Plano de commits

1. `fix(app): label backlog audit runs and enable audit with the fake executor`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BacklogAuditNotice.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud.tsx`
   - `apps/app/shared/components/runners/RunnersStatus.tsx`
2. `fix(internationalization): add audit runner labels and singular sync summary`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
   - `packages/internationalization/translations/apps/app/shared/runners.ts`
3. `docs(features): backlog-sync-audit review`
   - `docs/features/backlog-sync-audit/review/review.md`
   - `docs/features/backlog-sync-audit/STATE.md`

O commit 1 só compila junto com o 2 (as chaves novas). No modo board os dois sobem no mesmo push.

## Commits realizados

- `acbdca21` fix(app): label backlog audit runs and enable audit with the fake executor
- `d7f1a665` fix(internationalization): add audit runner labels and singular sync summary
- `docs(features): backlog-sync-audit review`, com este arquivo e o `STATE.md`

Disparo pelo board: os três commits foram enviados para `origin/feat/backlog-sync-audit` no fim da etapa.
