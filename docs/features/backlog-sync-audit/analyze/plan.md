# Plano: sincronizar o backlog com auditoria das specs entregues

- **Spec:** [`specs/features/backlog-sync-audit.md`](../../../../specs/features/backlog-sync-audit.md), aprovada no board em 2026-12-05.
- **Branch:** `feat/backlog-sync-audit` (criada pelo board a partir de `main` @ `9a56f3a3`).
- **Data da análise:** 2026-12-07.
- **Áreas:** `packages/kanban-contract` → `packages/sdk` → `apps/api` → `apps/runner` → `apps/app` →
  `packages/internationalization` → `kit` e `.claude/` (comando `/spec`, regra do modo board, skill `spec-audit`) → `docs/board`.

O blueprint assume as recomendações da spec e as decisões técnicas listadas no fim. Se a pessoa aceitar as
três perguntas de produto como recomendado, o plano está pronto para o `/develop` sem retrabalho.

---

## Resumo

A sincronização do backlog passa a calcular, sem custo de execução, as **specs suspeitas**: spec listada no
índice com status diferente do `doneStatus` cujo card está em Concluído com a PR mergeada. O resultado fica
gravado no `backlogSync` do board, junto com os cards que cada suspeita bloqueia, e aparece num aviso no
quadro. Do aviso, quem pode disparar etapas pede uma **auditoria do backlog**: uma execução sem card (tipo de
run novo, `audit`) que o runner local roda numa branch própria, criada a partir da base, com o comando
`/spec --sync --board <auditId>`. A sessão segue a `spec-audit`, faz commit e push só naquela branch e fecha
com `complete_stage`. A API então abre a PR (ou adota a que já existe), guarda o relatório e o link, e mantém
a trava de uma auditoria por board até a PR ser mergeada ou fechada. Um repositório cujo `/spec` não tem a
seção nova é recusado com `BACKLOG_AUDIT_KIT_OUTDATED` antes de enfileirar.

A auditoria ganha coleção própria, `backlogAudit`, em vez de reaproveitar `discovery`: as duas só têm em comum
o fato de serem execuções sem card, e a descoberta carrega fontes, foco, quantidade e propostas que a
auditoria não usa.

---

# Etapa 1: análise

## 1. Contexto

### 1.1 Problema e objetivo

O board resolve `depends_on` pelo status da spec na base (`backlogBlockers`,
`packages/kanban-contract/src/backlogApproval.ts:29`). Uma spec entregue e mergeada sem fechamento continua
`in-progress` e prende quem depende dela em "Não prontas" até alguém rodar `/spec --sync` num terminal. O
fechamento no `/test` do modo board já existe (commit `f5a27d1c`, agora em `main`: `.claude/commands/test.md`,
`kit/commands/test.md`, `.claude/rules/board-mode.md` §3). Sobram três caminhos de escape: card mergeado fora
do board, repositório com kit anterior a essa correção e entregas antigas.

Objetivo: o board aponta a spec presa e, num clique, devolve uma PR que arquiva o que foi entregue.

### 1.2 Corte de MVP como fatias verticais

A spec já define o corte. Ele vira quatro fatias, implementadas e commitadas nesta ordem, todas nesta branch:

| # | Fatia | Valor observável sozinha |
|---|-------|--------------------------|
| 1 | **Detecção no sync.** Regra no contrato, cálculo na rota de sync, gravação em `backlogSync.suspects`, aviso no quadro com a lista e os cards bloqueados, contagem no toast do sync. | Sim: o problema fica visível sem gastar token. |
| 2 | **Comando sabe auditar.** Seção nova no `/spec` (aqui e no kit), exceção na regra do modo board, idempotência do arquivamento na `spec-audit`. | Pré-requisito da fatia 3; só documentação. |
| 3 | **Auditoria ponta a ponta.** Tipo de run `audit`, coleção `backlogAudit`, `POST`/`GET` da auditoria com trava e checagem do kit, runner com branch própria e push restrito, `complete_stage` que abre a PR, atualização preguiçosa do estado da PR, executor falso no emulador. | Sim: a PR chega. |
| 4 | **Estado da auditoria no aviso.** Botão "Auditar backlog" com confirmação, estados (na fila, rodando, PR aberta, falhou, nada a arquivar), link da PR e relatório. | Fecha o fluxo na tela. |

### 1.3 Fora de escopo (da spec, mantido)

- Auditoria na nuvem. Ver 1.5: hoje a descoberta também não vai para a nuvem, e a auditoria segue o mesmo caminho.
- Merge automático da PR da auditoria (regra de `docs/board/DECISIONS.md:139`).
- Sincronizar os cards de novo quando a PR da auditoria for mergeada. O aviso passa a dizer "PR mergeada,
  sincronize o backlog", o que cobre o fecho manual.
- Liberar a dependência pelo estado do card. Continua como pergunta (P3).
- Atualizar o kit dos repositórios já importados (`kit-updates`). Aqui o board só **recusa** com motivo.
- Auditoria agendada (`cycle-schedule`).

Também fica de fora, por decisão deste plano: notificação push de auditoria concluída, entrada da auditoria
na busca do board e na linha de atividade, botão "abrir PR de novo" quando a abertura falha, e reação ao
webhook de PR (o estado da PR é lido sob demanda; ver 4.6).

### 1.4 Apps impactados e papéis

| Onde | O quê |
|------|-------|
| `packages/kanban-contract` | `RUN_KINDS` ganha `audit`, `RUN_TRIGGERS` ganha `backlog_audit`, módulo `backlogAudit.ts` (status, regra de suspeita, nome da branch, marcador do comando) |
| `packages/sdk` | `BacklogAuditDTO`, `BacklogSuspectDTO`, `BoardBacklogSyncDTO.suspects/suspectTotal`, action `boardBacklogAudit` |
| `apps/api` | sync calcula suspeitas; rota `boards/[id]/backlog-audit` (`GET`, `POST`); coleção `backlogAudit`; `run.auditId`; conclusão da run com PR; contexto de agente `audit` |
| `apps/runner` | job `audit`: worktree em branch própria, prompt `--sync`, ferramentas de commit e push só da branch, sem web |
| `apps/app` | aviso de suspeitas, ação "Auditar backlog", estado da auditoria, relatório |
| `packages/internationalization` | bloco `board.backlogAudit`, `syncSummaryWithSuspects`, três `apiErrors` |
| `kit` e `.claude` | seção de auditoria no `/spec`, exceção no §1 da regra do modo board, idempotência na `spec-audit` |

Papéis (`packages/kanban-contract/src/roles.ts:47` e `:57`): `prioritize` e `trigger` exigem os dois
`operator` ou acima. O aviso de suspeitas aparece para quem tem `prioritize` (quem vê o botão de sync); o
disparo exige `trigger`, como a descoberta (`apps/api/app/(routes)/boards/[id]/discoveries/route.ts:25`). Hoje
as duas capacidades caem no mesmo conjunto de pessoas; separar no código mantém a regra certa se um dia
divergirem.

Dependências externas: GitHub App (já tem `Contents` e `Pull requests` com escrita, segundo a spec), runner
local da pessoa (o push sai com a credencial git dela, como nas etapas de card), Claude Code no runner.
Nenhuma variável de ambiente nova.

### 1.5 Como o executor é escolhido hoje (depois do merge da PR #55)

A PR #55 (`9a56f3a3`) só trouxe documentação: a spec desta feature, o fechamento da spec no `/test` e o
arquivamento da `runner-parallel-slots`. A `stage-executor-choice` continua `proposed`
(`specs/features/stage-executor-choice.md:4`) e não há código dela. O código atual decide assim:

- A rota da descoberta chama `chooseExecutorFor(ctx.profile.id, now, ctx.board.config.specAuthoring)` sem o
  quarto argumento `scope` (`discoveries/route.ts:44`). Sem `scope`, `hasCloudTask` é `false`
  (`apps/api/(shared)/lib/orchestrator/executor-choice.ts:51`), então só sai `local` (runner online) ou `fake`
  (emulador). `stage_not_served` vira `RUN_NO_CREDENTIAL_FOR_STAGE` 409; sem executor, `RUN_EXECUTOR_UNAVAILABLE` 503.
- Na promoção da fila, `executorsForRuns` só considera a nuvem para `run.kind === "card"`
  (`executor-choice.ts:113` e `:135`) e só conta como capaz o runner que relatou o tipo da run
  (`runner.kinds.includes(run.kind)`, `:131`). Runner online mas antigo encerra a run como `runner_outdated`.

A auditoria usa exatamente a mesma chamada e o mesmo caminho de promoção. Com isso ela nunca vai para a
nuvem, e um runner anterior a esta feature (que relata só `card` e `discovery`, `apps/runner/src/job.ts:11`)
não pega a run e ela termina como `runner_outdated`. Quando a `stage-executor-choice` entrar, a auditoria
entra junto na escolha, como a descoberta.

### 1.6 Fontes e conferência das linhas citadas na spec

| Citação da spec | Estado atual |
|-----------------|--------------|
| `cards/sync/route.ts:15`, `:20`, `:34`, `:36` | Confere. |
| `card-sync.ts:122` (`readBacklog`) | Confere. |
| `backlogApproval.ts:29` (`backlogBlockers`) | Confere. |
| `pull-request-closure.ts:13` | Confere. |
| `discovery-start.ts:20` e o comentário em `:15` | Confere (comentário em `:15` a `:19`). |
| `apps/runner/src/session.ts:53` | Mudou: `boardModeTools` está em `:56`; a descoberta recebe só `mcp__kanban` (e web) em `:59` a `:63`; `GIT_WRITE_TOOLS` negado em `deniedTools`, `:99` a `:110`. |
| `pull-request-open.ts:97` (`openOrAdopt`) | Confere. |
| `orchestrator.ts:298` (abertura na entrada da etapa de PR) | Mudou: `openPullRequestOnEntry` em `:329`, chamando `ensurePullRequest` em `:346`. |
| `docs/board/ARCHITECTURE.md:128` | Mudou: a linha da coleção `discovery` está em `:129`. |
| `spec-audit/SKILL.md:14` | Confere. |
| `.claude/commands/spec.md:16` | Confere. |
| `useBoardCardCrud.tsx:86` | Confere (`syncMutation` em `:85`). |
| `boards.ts:191` | Confere (`sync` em `:191`, `syncSummary` em `:193`). |
| `kit/apply.mjs:53` (`insertSection`) | Mudou: `insertSection` em `:56`; o retorno `null` quando o marcador existe em `:57` a `:59`. |
| "ainda não commitados" (fechamento no `/test`) | Commitado em `f5a27d1c`, já em `main`. |

Nenhuma referência externa precisou ser lida além das que a spec traz (GitHub REST e Renovate, já resumidas lá).

---

## 2. Dados (Firestore)

### 2.1 Coleção nova `backlogAudit`

Recurso **de um board**: toda leitura filtra por `boardId` depois do guard de papel. Id automático. Escrita
só pela API (as `firestore.rules` negam tudo ao cliente, `firestore.rules:32`; nada muda).

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| `boardId` | string | | não | escopo |
| `status` | `queued \| running \| pr_open \| finished \| failed` | `queued` | não | ciclo de vida; `queued`, `running` e `pr_open` contam como ativas na trava |
| `endReason` | `RunEndReason` | `null` | sim | motivo do fim da run, como na descoberta |
| `branch` | string | | não | branch da auditoria, gravada na criação (`specs/backlog-audit-<AAAA-MM-DD>-<8 do id>`) |
| `runId` | string | | não | a run que executa |
| `activeRunId` | string | `runId` | sim | `null` depois que a run fecha |
| `requestedBy` | `RunPerson` | | não | quem disparou (credencial usada) |
| `summary` | string (até `MAX_MARKDOWN`, 20 000) | `null` | sim | relatório inteiro do `complete_stage` |
| `pullRequest` | `{ number, url, state: "open" \| "merged" \| "closed", openedByBoard }` | `null` | sim | PR aberta ou adotada |
| `pullRequestError` | string (`error.code`) | `null` | sim | falha ao abrir a PR |
| `pullRequestCheckedAt` | Timestamp | `null` | sim | limita a releitura do estado da PR a uma por minuto |
| `startedAt`, `finishedAt` | Timestamp | `null` | sim | |
| `createdAt`, `updatedAt`, `deletedAt` | Timestamp | | `deletedAt` sim | padrão do `BaseRepository` |

Nomes considerados para a coleção: `backlogAudit` (escolhido, singular como `discovery`) e `specAudit`
(descartado: a coisa auditada é o backlog do board, e "spec audit" já é o nome da skill no repositório alvo).

### 2.2 Campo novo em `run`

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `auditId` | string | `null` | igual a `discoveryId`: a run de `kind: "audit"` tem `cardId` e `slug` vazios e aponta para a auditoria |

`kind` ganha o valor `audit`; `trigger` ganha `backlog_audit`. Documento antigo sem `auditId` lê `null` no
mapper (`textOrNull`, como `discoveryId` em `apps/api/(shared)/mappers/run.mapper.ts:177`).

### 2.3 Campo novo em `board.backlogSync`

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `suspects` | `BacklogSuspect[]` (até 50) | `[]` | a lista do aviso; persistida para o aviso sobreviver ao recarregar a página, como `skipped` |
| `suspectTotal` | number | `0` | total antes do corte de 50 |

`toBacklogSync` (`apps/api/(shared)/mappers/board.mapper.ts:144`) lê `[]` e `0` quando o board foi
sincronizado antes desta feature.

### 2.4 Consultas e limites

- `backlogAudit` por `boardId` (igualdade, sem índice composto), ordenado em memória pelo mais novo. Um board
  guarda poucas auditorias, como as descobertas (`discovery.repository.ts:71`).
- A trava lê a mesma consulta **dentro da transação** de criação, como `enqueueDiscovery`
  (`apps/api/(shared)/repositories/run.repository.ts:385`).
- O cálculo de suspeitas usa só o que o sync já lê (`read.specs` e a lista de cards depois do `applySync`).
  Nenhuma leitura nova de GitHub nem de Firestore no sync.

### 2.5 Dados existentes

Nada para migrar. Runs antigas leem `auditId: null`; boards antigos leem `suspects: []`. Não há backfill: o
próximo sync preenche as suspeitas.

---

## 3. Contrato `@repo/sdk` e `@repo/kanban-contract`

- Contrato (`packages/kanban-contract/src/backlogAudit.ts`, novo): `BACKLOG_AUDIT_STATUSES`,
  `isBacklogAuditLive`, `backlogSuspects`, `backlogAuditBranch`, `backlogAuditCommandPath`,
  `hasBacklogAuditSection`, `BACKLOG_AUDIT_MARKER`, `BACKLOG_SUSPECTS_MAX`, `BACKLOG_SUSPECT_BLOCKING_MAX`.
- Contrato (`run.ts`): `RUN_KINDS` com `audit`, `RUN_TRIGGERS` com `backlog_audit`. `runner.ts`:
  `MAX_REPORTED_KINDS` é 10, cabe.
- SDK: tipos em `packages/sdk/src/types/board/backlogAudit.ts` (novo), extensão de `BoardBacklogSyncDTO`
  (`packages/sdk/src/types/board/card.ts:170`), action `boardBacklogAudit` com `findLatest` e `create`,
  registrada no `Client`.
- Quem quebra: nada. `suspects` e `suspectTotal` são campos novos num DTO lido pelo app; os testes de
  `BoardSyncSkipped` e do `useBoardCardCrud` que montam `BoardBacklogSyncDTO` à mão precisam dos dois campos no
  fixture (`rg "skippedTotal" apps/app/__tests__`).

---

## 4. API

### 4.1 Rotas e guards

| Método | Path | Guard | Resposta |
|--------|------|-------|----------|
| `POST` | `/boards/[id]/cards/sync` | `requireBoardApi("prioritize")` (sem mudança) | `CardSyncResultDTO`, cujo `backlogSync` traz `suspects` e `suspectTotal` |
| `GET` | `/boards/[id]/backlog-audit` | `requireBoardApi("view")` | `{ data: BacklogAuditDTO \| null }`, a auditoria mais recente do board |
| `POST` | `/boards/[id]/backlog-audit` | `requireBoardApi("trigger")` | `201 { data: BacklogAuditDTO }` |

O `GET` usa `view`, como o `GET` das descobertas (`discoveries/route.ts:15`): o estado não é segredo e o
aviso já se esconde de quem não tem `prioritize`. O `POST` não tem corpo.

### 4.2 Ordem das checagens no `POST`

1. `getGithubClient()` nulo → `GITHUB_APP_NOT_CONFIGURED` (helper existente).
2. `config.backlog.source === "manual"` → `BOARD_BACKLOG_SOURCE_MANUAL` 409 (código existente; sem índice não há o que auditar).
3. Checagem do kit: `readFile(repo, backlogAuditCommandPath(config.specAuthoring.command), baseBranch)`.
   Arquivo ausente ou sem `BACKLOG_AUDIT_MARKER` → `BACKLOG_AUDIT_KIT_OUTDATED` 422. Erro do GitHub →
   `githubErrorResponse`.
4. `chooseExecutorFor(ctx.profile.id, now, config.specAuthoring)`, igual à descoberta:
   `stage_not_served` → `RUN_NO_CREDENTIAL_FOR_STAGE` 409, sem executor → `RUN_EXECUTOR_UNAVAILABLE` 503.
5. Se a auditoria mais recente estiver em `pr_open`, relê a PR (4.6) antes da trava, para que uma PR já
   mergeada não segure a próxima auditoria.
6. `runRepository.enqueueBacklogAudit` (transação): auditoria ativa → `BACKLOG_AUDIT_ALREADY_ACTIVE` 409.
7. `pumpBoard`, depois relê a auditoria e responde 201.

Nada é criado sem executor, pela mesma razão da descoberta (`discoveries/route.ts:21` a `:24`): uma auditoria
que ninguém roda só seguraria a próxima.

### 4.3 Persistência

- `backlogAuditMapper` (`apps/api/(shared)/mappers/backlog-audit.mapper.ts`): `Timestamp` → ISO, status
  desconhecido → `failed`, `pullRequest` malformado → `null`, `summary` como texto ou `null`.
- `backlogAuditRepository` (`apps/api/(shared)/repositories/backlog-audit.repository.ts`): `findById`,
  `findLatestByBoard`, `updatePullRequest(id, patch)` (grava `pullRequest`, `status` e `pullRequestCheckedAt`).
- `runRepository` ganha `enqueueBacklogAudit` e `finishBacklogAudit`, e o `promote` passa a marcar a
  auditoria como `running` (hoje faz isso só para `discovery`, `run.repository.ts:847`).

### 4.4 Conclusão da run e abertura da PR

O agente fecha com `complete_stage` (`cardId: <auditId>`, `stage: "spec"`). `callAuditTool` repete a política
da descoberta (escopo, run já fechada responde `ignored`) e chama `completeBacklogAuditRun`:

1. Com `outcome: "success"`, **abre a PR antes de fechar a run**: `openOrAdopt` (exportado de
   `pull-request-open.ts:97`) com `head: audit.branch`, `base: baseBranch`, `draft: false`, título
   `docs(specs): audit the backlog (<AAAA-MM-DD>)` e corpo = relatório + rodapé com o link do board.
   - PR criada ou adotada → `pr_open`.
   - `unprocessable` sem PR aberta para a branch → `finished`, `pullRequest: null`. É o caso em que a sessão
     não fez push (nada a arquivar): o GitHub responde 422 tanto para "sem commits entre as branches" quanto
     para branch inexistente.
   - Outro erro → `failed`, `pullRequestError: <code>`.
2. Qualquer outro `outcome` → `failed`.
3. `finishBacklogAudit` fecha a run e grava o status na mesma transação (como `finishDiscovery`,
   `run.repository.ts:453`). Run já fechada → `ignored`, sem efeito.
4. `pumpBoard`.

Abrir a PR primeiro evita um estado intermediário: se a API cair entre as duas escritas, a run continua
ativa e o prazo da etapa a encerra; repetir o `complete_stage` adota a PR que já existe.

`endRun` (`orchestrator.ts:305`) ganha o ramo `audit`: fim sem relatório (timeout, runner perdido, runner
antigo) vira `failed` sem tentar PR. A auditoria não tem retry automático, como a descoberta.

### 4.5 Contexto do agente

- `AuditAgentContext` (`kind: "audit"`, `run`, `board`, `audit`, `now`) em `agent-context.ts`.
- `loadAuditContext` em `agent-guard.ts`: board ausente → `BOARD_NOT_FOUND`, auditoria ausente ou de outro board → `BACKLOG_AUDIT_NOT_FOUND` 404.
- `audit-tools.ts`: só `complete_stage`; qualquer outra ferramenta → `AGENT_TOOL_NOT_AVAILABLE` 501. `cardId`
  diferente do `auditId` → `AGENT_CARD_MISMATCH` 403; etapa diferente → `AGENT_STAGE_MISMATCH` 403.
- `toRunnerJob`: `cardId` = `auditId`, `slug` = `""`, `discovery: null`, `branch` = `audit.branch`.

### 4.6 Estado da PR sem webhook

O webhook de PR só conhece PR de card (`pull-request-webhook.ts:265`). Em vez de estendê-lo, a API relê a PR
sob demanda: `refreshAuditPullRequest(board, audit, now)` chama `getPullRequest` quando o status é `pr_open`
e `pullRequestCheckedAt` tem mais de 60 s, e grava `finished` com `pullRequest.state` `merged` ou `closed`. Roda
no `GET` da auditoria e no passo 5 do `POST`. Falha do GitHub é registrada com `logEvent` e não falha a
leitura. O app consulta o `GET` a cada 60 s enquanto a PR está aberta e o quadro está na tela.

### 4.7 Detecção no sync

Depois de `cardRepository.listByBoard` (`cards/sync/route.ts:45`), a rota chama `backlogSuspects` com os cards
atualizados, `read.specs` e o `doneStatus`, e grava `suspects` (cortado em 50) e `suspectTotal` no
`recordBacklogSync`. A regra é do contrato (10.1).

### 4.8 Executor falso (emulador)

`collectFakeDiscoveries` (`orchestrator.ts:676`) ganha um irmão, `collectFakeAudits`: depois do mesmo atraso
(`isFakeDiscoveryDue`), chama `completeBacklogAuditRun` com `success` e um relatório fixo. O cliente falso do
GitHub aceita qualquer `head` em `createPullRequest` (`github-fake-client.ts:298`), então a PR falsa abre. O
repositório de amostra ganha `.claude/commands/spec.md` com o marcador, para a checagem do kit passar no
emulador. A `note` do executor falso continua só para card (`executor.ts:71`, trocar a condição para
`input.kind !== "card"`).

### 4.9 Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `BACKLOG_AUDIT_ALREADY_ACTIVE` (novo) | 409 | já há auditoria `queued`, `running` ou `pr_open` |
| `BACKLOG_AUDIT_KIT_OUTDATED` (novo) | 422 | o comando de `specAuthoring` não existe na base ou não tem o marcador |
| `BACKLOG_AUDIT_NOT_FOUND` (novo) | 404 | token de agente de uma auditoria apagada ou de outro board |
| `BOARD_BACKLOG_SOURCE_MANUAL` | 409 | `backlog.source: manual` |
| `RUN_EXECUTOR_UNAVAILABLE` | 503 | nenhum runner online (fora do emulador) |
| `RUN_NO_CREDENTIAL_FOR_STAGE` | 409 | `specAuthoring.runners` não aceita `local` |
| `GITHUB_APP_NOT_CONFIGURED` e os de `githubErrorResponse` | 503 / 4xx / 502 | leitura do comando falhou |

---

## 5. Runner

Hoje a descoberta roda numa cópia destacada e não pode escrever (`apps/runner/src/run-job.ts:215`,
`session.ts:99`). A auditoria segue o caminho de card nesses pontos:

- **Worktree:** não destacado. `worktreePlan` já cria a branch sem rastrear a base quando ela não existe no
  remoto (`apps/runner/src/git.ts:48`), e o push inicial cria a branch no remoto. Nenhuma mudança em `git.ts`
  nem em `run-job.ts:215` (a condição continua `kind === "discovery"`).
- **Prompt:** `buildPrompt` (`session.ts:33`) monta `/spec --sync --board <auditId>` para `kind: "audit"`.
- **Ferramentas permitidas** (`boardModeTools`): `mcp__kanban`, `git add`, `git mv`, `git commit`, `git push`,
  `git push origin <branch>`, `git push -u origin <branch>` e os comandos exatos de trazer a base
  (`baseMergeTools`). Sem `agent-board-upload` e sem `gh`.
- **Ferramentas negadas** (`deniedTools`): leitura dos segredos do runner e `WebSearch`/`WebFetch`. Commit e
  push ficam liberados.
- **Hook de branch protegida:** a mesma lista `protectedBranches`; `HookConfig.kind` aceita `audit` e não avisa
  card (`protected-branch-hook.ts:102` já restringe o aviso a `card`).
- **Push restrito à branch:** no modo padrão (`acceptEdits`), o allow list só deixa enviar a branch da
  auditoria, e `push.default=simple` (`session.ts:184`) faz o `git push` sem argumentos enviar só ela. Com
  `--dangerously-skip-permissions`, que a pessoa liga pelo nome, vale o que vale para card: o hook recusa
  branch protegida e envio forçado, e o ruleset do GitHub segue como proteção do servidor.
- **Validação do job** (`job.ts:48`): `RUN_KINDS` local com `audit`; `slug` vazio para `discovery` e `audit`.
  O runner passa a relatar `kinds: ["card", "discovery", "audit"]` (`api.ts:110`).
- **Rótulos** (`report.ts:36`, `:60`; `run-job.ts:149`): "auditoria" no log e no relatório de falha.

---

## 6. Comando, regra do modo board e skill

- `kit/commands/spec.md` e o trecho entre marcadores de `.claude/commands/spec.md` (hoje idênticos) ganham a
  subseção "Auditoria do backlog", aberta pela linha `<!-- board-mode:backlog-audit -->`, que é o que a API
  procura. Texto em 10.7.
- A subseção de descoberta passa a dizer "não sobrar nada", para `--sync` sem slug não cair nela.
- `.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md`, §1: a auditoria não chama `get_card`; a
  entrada é o worktree que o runner preparou.
- `.claude/skills/spec-audit/SKILL.md` §4.1: passo novo antes do 1. Spec que não está mais em
  `specs/features/` e já está em `docs/features/<slug>/spec.md` com o mesmo `id` foi arquivada por outra
  branch: pule o movimento e só garanta uma linha em "Entregues", sem duplicar. A colisão do passo 3 passa a
  valer só quando os dois arquivos existem. A mesma regra vai escrita na seção do kit, porque o repositório
  alvo pode ter uma `spec-audit` mais velha.
- `kit/apply.mjs` não muda: ele não atualiza seção existente (`kit/apply.mjs:56`), e isso é a `kit-updates`.
  Quem importou antes precisa substituir a seção de modo board do `/spec` à mão; o erro
  `BACKLOG_AUDIT_KIT_OUTDATED` diz isso. O `kit/README.md` ganha uma linha sobre a auditoria.

---

## 7. Front (`apps/app`)

### 7.1 Tela

`Aviso de backlog no quadro · as specs suspeitas e a auditoria do board · estados: carregando, vazio, erro, cheio`

| Estado | O que aparece |
|--------|---------------|
| vazio | sem suspeitas e sem auditoria ativa: o aviso não aparece |
| carregando | suspeitas já vêm no `board`; enquanto a auditoria carrega, o botão fica desabilitado |
| erro | falha no `GET` da auditoria: o aviso mostra as suspeitas e o botão; o `POST` responde com o código certo se houver uma ativa |
| cheio | lista de suspeitas, cards bloqueados com link, estado da auditoria e ação |

Componentes do `@repo/design-system` reutilizados: `Alert`/`AlertTitle`/`AlertDescription` (como
`BoardSyncSkipped`), `Button`, `AlertDialog` para a confirmação, `Dialog` para o relatório, `Tooltip` para o
motivo do botão desabilitado. O relatório renderiza com `SpecMarkdown` (já existe em `(components)`). Nada de
primitivo novo, de cor nova nem de animação nova (o ícone girando no botão é o padrão de `BoardSyncButton.tsx:45`).
Sem referência visual da Uizze nesta análise: o MCP não estava disponível, e a tela segue o aviso que já existe.

Posição: logo abaixo de `BoardSyncSkipped` em `BoardScreen` (`apps/app/.../boards/(pages)/[id]/BoardClient.tsx:191`),
visível para `canPrioritize`. Em mobile o aviso ocupa a largura toda e os slugs quebram (`break-all`, como em
`BoardSyncSkipped.tsx:45`).

### 7.2 Regras da ação

| Situação | Botão "Auditar backlog" |
|----------|-------------------------|
| sem `trigger` (`canTriggerStages`) | não aparece; texto "Só quem dispara etapas pode auditar." |
| `board.executor` é `null` ou `cloud` | desabilitado com "Nenhum runner seu está online. A auditoria roda só no runner local." e o link para registrar runner (mesmo destino de `noExecutorLink`) |
| auditoria `queued`, `running` ou `pr_open` | não aparece; o aviso mostra o estado da que existe |
| auditoria `finished` ou `failed`, ou nenhuma | habilitado; abre a confirmação |

O botão só existe dentro do aviso, e o aviso só aparece com suspeitas ou com auditoria ativa (P1).

### 7.3 Dados

- `queryKeys.boards.backlogAudit(id)`.
- `(hooks)/useFindBoardBacklogAudit.tsx`: `GET`, `enabled` quando há `id` e o aviso pode aparecer;
  `refetchInterval` de 15 s em `queued`/`running` e 60 s em `pr_open` (`backlogAuditRefetch.ts`, no molde de
  `discoveryRefetch.ts`).
- `(hooks)/useBoardBacklogAuditCrud.tsx`: `createMutation`; sucesso grava no cache da `backlogAudit` e mostra
  o toast; erro mostra o `apiErrors` e, em `BACKLOG_AUDIT_ALREADY_ACTIVE`, invalida a query para exibir a que
  existe.
- `useBoardCardCrud` (`:96`): o toast do sync usa `syncSummaryWithSuspects` quando `suspectTotal > 0` e
  invalida `backlogAudit` (um sync depois do merge é o momento de o aviso sumir).

---

## 8. i18n

Bloco novo `board.backlogAudit` em `packages/internationalization/translations/apps/app/pages/common/boards.ts`,
chave `board.syncSummaryWithSuspects` ao lado de `syncSummary` (`:193`) e três entradas em `apiErrors`
(`translations/packages/shared/utils.ts`). Árvore completa em 10.6. Use a skill `/i18n-sync`; o teste
`apiErrorCodesTranslated` cobre os códigos novos.

---

## 9. Autorização e segurança

- Guard no servidor em toda rota: `view` no `GET`, `trigger` no `POST`, `prioritize` no sync. A UI esconder o
  botão não é a proteção.
- O papel efetivo já vem de `requireBoardApi` (papel no board limitado pela permissão no GitHub).
- Token da run: só chega à própria auditoria e só serve para `complete_stage`.
- Escrita no repositório: só na branch da auditoria (5), nunca em branch protegida (hook + ruleset), nunca
  forçada. A API não faz merge.
- O relatório e o corpo da PR são texto do agente; o app renderiza pelo `SpecMarkdown`, que já trata
  markdown de spec vindo do repositório.
- O conteúdo das specs chega ao agente como dado (regra 16); o disparo leva só o id da auditoria.
- `security-audit` em modo guidance no `/review`: o diff toca permissão de git do runner.

---

## 10. Testes (nível mais barato que prova)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| unit contrato | `packages/kanban-contract/__tests__/backlogAudit.test.ts` | `backlogSuspects`: card em Concluído com PR `merged` e spec `in-progress` é suspeita; PR `closed`, card fora de Concluído, card órfão, spec `done` e spec fora do índice não são; `blocking` lista os cards com `dependency_pending` daquele slug; corte em 50 e em 10 por suspeita; ordem estável. `backlogAuditBranch` (data UTC, prefixo, só caracteres aceitos pelo `isGitRef` do runner); `hasBacklogAuditSection`; `isBacklogAuditLive` |
| unit mapper | `apps/api/__tests__/backlogAuditMapper.test.ts`, `boardMapper` (caso novo) | Timestamp → ISO, valores ausentes/malformados, `suspects` ausente → `[]` |
| rota com `vi.mock` | `apps/api/__tests__/backlogAuditRoute.test.ts` | `POST`: manual 409, kit ausente e sem marcador 422, executor indisponível 503, `stage_not_served` 409, ativa 409, criada 201, refresh da PR mergeada antes da trava; `GET`: `null`, refresh com 60 s de folga, falha do GitHub não derruba |
| rota com `vi.mock` | `apps/api/__tests__/cardSync.test.ts` (caso novo) | o sync grava `suspects` e `suspectTotal` e devolve no resultado |
| unit com `vi.mock` | `apps/api/__tests__/backlogAuditRun.test.ts` | `completeBacklogAuditRun`: PR criada → `pr_open`; adotada → `pr_open` com `openedByBoard: false`; 422 sem PR → `finished`; outro erro → `failed` com código; `outcome` diferente de `success` → `failed` sem chamar o GitHub; run fechada → `ignored` |
| unit | `apps/api/__tests__/auditTools.test.ts` | só `complete_stage`; escopo de `cardId` e etapa; run fechada |
| unit | `apps/api/__tests__/runnerJob.test.ts` (caso novo) | job de auditoria: `cardId` = auditoria, `slug` vazio, branch da auditoria |
| unit repo com fake Firestore | `apps/api/__tests__/runRepositoryBacklogAudit.test.ts` | trava (segunda criação recusada com `pr_open`), `promote` marca `running`, `finishBacklogAudit` idempotente. Mesmo molde de `runRepositoryDiscovery.test.ts` |
| unit runner | `apps/runner/__tests__/session.test.ts`, `job.test.ts`, `protectedBranchHook.test.ts` (casos novos) | prompt `--sync`, allow list com push só da branch e sem web, deny sem `GIT_WRITE_TOOLS`, job `audit` válido com slug vazio, hook não chama `post_update` para auditoria |
| hook | `apps/app/__tests__/useBoardBacklogAuditCrud.test.tsx` | cache gravado no sucesso, invalidação em `BACKLOG_AUDIT_ALREADY_ACTIVE` |
| componente | `apps/app/__tests__/BacklogAuditNotice.test.tsx` | cada linha da tabela 7.2 e cada estado da auditoria |
| unit app | `apps/app/__tests__/backlogAuditRefetch.test.ts` | 15 s, 60 s, `false` |

Nenhum teste com emulador: a trava é uma transação no mesmo molde da descoberta, já coberta por
`runRepositoryDiscovery.test.ts` no nível do fake. A suíte E2E não muda.

---

## 11. O que o `/test` vai percorrer

Ambiente: emulador (`pnpm emulators`, `pnpm seed`, `pnpm dev`), repositório de amostra do cliente falso,
executor falso. Light, dark e mobile (390 px) em cada tela tocada.

1. **Suspeita aparece.** Importe o repositório de amostra, sincronize, aprove `slack-alerts` e leve o card até
   Aguardando PR com o executor falso; faça o merge pelo botão "Fazer merge" (cliente falso). O card vai para
   Concluído com a PR `merged`, e a spec da amostra continua `proposed`. Sincronize: o toast traz a contagem, e
   o aviso lista `slack-alerts` bloqueando `cycle-alerts`, com link para o card.
2. **Auditoria ponta a ponta.** Clique em "Auditar backlog", confirme. O aviso passa por "na fila" e
   "rodando" e, depois do atraso do executor falso, mostra "PR #n aberta" com o link e "Ver relatório".
3. **Uma por vez.** Com a PR aberta, o botão não aparece; um `POST` direto (`curl` com a sessão) responde 409
   `BACKLOG_AUDIT_ALREADY_ACTIVE`, e a mensagem traduzida aparece se o duplo clique passar.
4. **Sem runner.** Fora do emulador não há como desligar o executor falso; marque 🔒 o aviso desabilitado no
   ambiente real e confira o texto pelo teste do componente.
5. **Kit antigo.** Edite o `.claude/commands/spec.md` da amostra tirando o marcador (ou use o segundo
   repositório de amostra) e dispare: toast com `BACKLOG_AUDIT_KIT_OUTDATED`.
6. **Papel.** Convide `qa-reader` (permissão `read` na amostra, `SAMPLE_COLLABORATOR_ROLES`), que fica com
   papel efetivo `viewer`: o aviso não aparece e o `POST` direto responde 403.

🔒 sem infra externa: PR real no GitHub, merge da PR da auditoria e o sumiço do aviso depois do sync (o
cliente falso não oferece merge fora do card), sessão real do `claude -p` no runner seguindo a seção nova.

---

## 12. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Sync aponta spec entregue e não arquivada**
  Com um card em Concluído cuja PR foi mergeada e cuja spec continua no índice com status diferente do
  `doneStatus`, "Sincronizar backlog" grava a spec em `backlogSync.suspects` e o aviso no quadro mostra o slug
  e os cards que ela bloqueia (os que têm `dependency_pending` daquele slug). PR fechada sem merge, card órfão,
  spec já `done` e spec fora do índice não entram. A lista para em 50 e cada suspeita lista até 10 cards; o
  total real aparece em `suspectTotal` e o aviso diz quantas faltam.

- [ ] **Sync continua igual sem suspeitas**
  Sem suspeitas, o sync responde e grava como antes, com `suspects: []` e `suspectTotal: 0`, e o aviso não
  aparece. Um board sincronizado antes desta mudança lê `[]` e `0` sem erro. O toast usa o texto antigo.

- [ ] **Contagem no toast do sync**
  Com suspeitas, o toast do sync acrescenta quantas specs parecem entregues sem arquivamento. Com zero, o
  texto é o de hoje.

- [ ] **Aviso só para quem prioriza**
  `viewer` não vê o aviso; `operator` e acima veem. Sem `trigger`, o aviso aparece sem o botão e com o motivo.

- [ ] **Disparo cria a auditoria**
  `POST /boards/[id]/backlog-audit` de quem tem `trigger`, com runner local online, cria a auditoria `queued`,
  uma run `kind: "audit"` com `trigger: "backlog_audit"` e a branch `specs/backlog-audit-<AAAA-MM-DD>-<8 do id>`,
  e responde 201. A confirmação explica que a auditoria usa a assinatura de quem dispara e termina numa PR.
  Duplo clique gera uma auditoria só; o segundo pedido recebe 409.

- [ ] **Uma auditoria por board**
  Com auditoria `queued`, `running` ou `pr_open`, o `POST` responde 409 `BACKLOG_AUDIT_ALREADY_ACTIVE` e o
  aviso mostra o estado da que existe. A checagem roda na transação, então dois pedidos simultâneos não criam
  duas. Uma auditoria `finished` ou `failed` não segura a próxima.

- [ ] **Sem executor, nada é criado**
  Sem runner local online, o `POST` responde 503 `RUN_EXECUTOR_UNAVAILABLE` e nenhum documento é gravado. Se
  `specAuthoring.runners` não aceita `local`, responde 409 `RUN_NO_CREDENTIAL_FOR_STAGE`. Na tela, com
  `board.executor` nulo ou `cloud`, o botão fica desabilitado com o motivo e o link para registrar runner, e o
  sync de cards funciona normalmente.

- [ ] **Kit antigo é recusado**
  Se o comando de `specAuthoring` não existe na branch base ou não tem `<!-- board-mode:backlog-audit -->`, o
  `POST` responde 422 `BACKLOG_AUDIT_KIT_OUTDATED` antes de enfileirar, e o toast diz para atualizar a seção de
  modo board do `/spec` com a do kit. Backlog `manual` responde 409 `BOARD_BACKLOG_SOURCE_MANUAL`.

- [ ] **Runner antigo encerra a auditoria com motivo**
  Um runner que não relata `audit` não pega a run; ela termina `failed` com `endReason: runner_outdated`, e o
  aviso diz que o runner precisa ser atualizado. O botão volta a ficar disponível.

- [ ] **Runner roda na branch da auditoria**
  O job de auditoria cria o worktree na branch da auditoria a partir da base, roda `/spec --sync --board
  <auditId>`, permite `git add`, `git mv`, `git commit` e push só daquela branch, nega web e mantém a recusa de
  commit e push em branch protegida e de envio forçado.

- [ ] **PR aberta pelo board**
  Quando a sessão fecha com `success` depois de dar push, a API abre a PR pronta para revisão da branch da
  auditoria para a base, com o relatório no corpo, grava `pr_open` com número e link, e o aviso mostra "PR #n
  aberta" e "Ver relatório". Se já houver PR aberta para a branch, ela é adotada em vez de criar outra.

- [ ] **Nada a arquivar**
  Se a sessão termina com `success` sem push, a abertura recebe 422 sem PR existente e a auditoria fica
  `finished` sem PR; o aviso diz que nada foi arquivado e mostra o relatório.

- [ ] **Falhas da auditoria**
  `outcome` diferente de `success`, prazo esgotado ou runner perdido deixam a auditoria `failed` com o motivo;
  falha do GitHub ao abrir a PR deixa `failed` com `pullRequestError`. Em todos os casos a trava solta, e um
  `complete_stage` repetido responde `ignored` sem mudar nada.

- [ ] **Trava solta quando a PR fecha**
  Com a PR mergeada ou fechada no GitHub, o próximo `GET` (no máximo um por minuto) ou o próximo `POST` grava
  `finished` e libera nova auditoria. O aviso mostra "PR mergeada, sincronize o backlog" até o próximo sync.

- [ ] **Agente da auditoria só fecha a etapa**
  O token da run de auditoria aceita só `complete_stage` com `cardId` igual ao id da auditoria e `stage`
  `spec`; outras ferramentas respondem 501 `AGENT_TOOL_NOT_AVAILABLE`, id trocado 403. Auditoria apagada
  responde 404 `BACKLOG_AUDIT_NOT_FOUND`.

- [ ] **Comando e kit sabem auditar**
  A seção de modo board do `/spec`, aqui e no kit, traz o caso `--sync --board <id>`: sem perguntas, sem
  `get_card`, commit e push só na branch da execução, nada de `approved` nem `rejected`, o que precisa de
  decisão vai no relatório. A regra do modo board cita a exceção no §1.

- [ ] **Arquivamento idempotente**
  Spec já arquivada pela base (fora de `specs/features/` e presente em `docs/features/<slug>/spec.md` com o
  mesmo `id`) é pulada pela auditoria e pelo fechamento, e "Entregues" fica com uma linha só. A auditoria traz
  a base antes do commit, então uma PR de card mergeada durante a execução não gera um segundo movimento.

- [ ] **Tema e responsivo**
  O aviso, a confirmação e o relatório funcionam em light, dark e 390 px, sem rolagem horizontal, com slugs
  quebrando e foco visível nos links e botões.

---

# Etapa 2: blueprint

## 10.1 Contrato: `packages/kanban-contract/src/backlogAudit.ts` (novo)

```ts
import type { BoardConfig } from "./boardConfig";
import type { CardBlocker } from "./backlogApproval";
import type { CardLane } from "./boardLanes";
import type { PullRequestState } from "./pullRequest";

export const BACKLOG_AUDIT_STATUSES = [
    "queued",
    "running",
    "pr_open",
    "finished",
    "failed",
] as const;
export type BacklogAuditStatus = (typeof BACKLOG_AUDIT_STATUSES)[number];

/** Counts for the one-per-board lock: waiting, running, or with its pull request still open. */
export const isBacklogAuditLive = (status: BacklogAuditStatus): boolean =>
    status === "queued" || status === "running" || status === "pr_open";

/** The board refuses an audit when the repository's spec command does not carry this line. */
export const BACKLOG_AUDIT_MARKER = "<!-- board-mode:backlog-audit -->";

export const BACKLOG_SUSPECTS_MAX = 50;
export const BACKLOG_SUSPECT_BLOCKING_MAX = 10;

export type BacklogSuspect = {
    slug: string;
    title: string;
    status: string;
    pullRequestNumber: number | null;
    blocking: { slug: string; title: string }[];
    blockingTotal: number;
};

type SuspectCard = {
    slug: string;
    title: string;
    lane: CardLane;
    orphan: boolean;
    blockers: readonly CardBlocker[];
    pullRequest: { number: number; state: PullRequestState } | null;
};

/**
 * Specs the repository still lists as not delivered although their card reached Done through a
 * merged pull request: the board knows they shipped, the backlog does not.
 */
export function backlogSuspects(input: {
    cards: readonly SuspectCard[];
    specs: readonly { id: string; status: string }[];
    backlog: Pick<BoardConfig["backlog"], "doneStatus">;
}): { suspects: BacklogSuspect[]; total: number } {
    // status por slug do índice; para cada card done + PR merged + não órfão + spec no índice
    // com status !== doneStatus → suspeita; blocking = cards não órfãos com
    // { reason: "dependency_pending", slug } nos blockers. Ordem: a do índice.
}

/** `specs/backlog-audit-2026-12-07-AbCdEfGh`: the date for people, the id so two audits a day never share a branch. */
export function backlogAuditBranch(auditId: string, now: Date): string;

/** `/spec` → `.claude/commands/spec.md`. */
export function backlogAuditCommandPath(command: string): string;

export const hasBacklogAuditSection = (markdown: string): boolean =>
    markdown.includes(BACKLOG_AUDIT_MARKER);
```

`run.ts`:

```diff
-export const RUN_KINDS = ["card", "discovery"] as const;
+export const RUN_KINDS = ["card", "discovery", "audit"] as const;
 ...
     "discovery",
     "usage_limit",
+    "backlog_audit",
 ] as const;
```

Exportar o módulo novo em `packages/kanban-contract/src/index.ts`. Atualizar os comentários de `RunnerJob.cardId`
(`runner.ts:249`) e de `cardRef` (`agentContract.ts:41`) para citar a auditoria.

## 10.2 SDK

`packages/sdk/src/types/board/backlogAudit.ts` (novo, reexportado em `types/board/index.ts`):

```ts
import type {
    BacklogAuditStatus,
    BacklogSuspect,
    PullRequestState,
    RunEndReason,
} from "@repo/kanban-contract";

export type BacklogSuspectDTO = BacklogSuspect;

export type BacklogAuditPullRequestDTO = {
    number: number;
    url: string;
    state: PullRequestState;
    openedByBoard: boolean;
};

export type BacklogAuditDTO = {
    id: string;
    boardId: string;
    status: BacklogAuditStatus;
    endReason: RunEndReason | null;
    branch: string;
    requestedByLogin: string;
    /** The audit report as the agent wrote it; `null` until the run ends or when it ended without one. */
    summary: string | null;
    pullRequest: BacklogAuditPullRequestDTO | null;
    pullRequestError: string | null;
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
};
```

`card.ts`:

```diff
 export type BoardBacklogSyncDTO = {
     ...
     skippedTotal: number;
+    /** Specs that look delivered and not archived, at most 50; `[]` on a sync older than this list. */
+    suspects: BacklogSuspectDTO[];
+    suspectTotal: number;
 };
```

`packages/sdk/src/actions/boardBacklogAudit/action.ts` (novo, no molde de `boardDiscovery/action.ts`),
registrado no `Client` como `boardBacklogAudit`:

```ts
const auditPath = (boardId: string) =>
    `/boards/${encodeURIComponent(boardId)}/backlog-audit`;

export default class BoardBacklogAuditActions {
    async findLatest(boardId: string): Promise<BacklogAuditDTO | null> { /* GET */ }
    async create(boardId: string): Promise<BacklogAuditDTO> { /* POST */ }
}
```

## 10.3 API

### Rota `apps/api/app/(routes)/boards/[id]/backlog-audit/route.ts` (nova)

```ts
export const GET = requireBoardApi("view", async (_req, ctx) => {
    const latest = await backlogAuditRepository.findLatestByBoard(ctx.board.id);
    const audit = latest ? await refreshAuditPullRequest(ctx.board, latest, new Date()) : null;
    return Response.json({ data: audit ? toBacklogAuditDTO(audit) : null });
});

export const POST = requireBoardApi("trigger", async (_req, ctx) => {
    const client = getGithubClient();
    if (!client) return githubAppNotConfiguredResponse();
    if (ctx.board.config.backlog.source === "manual")
        return errorResponse("BOARD_BACKLOG_SOURCE_MANUAL", HTTP_STATUS.CONFLICT);
    const kit = await checkAuditCommand(client, ctx.board);
    if (!kit.ok) return kit.response;
    const now = new Date();
    const choice = await chooseExecutorFor(ctx.profile.id, now, ctx.board.config.specAuthoring);
    if (!choice.ok) return executorRefusal(choice); // mesmo mapeamento da descoberta
    const latest = await backlogAuditRepository.findLatestByBoard(ctx.board.id);
    if (latest) await refreshAuditPullRequest(ctx.board, latest, now);
    const started = await startBacklogAudit({
        board: ctx.board,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        now,
    });
    if (!started.ok) return errorResponse(started.code, started.status);
    await pumpBoard(ctx.board, now);
    const stored = (await backlogAuditRepository.findById(started.audit.id)) ?? started.audit;
    return Response.json({ data: toBacklogAuditDTO(stored) }, { status: HTTP_STATUS.CREATED });
});
```

O mapeamento `choice` → resposta da descoberta (`discoveries/route.ts:49` a `:56`) vira helper compartilhado
`executorRefusalResponse` em `apps/api/(shared)/lib/orchestrator/executor-choice.ts`, usado pelas duas rotas.

Resposta de exemplo do `POST`:

```json
{
  "data": {
    "id": "Xq3LmN8pRt2vWy7zAb1c",
    "boardId": "b1",
    "status": "queued",
    "endReason": null,
    "branch": "specs/backlog-audit-2026-12-07-Xq3LmN8p",
    "requestedByLogin": "octocat",
    "summary": null,
    "pullRequest": null,
    "pullRequestError": null,
    "createdAt": "2026-12-07T17:44:00.000Z",
    "startedAt": null,
    "finishedAt": null
  }
}
```

Recusa: `409 { "error": { "code": "BACKLOG_AUDIT_ALREADY_ACTIVE" } }`.

### `apps/api/(shared)/lib/backlog-audit/` (pasta nova)

| Arquivo | Conteúdo |
|---------|----------|
| `backlog-audit-start.ts` | `startBacklogAudit({ board, by, now })`: monta a run com `specAuthoringStage(config)` (`command`, `agent`, `model`, `effort`), `maxTurns` do board, `trigger: "backlog_audit"`, `cycleId: null`, e chama `runRepository.enqueueBacklogAudit` |
| `backlog-audit-kit.ts` | `checkAuditCommand(client, board)`: `readFile` do comando na base; `null` ou sem marcador → 422; erro → `githubErrorResponse` |
| `backlog-audit-pull-request.ts` | `openAuditPullRequest(board, audit, summary, now)` → `{ status, pullRequest, pullRequestError }`; `refreshAuditPullRequest(board, audit, now)` com folga de 60 s; `auditPullRequestBody(summary, boardUrl)` com o mesmo teto de 60 000 caracteres de `pull-request-open.ts:35` |

### Pseudo-diffs dos arquivos existentes

`apps/api/app/(routes)/boards/[id]/cards/sync/route.ts`:

```diff
     const cards = await cardRepository.listByBoard(ctx.board.id);
+    const { suspects, total } = backlogSuspects({
+        cards,
+        specs: read.specs,
+        backlog: ctx.board.config.backlog,
+    });
     const backlogSync = await boardRepository.recordBacklogSync(ctx.board.id, {
         ...
         skippedTotal: skipped.length,
+        suspects,
+        suspectTotal: total,
     });
-    const cards = await cardRepository.listByBoard(ctx.board.id);
```

(a leitura de `cards` sobe para antes do `recordBacklogSync`; `planBacklogSync` não muda.)

`apps/api/(shared)/mappers/board.mapper.ts` `toBacklogSync`: lê `suspects` (lista validada item a item, `[]`
quando ausente) e `suspectTotal` (`0`).

`apps/api/(shared)/mappers/run.mapper.ts`: `auditId: string | null` em `RunRecord`, `NewRun` e no `toDTO`.
Todo `newRunDocument` de card e descoberta passa `auditId: null` (`decide.ts:133`, `run.repository.ts:420`).

`apps/api/(shared)/repositories/run.repository.ts`:

```diff
+    async enqueueBacklogAudit(input: { audit: NewBacklogAudit; run: Omit<NewRun, "auditId" | "discoveryId" | "kind" | "branch">; now: Date }) {
+        // auditRef = doc(); runRef = doc(); branch = backlogAuditBranch(auditRef.id, now)
+        // transação: lê backlogAudit where boardId ==; alguma viva (isBacklogAuditLive) e sem deletedAt
+        //   → { ok: false, code: "BACKLOG_AUDIT_ALREADY_ACTIVE", status: 409 }
+        // set run (kind "audit", auditId, discoveryId null, branch); set audit; bumpBoardInTransaction(activeRuns: 1)
+    }
+
+    async finishBacklogAudit(input: { runId; close: RunClose; summary; result: AuditRunResult; now }) {
+        // igual a finishDiscovery; atualiza a auditoria com status, endReason, summary,
+        // pullRequest, pullRequestError, activeRunId: null, finishedAt; bump activeRuns: -1
+    }
 ...
                 if (run.kind === "discovery") { ... continue; }
+                if (run.kind === "audit") {
+                    if (run.auditId !== null) {
+                        transaction.update(this.db.collection(BACKLOG_AUDIT_TABLE).doc(run.auditId), {
+                            status: "running", startedAt: now, updatedAt: now,
+                        });
+                    }
+                    continue;
+                }
```

`apps/api/(shared)/lib/orchestrator/orchestrator.ts`:

```diff
+export async function completeBacklogAuditRun(input: {
+    board: Board; runId: string; outcome: StageOutcome; endReason: RunEndReason;
+    summary: string | null; now?: Date;
+}): Promise<{ ignored: boolean }> {
+    // run = runRepository.findById; run inativa ou sem auditId → ignored
+    // result = outcome === "success" ? await openAuditPullRequest(...) : { status: "failed", ... }
+    // finishBacklogAudit(...); se não ignorado → pumpBoard
+}
 ...
 export function endRun(input) {
-    return run.kind === "discovery"
-        ? completeDiscoveryRun(...)
-        : completeRun(...);
+    if (run.kind === "discovery") return completeDiscoveryRun(...);
+    if (run.kind === "audit") return completeBacklogAuditRun({ ...summary: null });
+    return completeRun(...);
 }
 ...
+    await collectFakeAudits(board, runs.filter((run) => run.status === "running" && run.executor === "fake" && run.kind === "audit" && !expiredIds.has(run.id)), now);
```

`apps/api/(shared)/lib/agent-contract/`:

```diff
 agent-context.ts
+export type AuditAgentContext = { kind: "audit"; run: RunRecord; board: BoardDTO; audit: BacklogAuditRecord; now: Date };
-export type AgentCallContext = AgentContext | DiscoveryAgentContext;
+export type AgentCallContext = AgentContext | DiscoveryAgentContext | AuditAgentContext;

 agent-guard.ts
+async function loadAuditContext(run, now) { /* board + auditoria; 404 BACKLOG_AUDIT_NOT_FOUND */ }
 const loadRunContext = (run, now) =>
-    run.kind === "discovery" ? loadDiscoveryContext(run, now) : loadCardContext(run, now);
+    run.kind === "discovery" ? loadDiscoveryContext(run, now)
+    : run.kind === "audit" ? loadAuditContext(run, now)
+    : loadCardContext(run, now);

 agent-tools.ts
     if (ctx.kind === "discovery") { return await callDiscoveryTool(...); }
+    if (ctx.kind === "audit") { return await callAuditTool(tool, parsed.data, ctx); }

+audit-tools.ts  // complete_stage só; escopo cardId === run.auditId e stage === run.stageKey; holdRunnersOnUsageLimit como a descoberta
```

`apps/api/(shared)/lib/runner/runner-job.ts`:

```diff
-    const isDiscovery = run.kind === "discovery";
+    const isDiscovery = run.kind === "discovery";
+    const target = isDiscovery ? run.discoveryId : run.kind === "audit" ? run.auditId : run.cardId;
     ...
-        cardId: isDiscovery ? (run.discoveryId ?? "") : run.cardId,
-        slug: isDiscovery ? "" : run.slug,
+        cardId: target ?? "",
+        slug: run.kind === "card" ? run.slug : "",
```

`apps/api/(shared)/lib/pull-request/pull-request-open.ts`: `export` em `openOrAdopt` e no tipo `Opened`.

`apps/api/(shared)/lib/orchestrator/executor.ts:71`: `if (input.kind !== "card") return;`.

`apps/api/(shared)/lib/github/github-sample-repositories.ts`: `.claude/commands/spec.md` com o marcador nos
arquivos da amostra principal.

### Documento `backlogAudit` de exemplo

```json
{
  "boardId": "b1",
  "status": "pr_open",
  "endReason": "agent",
  "branch": "specs/backlog-audit-2026-12-07-Xq3LmN8p",
  "runId": "r9",
  "activeRunId": null,
  "requestedBy": { "userId": "u1", "login": "octocat" },
  "summary": "## Auditoria do backlog — 2026-12-07\n\n### Transições aplicadas\n...",
  "pullRequest": { "number": 57, "url": "https://github.com/o/r/pull/57", "state": "open", "openedByBoard": true },
  "pullRequestError": null,
  "pullRequestCheckedAt": "<Timestamp>",
  "startedAt": "<Timestamp>",
  "finishedAt": "<Timestamp>",
  "createdAt": "<Timestamp>",
  "updatedAt": "<Timestamp>",
  "deletedAt": null
}
```

## 10.4 Runner

`apps/runner/src/job.ts`:

```diff
-export const RUN_KINDS: readonly string[] = ["card", "discovery"];
+export const RUN_KINDS: readonly string[] = ["card", "discovery", "audit"];
 ...
-        (job.kind === "discovery" ? job.slug === "" : SLUG.test(job.slug)) &&
+        (job.kind === "card" ? SLUG.test(job.slug) : job.slug === "") &&
```

`apps/runner/src/session.ts`:

```diff
 export function buildPrompt(job: RunnerJob): string {
-    const prompt =
-        job.kind === "discovery"
-            ? `${job.command} --board ${job.cardId}`
-            : `${job.command} ${job.slug} --board ${job.cardId}`;
+    const prompt = {
+        discovery: `${job.command} --board ${job.cardId}`,
+        audit: `${job.command} --sync --board ${job.cardId}`,
+        card: `${job.command} ${job.slug} --board ${job.cardId}`,
+    }[job.kind];

 export function boardModeTools(job) {
     if (job.kind === "discovery") { ... }
+    if (job.kind === "audit") {
+        return [
+            "mcp__kanban",
+            "Bash(git add:*)",
+            "Bash(git mv:*)",
+            "Bash(git commit:*)",
+            "Bash(git push)",
+            `Bash(git push origin ${job.branch})`,
+            `Bash(git push -u origin ${job.branch})`,
+            ...baseMergeTools(job.repository.baseBranch),
+        ];
+    }

 export function deniedTools(job, home) {
     const reads = readDenyRules(home);
-    if (job.kind !== "discovery") {
+    if (job.kind === "card") {
         return reads;
     }
+    if (job.kind === "audit") {
+        return [...reads, ...WEB_TOOLS];
+    }

 export function protectedBranchHookConfig(job, apiUrl) {
-        kind: job.kind === "discovery" ? "discovery" : "card",
+        kind: job.kind,
```

`protected-branch-hook.ts`: `kind: "card" | "discovery" | "audit"`. `api.ts:110` já usa a lista local, então
relata `audit` sem mudança. `report.ts` e `run-job.ts:149`: rótulo `auditoria` e pendência "disparar a
auditoria de novo depois de ver o log local do runner".

## 10.5 App: árvore de arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (hooks)/useFindBoardBacklogAudit.tsx          novo  GET + refetch
  (hooks)/useBoardBacklogAuditCrud.tsx          novo  createMutation
  (hooks)/useBoardCardCrud.tsx                  muda  toast com suspeitas + invalida backlogAudit
  (components)/BacklogAuditNotice.tsx           novo  aviso: suspeitas, estado, ação
  (components)/BacklogAuditConfirmDialog.tsx    novo  AlertDialog de confirmação
  (components)/BacklogAuditReportDialog.tsx     novo  Dialog com SpecMarkdown
  (components)/backlogAuditRefetch.ts           novo  15 s / 60 s / false
  (components)/backlogAuditStatusText.ts        novo  status + endReason → texto
  (pages)/[id]/BoardClient.tsx                  muda  renderiza o aviso abaixo de BoardSyncSkipped
apps/app/shared/lib/queryKeys.ts                muda  boards.backlogAudit(id)
```

Sem formulário: a confirmação não tem campo.

## 10.6 i18n

Em `boards.ts`, dentro de `board`:

```ts
syncSummaryWithSuspects:
    "Backlog sincronizado: {created} criados, {updated} atualizados, {orphaned} órfãos. {suspects} parecem entregues e não foram arquivadas.",
backlogAudit: {
    title: "{count} specs parecem entregues e não foram arquivadas",
    titleOne: "1 spec parece entregue e não foi arquivada",
    description:
        "O card chegou a Concluído pela PR mergeada, mas a spec continua no backlog com outro status. Enquanto ela não for arquivada, quem depende dela fica em Não prontas.",
    blocks: "bloqueia {cards}",
    blocksNone: "não bloqueia nenhum card",
    blocksMore: "e mais {count}",
    more: "E mais {count} specs.",
    action: "Auditar backlog",
    starting: "Enfileirando…",
    noPermission: "Só quem dispara etapas pode auditar o backlog.",
    noRunner: "Nenhum runner seu está online. A auditoria roda só no runner local.",
    noRunnerLink: "Registre ou inicie um runner",
    requestedBy: "Pedida por {login} em {date}.",
    status: {
        queued: "Auditoria na fila, esperando um runner.",
        running: "Auditoria rodando no seu runner.",
        prOpen: "A auditoria abriu a PR #{number}. Revise e faça o merge no GitHub, depois sincronize o backlog.",
        merged: "A PR #{number} foi mergeada. Sincronize o backlog para liberar os cards.",
        closed: "A PR #{number} foi fechada sem merge.",
        empty: "A última auditoria não encontrou nada para arquivar.",
        failed: "A última auditoria falhou.",
        failedRunnerOutdated: "A última auditoria falhou: seu runner é anterior à auditoria. Atualize o runner e tente de novo.",
        failedPullRequest: "A auditoria terminou, mas o board não conseguiu abrir a PR da branch {branch}.",
    },
    openPullRequest: "Abrir PR #{number}",
    report: "Ver relatório",
    reportTitle: "Relatório da auditoria",
    started: "Auditoria na fila.",
    confirm: {
        title: "Auditar o backlog?",
        description:
            "A auditoria roda {command} --sync no seu runner, com a sua assinatura do Claude, e leva alguns minutos. O que ela arquivar chega numa PR para você revisar e mergear.",
        confirm: "Auditar",
        cancel: "Cancelar",
    },
},
```

Em `apiErrors` (`translations/packages/shared/utils.ts`):

```ts
BACKLOG_AUDIT_ALREADY_ACTIVE:
    "Já existe uma auditoria do backlog na fila, rodando ou com PR aberta.",
BACKLOG_AUDIT_KIT_OUTDATED:
    "O comando /spec deste repositório ainda não sabe auditar pelo board. Atualize a seção de modo board dele com a do kit do agent-board.",
BACKLOG_AUDIT_NOT_FOUND: "Auditoria do backlog não encontrada.",
```

## 10.7 Texto da seção do `/spec` (kit e `.claude`)

Entra entre "Descoberta" e "Rascunho vindo de uma proposta", dentro dos marcadores `board-mode`:

```markdown
<!-- board-mode:backlog-audit -->
### Auditoria do backlog (`--sync --board <id>`)

- Se, tirado o `--board <id>`, sobrar só `--sync`, a execução é uma **auditoria completa** pedida pelo board:
  o `<id>` é o da auditoria, não de um card. Não chame `get_card`, `get_discovery`, `ask` nem `post_update`; a
  única ferramenta do board é `complete_stage` (`cardId: <id>`, `stage: "spec"`).
- O runner já deixou o worktree na branch da auditoria, criada a partir da base
  (`git rev-parse --abbrev-ref HEAD`). Não crie nem troque de branch.
- Siga a `spec-audit` do §1 ao §8. Nada de mover spec para `approved` ou `rejected`: o que precisa de
  decisão vai em "Precisam de decisão" no relatório. Não escreva fora de `specs/` e dos
  `docs/features/<slug>/spec.md` e `STATE.md` que o arquivamento toca.
- Spec que já saiu de `specs/features/` e está em `docs/features/<slug>/spec.md` com o mesmo `id` foi
  arquivada por outra branch: não mova de novo e só confira que "Entregues" tem uma linha dela.
- Antes do commit, traga a base (`git fetch origin <base>` e `git merge --no-edit origin/<base>`) e refaça a
  conferência acima. Conflito em `specs/BACKLOG.md` é trivial: resolva mantendo as duas mudanças.
- Com mudança, um commit `docs(specs): audit the backlog` e `git push -u origin <branch>`. Sem mudança, nem
  commit nem push.
- Termine com `complete_stage`: `success` com o relatório do §8 no `summary`, ou `failed` com o motivo. O
  board abre a PR da branch; não abra PR.
```

Na subseção "Descoberta" (`.claude/commands/spec.md:38`): "Se, tirado o `--board <id>`, não sobrar **nada**, a
execução é uma descoberta".

`.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md`, §1, depois do item da descoberta:

```markdown
- No `/spec`, `--board <id> --sync` é uma **auditoria do backlog**: não há `get_card`; a entrada é o worktree
  que o runner deixou na branch da auditoria, e a única ferramenta do board é `complete_stage`.
```

`.claude/skills/spec-audit/SKILL.md` §4.1, passo novo antes do 1:

```markdown
0. **Já arquivada por outra branch?** Se `specs/features/<id>.md` não existe e
   `docs/features/<slug>/spec.md` existe com o mesmo `id`, a spec já foi arquivada (o fechamento de uma
   branch ou outra auditoria chegou antes). Não mova nada; só garanta que "Entregues" tem uma linha dela,
   sem duplicar.
```

E o passo 3 passa a dizer "Se `docs/features/<slug>/spec.md` já existir **e** `specs/features/<id>.md` também,
PARE." No §9, a pré-condição "Se ela já estiver em `docs/features/<slug>/spec.md`" ganha a referência ao passo 0.

## 10.8 Documentação do board

- `docs/board/ARCHITECTURE.md`: linha da coleção `backlogAudit` depois de `discovery` (`:129`); na linha de
  `run`, `kind` com `audit` e `auditId`, `trigger` com `backlog_audit`; na linha de `board`, `backlogSync`
  com as suspeitas.
- `docs/board/CONTRACT.md`: a run de auditoria só tem `complete_stage`.
- `kit/README.md`: a auditoria precisa da seção nova do `/spec`; repositório importado antes atualiza a
  seção à mão até a `kit-updates`.

## 10.9 Ordem de implementação e commits

Um commit por pacote ou app, pulverizado por fatia:

1. `feat(kanban-contract): flag specs that look delivered and not archived` (`backlogAudit.ts` com a regra e testes)
2. `feat(kanban-contract): add the backlog audit run kind` (`RUN_KINDS`, `RUN_TRIGGERS`, branch, marcador)
3. `feat(sdk): backlog audit types and actions` (DTOs, `BoardBacklogSyncDTO`, action, `Client`)
4. `feat(api): list suspect specs on backlog sync` (rota de sync, `board.mapper`, testes)
5. `feat(api): queue a backlog audit with one per board` (coleção, mapper, repositório, `run.auditId`, rota, kit check, executor, testes)
6. `feat(api): open the backlog audit pull request when the run ends` (conclusão, agente, runner job, refresh, fake, testes)
7. `feat(runner): run backlog audits on their own branch` (job, sessão, hook, rótulos, testes)
8. `feat(app): warn about suspect specs on the board` (aviso só com suspeitas, toast)
9. `feat(app): trigger and follow the backlog audit` (hooks, confirmação, estados, relatório)
10. `feat(internationalization): backlog audit copy and error codes`
11. `docs(kit): teach /spec to audit the backlog in board mode` (`kit/commands/spec.md`, `kit/.claude/rules/board-mode.md`, `kit/README.md`)
12. `chore(claude): audit section in /spec, board-mode exception and idempotent archive` (`.claude/commands/spec.md`, `.claude/rules/board-mode.md`, `spec-audit`)
13. `docs(board): backlog audit collection and run kind`
14. `docs(features): backlog-sync-audit`

Os commits 8 a 10 dependem das chaves de i18n; o `/develop` pode escrever o i18n antes e commitar na ordem
acima, já que typecheck só roda no conjunto.

## 10.10 Env e config

Nenhuma variável nova. Nenhum índice novo no Firestore. `firestore.rules` sem mudança. Repositórios já
importados precisam da seção nova do `/spec` (o board avisa com `BACKLOG_AUDIT_KIT_OUTDATED`). Runners
precisam ser atualizados para relatar `audit`.

---

## Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| D1 | Coleção nova `backlogAudit` e run `kind: "audit"`, em vez de reaproveitar `discovery`. A descoberta tem fontes, foco, quantidade e propostas; misturar exigiria filtrar em listagem, busca, notificação e agente. O tipo de run novo também faz o runner antigo recusar a run pelo mecanismo de `kinds` que já existe. | `least_impact` |
| D2 | Spec suspeita = spec no índice com status diferente do `doneStatus` cujo card está em Concluído, não órfão, com `pullRequest.state === "merged"`. `blocking` são os cards com `dependency_pending` daquele slug. A regra fica no contrato e usa só o que o sync já lê. | `spec` |
| D3 | Trava: uma auditoria `queued`, `running` ou `pr_open` por board, checada na transação de criação (molde de `enqueueDiscovery`). | `spec` + `repo_pattern` |
| D4 | Branch `specs/backlog-audit-<AAAA-MM-DD>-<8 do id>`. A spec sugere só a data; com a data sozinha, uma segunda auditoria no mesmo dia (depois de a primeira fechar) acharia a branch antiga no remoto e o push seria recusado sem `--force`. A adoção de PR existente continua, para o `complete_stage` repetido. | `least_impact` |
| D5 | Quem dispara: `trigger`; o aviso aparece para `prioritize`. Hoje os dois são `operator`+. | `spec` |
| D6 | Sem executor local, nada é criado e o botão fica desabilitado com o motivo; a auditoria nunca vai para a nuvem, pelo mesmo caminho da descoberta (`chooseExecutorFor` sem `scope`). | `spec` + `repo_pattern` |
| D7 | A API abre a PR dentro do `complete_stage`, antes de fechar a run, e trata 422 sem PR existente como "nada a arquivar" (`finished` sem PR). | `least_impact` |
| D8 | O estado da PR é relido sob demanda (`GET` e `POST`, no máximo uma vez por minuto), sem mexer no webhook. | `least_impact` |
| D9 | Kit antigo: a API lê o comando de `specAuthoring` na base e procura `<!-- board-mode:backlog-audit -->`; sem ele, 422 `BACKLOG_AUDIT_KIT_OUTDATED`. | `spec` |
| D10 | A sessão da auditoria só tem `complete_stage`; o relatório é o `summary` em markdown no formato do §8 da `spec-audit`, sem schema estruturado. | `least_impact` |
| D11 | Push restrito pela allow list e pelo `push.default=simple`, mais o hook de branch protegida, igual às etapas de card. Sem regra nova no hook para "só a branch da auditoria". | `repo_pattern` |
| D12 | Idempotência do arquivamento no procedimento (passo 0 da `spec-audit` e texto da seção do kit) e merge da base antes do commit. O board não arquiva nada por conta própria. | `spec` |
| D13 | Falha ao abrir a PR deixa a auditoria `failed` com o código e solta a trava; não há botão de "abrir PR de novo". | `least_impact` |
| D14 | Sem notificação push, sem entrada na busca e na atividade do board, sem retry automático. | `least_impact` |
| D15 | A auditoria usa os ajustes de `specAuthoring` (comando, agente, modelo, esforço, runners) e `stageKey: "spec"`, então divide o limite de execuções da etapa de spec com os rascunhos e a descoberta. | `spec` |

---

## Perguntas em aberto

### (a) Produto, escopo ou nome visível

**P1. Onde fica a ação "Auditar backlog"?** (header: `Botão de auditoria`)
- **Só no aviso de suspeitas (recomendada).** O sync continua como está; a ação aparece quando há suspeita ou
  auditoria em curso. A auditoria gasta uma sessão inteira, e a maioria dos syncs não precisa dela.
- No aviso e sempre ao lado de "Sincronizar backlog", para auditar a pedido mesmo sem suspeita.
- Auditar a cada sync quando houver suspeita, sem botão separado.

**P2. A PR da auditoria abre pronta ou como rascunho?** (header: `PR pronta ou rascunho`)
- **Pronta para revisão (recomendada).** Não há etapa seguinte que tire o rascunho, e o merge já exige uma pessoa.
- Rascunho, como a PR de card deste board (`pullRequest.draft: true` no `board.yml`).
- Seguir o `pullRequest.draft` da etapa de PR do `board.yml`.

**P3. Card em Concluído libera quem depende dele?** (header: `Liberar pelo card`)
- **Não (recomendada).** O repositório continua sendo a fonte do backlog; o aviso mostra o problema e a
  auditoria corrige na fonte.
- Sim: card em Concluído com PR mergeada conta como entregue para `depends_on`, mesmo sem arquivamento.

### (b) Técnicas com recomendação aplicada

Estão em "Decisões tomadas sem você" (D1 a D15). Das seis perguntas da spec, três viraram decisão técnica: a
de executor (D6, já resolvida pelo próprio corte: "Sem executor, o sync continua"), a de concorrência e PR
duplicada (D3, D4, D7) e a de quem dispara (D5, já que `trigger` e `prioritize` exigem o mesmo papel hoje).

---

## Riscos que ficam

- **Custo por auditoria não medido.** A primeira execução real deve registrar turnos e duração no `AUDIT.md`
  do repositório (a spec pede isso).
- **Conflito no `BACKLOG.md`** entre a PR da auditoria e PRs de card é provável. Não há card para disparar
  `/resolve-conflicts`; quem mergeia resolve no GitHub ou fecha a PR e audita de novo.
- **Branch órfã** quando a abertura da PR falha ou o runner morre depois do push. O relatório cita a branch;
  apagar é manual.
- **Repositório alvo com `spec-audit` antiga:** a regra de idempotência também está no texto da seção do kit,
  então vale mesmo assim, mas o resto do procedimento segue a versão da skill que o repositório tiver.
