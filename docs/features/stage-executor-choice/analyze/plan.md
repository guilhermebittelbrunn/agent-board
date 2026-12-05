# Plano: escolher onde a etapa roda no disparo, no ciclo e na descoberta

> Spec de origem: [`specs/features/stage-executor-choice.md`](../../../../specs/features/stage-executor-choice.md), aprovada no
> board. Problema, evidência, corte de MVP, "Herança da escolha", "Decisões de 2026-12-04" e "Fora do corte" vêm de lá e
> não são rediscutidos aqui. Este plano responde o **como**.
>
> Plano feito em modo board, dentro de um ciclo, sem ninguém no teclado. As decisões que a spec deixou em aberto estão
> em "Decisões tomadas sem você", cada uma com a regra que a decidiu. A tarefa direta 22 do `BACKLOG.md` (achado A60)
> não foi feita antes desta spec e entra aqui como fatia 0.

## Etapa 1: análise

### 1. Contexto

O board escolhe o executor de cada etapa sozinho. `chooseStageExecutor`
(`packages/kanban-contract/src/credential.ts:70-97`) dá o runner local quando a etapa aceita `local` e há runner online,
depois o executor de teste no emulador, depois a nuvem quando a pessoa tem tarefa agendada para a etapa. A função não
recebe preferência. Quem mantém runner online nunca chega à nuvem, e a descoberta nem tem caminho para a nuvem.

A entrega dá a quem dispara três opções ("Automático", "Runner local", "Nuvem") no diálogo de disparo, no Novo ciclo e na
Nova descoberta. A run guarda o pedido separado do executor que de fato rodou, a fila respeita o pedido na promoção, e a
escolha passa adiante pela tabela de herança da spec.

**Corte de MVP**: o da spec, sem mudança. Quatro fatias numa branch só (`feat/stage-executor-choice`, nomeada pelo
board), cada uma entregável e testável sozinha:

| Fatia | O que entrega | Sinais de pronto da spec que fecha |
|-------|---------------|-----------------------------------|
| 0. A60 | Run local espera vaga quando os runners do dono estão online e cheios; a run pega tarde mantém o tempo da etapa | "Com todos os runners ocupados... sem terminar `no_runner`" |
| 1. Contrato | Tipo da escolha, regra de escolha com pedido explícito, opções por etapa, herança, plano do ciclo, campos novos nos schemas | (base das outras) |
| 2. Disparo avulso | Seletor no diálogo, `requestedExecutor` na run, promoção e herança, 409 novo, evento na linha do tempo, onde rodou na aba de execuções | Nuvem com runners online; Automático intacto; Runner local sem fallback; retentativa herda; 409 e viewer; linha do tempo |
| 3. Ciclo | Seletor e plano no Novo ciclo, plano gravado, vagas só com runner no plano, transições pelo plano, tela do ciclo | Os cinco sinais do ciclo |
| 4. Descoberta | Seletor na Nova descoberta, Automático com nuvem, fila lê tarefa da etapa `spec`, disparo para a nuvem com o id da descoberta | Os dois sinais da descoberta |

**Fora de escopo**: a lista "Fora do corte" da spec, inteira. Em particular: queda automática para a nuvem, seletor em
Nova spec, "Aceitar" e botões da PR, executor por etapa escolhido à mão no ciclo, mudar a escolha de ciclo em andamento,
ciclo agendado, escolher um runner específico, preferência gravada.

**Apps impactados**: `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization`.
`apps/runner` não muda: o runner continua pegando só run com `executor === "local"` (`runner-claim.ts:85`).

#### 1.1 Referências da spec conferidas no código (2026-12-05)

A maioria bate. As que andaram:

| Spec cita | Hoje |
|-----------|------|
| `orchestrator.ts:464-497` (resposta a pergunta) | `resumeAfterAnswer` em `orchestrator.ts:495-529`; o `triggerStage` sem `cycleId` em `:521-528` |
| `orchestrator.ts:521` / `:530` (`pumpBoard` / `executorsForRuns`) | `pumpBoard` em `:552`, chamada a `executorsForRuns` em `:561` |
| `decide.ts:759` (`pickPromotions`) | `:784`; `nextRunAfter` em `:594-605` |
| `run.repository.ts:606-618` (`finishOnCard` copia `triggeredBy`) | `finishOnCard` em `:509-580`, `applyCompletion` em `:583-660`, `by: run.triggeredBy` em `:615` |
| AUDIT A60: `orchestrator.ts:709` | `endRunsWithoutRunner` em `:733-756`, `findUnclaimed` chamado em `:740` |
| `boards.ts:838` (`waitingRunnerBusy`) | `:838-839` |

Conferidas sem mudança: `credential.ts:56-59` e `:70-97`; `executor-mode.ts:18-31`; `executor-choice.ts:24-37`, `:43-60`,
`:67-82`, `:92-149`, `:109-118`, `:134-137`; `cloud-config.ts:10-16`; `credentials/route.ts:15`; `run.mapper.ts:47` e
`:105`; `runs/route.ts:26-53` e `:64-67`; `run.schema.ts:20-22`; `sdk/.../run.ts:44`; `runner-claim.ts:21-29`, `:76-99`,
`:102-112`; `runner.ts:11` e `:26`; `runner.repository.ts:379`; `cardEvent.ts:17-40`; `TriggerStageDialog.tsx:32` e
`:221-230`; `cycle.ts` da API `:63-106`, `:176-184`, `:231`; `cycle.ts` do contrato `:43-60`; `discoveries/route.ts:25` e
`:44-48`; `discovery-start.ts:37-50`; `scheduledTask.ts:47-54`; `discovery.ts:69`.

#### 1.2 Achados no código que mudam o desenho

1. **A descoberta não tem retentativa.** `finishDiscovery` (`run.repository.ts:453-503`) fecha a descoberta como `done` ou
   `failed` e não cria run nova; `completeDiscoveryRun` (`orchestrator.ts:272-302`) só notifica e bombeia a fila. A linha
   "Retentativa da descoberta: herda" da tabela não tem onde acontecer hoje. O plano grava a escolha na descoberta e na
   run; se um dia houver retentativa, ela lê dali. Nenhum código novo para isso.
2. **A espera por vaga gasta o prazo da etapa.** O prazo nasce na promoção (`deadlineFor(startOf(run, now))`,
   `run.repository.ts:833-835`) e o `claim` usa esse prazo no token (`runner.repository.ts:419-425`) e no job do runner
   (`runner-job.ts:33`). Corrigir só o `findUnclaimed` faria uma run pega depois de 40 minutos de espera ter 5 minutos de
   etapa. A fatia 0 move o prazo no `claim`, como `deferForHold` já faz para a pausa de limite de uso
   (`runner-claim.ts:54-68`).
3. **O id da descoberta já viaja no campo `cardId` para o runner** (`runner-job.ts:17-18`: `cardId: isDiscovery ?
   run.discoveryId : run.cardId`, `slug: ""`). O disparo para a nuvem usa `toStageDispatch` (`decide.ts:855-878`), que
   manda `run.cardId`, vazio na descoberta (`discovery-start.ts:39`). É a única peça que falta para o prompt atual servir
   (ver 1.3).
4. **O app e a API já discordam sobre disponibilidade.** `cloudCredentialsEnabled` olha só a chave
   (`credentials/route.ts:15`) e `cloudSettings()` exige também `API_PUBLIC_URL` (`cloud-config.ts:12`); o app conta runner
   sem login do Claude como online (A53), e a API não (`isRunnerAvailable`, `runner-claim.ts:21-29`). Por isso as opções
   saem de um endpoint da API que aplica a mesma regra da escolha, e não de cálculo no app.

#### 1.3 A tarefa agendada da etapa `spec` serve a descoberta sem reescrever o prompt? **Sim**, com uma mudança no disparo

Como o disparo monta o texto: `createCloudExecutor.dispatch` (`cloud-executor.ts:89-153`) faz `POST` no `fireUrl` da
tarefa da pessoa para `stageKey` da run (`owner`, `:90-94`) com `{ text: buildScheduledTaskFireText(dispatch, …) }`
(`:123-128`). O texto é o JSON de `ScheduledTaskFireText` (`scheduledTask.ts:25-44`): `cardId`, `slug`, `stage`, `command`,
`branch`, `baseBranch`, `model`, `effort`, `cycleId`, mais `apiUrl` e `runToken`.

O que o prompt faz com isso (`SCHEDULED_TASK_PROMPT`, `scheduledTask.ts:47-54`), aplicado a uma run de descoberta
(`stage: "spec"`, `branch: "discovery/<id>"`, `run.repository.ts:419-424`; `command` do `specAuthoring`,
`discovery-start.ts:42`):

| Passo | Com o texto de hoje (`cardId: ""`) | Com `cardId = discoveryId` |
|-------|-----------------------------------|----------------------------|
| 1. `git fetch`; `origin/discovery/<id>` não existe → `git switch -c discovery/<id> origin/<baseBranch>` | branch local da base, sem push | igual |
| 2. Ferramentas por HTTP com `runToken` | igual | igual |
| 3. `.claude/commands/spec.md` com `"<slug> --board <cardId>"` | `/spec  --board ` **sem id**: o agente não tem o que passar a `get_discovery` | `/spec --board <discoveryId>` (slug vazio) |
| 4. Commit e push só na branch | descoberta não commita | igual |

Com o id no lugar, o resto já existe:

- `/spec` com `--board <id>` e sem slug é descoberta: "o `<id>` é o da descoberta... Chame `get_discovery` com
  `discoveryId: <id>`" (`.claude/commands/spec.md:36-40`; a regra geral está em `.claude/rules/board-mode.md` §1). A
  descoberta "não grava nada no repositório: nenhum commit, nenhum push" (`spec.md:41-42`), então o passo 4 do prompt não
  se aplica.
- A rota das ferramentas aceita a run da descoberta: `get_discovery` e `propose_spec` conferem `discoveryId ===
  run.discoveryId`, e `complete_stage` confere `cardId === run.discoveryId` (`discovery-tools.ts:40-52`). O teste
  `agentToolsRoutes.test.ts:1075` cobre `get_discovery` por HTTP.
- O token da run vale para qualquer run (`issueToken(runId)`, `cloud-executor.ts:109`).
- A tarefa da etapa `spec` pode ser cadastrada hoje (`stageRunnersOf` resolve `spec` para `specAuthoring`,
  `credential.ts:46-54`, e a rota de cadastro usa essa função, `credentials/scheduled-tasks/[stageKey]/route.ts:29`).

**Conclusão: sim.** O prompt cadastrado serve, desde que o texto do disparo leve o id da descoberta em `cardId` e `slug`
vazio, a mesma convenção que o runner local já usa (`runner-job.ts:17-18`, `apps/runner/src/session.ts:34-37`). Os campos
e a ordem do texto não mudam, então `SCHEDULED_TASK_FIRE_TEXT_VERSION` continua `1` e ninguém precisa recadastrar a
tarefa. O guia de Minhas credenciais não muda e a spec não precisa registrar troca de prompt.

Limite que fica: a pesquisa web da descoberta. No runner, `WebSearch`/`WebFetch` só entram quando `web` está nas fontes
(`runner-job.ts:36-38`); na nuvem, quem limita é a instrução do `/spec` ("Só use `WebSearch` e `WebFetch` se `web` estiver
nas fontes", `spec.md:45`). É uma barreira de instrução, não de permissão. Vai em Riscos.

### 2. Dados (Firestore)

Nenhuma coleção nova e nenhuma consulta nova; nenhum índice.

#### 2.1 Campos novos

| Coleção | Campo | Tipo | Default / leitura de doc antigo | Por quê |
|---------|-------|------|--------------------------------|---------|
| `run` | `requestedExecutor` | `"auto" \| "local" \| "cloud"` | `"auto"` (mapper) | O pedido, separado de `executor`, que diz quem rodou |
| `cycle` | `options.requestedExecutor` | idem | `"auto"` (mapper `toOptions`) | A escolha do ciclo |
| `cycle` | `executorPlan` | `{ stageKey, executor, fallback }[]` | `[]` (lido como tudo em Automático) | O plano fixado na criação |
| `discovery` | `requestedExecutor` | idem | `"auto"` | A escolha da descoberta |
| `cardEvent` | `requestedExecutor` | `"local" \| "cloud" \| null` | `null` | Detalhe do evento de disparo; `null` em Automático e em todo evento que não é disparo |

`cardEvent` segue a regra do mapper de ter todo campo em todo documento (`card-event.mapper.ts:35-62`), então o campo
entra em `cardEventDocument` com `null`.

#### 2.2 Consultas e leituras

- Abrir o diálogo, o Novo ciclo ou a Nova descoberta: 1 leitura dos runners da pessoa (`listByUser`) + 1 das credenciais
  dela no board (`listOwned`), esta só com a nuvem ligada (`cloudStagesOf`, `executor-choice.ts:24-37`). Uma vez por
  abertura, nunca no poll do board (`firestore-read-budget`).
- Promoção (`executorsForRuns`): continua 1 leitura de runners por pessoa com run na fila; a leitura das tarefas passa a
  acontecer também para quem tem run com `requestedExecutor: "cloud"` (mesmo com runner online) e para run de
  descoberta. Uma leitura a mais por pessoa nessa situação, por promoção.
- A60: `endRunsWithoutRunner` lê os runners do dono só quando alguma run passou da carência sem claim. Zero leitura no
  caso comum.
- Resposta a pergunta: 1 leitura da run anterior (`card.lastRun.id`) para saber o pedido e quem pediu.

#### 2.3 Dados existentes

Runs, ciclos e descobertas antigos leem `requestedExecutor: "auto"` e `executorPlan: []`. Nada a migrar.

### 3. Contrato

Tudo novo de escolha fica num arquivo novo, `packages/kanban-contract/src/executorChoice.ts`, para não disputar
`cycle.ts` com a `cycle-controls` (ver Riscos). Em `cycle.ts` entra só o campo do schema de opções.

- `REQUESTED_EXECUTORS = ["auto", "local", "cloud"]`, `RequestedExecutor`.
- `chooseStageExecutor` ganha `requested?: RequestedExecutor` e o motivo novo `choice_unavailable`.
- `stageExecutorOptions(...)`: as opções que uma etapa oferece a uma pessoa, derivadas da própria regra de escolha.
- `showsExecutorPicker(options)`: o seletor aparece só com Runner local **e** Nuvem possíveis.
- `inheritedExecutor(trigger, previous)` e `EXECUTOR_INHERITING_TRIGGERS = ["retry", "usage_limit"]`.
- `cycleStageKeys(config, until)` e `planCycleExecutors(...)`, com `CYCLE_EXECUTOR_FALLBACKS`.
- `cycleOptionsSchema.requestedExecutor` e `createDiscoverySchema.requestedExecutor`, ambos com `.default("auto")`.
- `StageDispatch.discoveryId` e `buildScheduledTaskFireText` mandando o id da descoberta em `cardId`.

SDK: `requestedExecutor?` em `TriggerStageRequest` e em `CreateDiscoveryRequest`; `requestedExecutor` em `RunDTO`,
`CardRunDTO`, `CycleOptionsDTO`, `DiscoveryDTO`; `executorPlan` em `CycleDTO`; `requestedExecutor` no evento `action`;
`BoardExecutorOptionsDTO` e a action `boardExecutorOptions.find(boardId)`.

Quem quebra: nenhum consumidor externo. Dentro do repo, os testes que constroem `RunRecord`, `CycleRecord`,
`DiscoveryRecord`, `CycleOptions` e eventos `action` à mão precisam do campo novo (os fixtures de
`apps/api/__tests__` e `apps/app/__tests__/cardEventFixtures.ts`).

### 4. API (`apps/api`)

#### 4.1 Rotas e guard

| Rota | Guard | Mudança |
|------|-------|---------|
| `POST /boards/[id]/cards/[slug]/runs` | `requireBoardApi("trigger")` (igual) | aceita `requestedExecutor`; recusa 409 nova; grava na run e no evento |
| `GET /boards/[id]/executor-options` (nova) | `requireBoardApi("trigger")` | opções de cada etapa, da etapa `spec` e da descoberta, para a pessoa |
| `POST /boards/[id]/cycles` | o de hoje | `options.requestedExecutor`; plano calculado e gravado; vagas só com runner no plano |
| `POST /boards/[id]/discoveries` | `requireBoardApi("trigger")` (igual) | aceita `requestedExecutor`; Automático passa a contar a tarefa da etapa `spec` |
| `POST /boards/[id]/cards/[slug]/answers` | o de hoje | `resumeAfterAnswer` aplica a herança |

O endpoint de opções usa `trigger` porque só serve a quem pode disparar; o `viewer` nunca abre o diálogo. Os dados são da
própria pessoa (`ctx.profile.id`): ninguém lê as opções de outro membro.

#### 4.2 Validação na borda

`triggerStageSchema` ganha `requestedExecutor: z.enum(REQUESTED_EXECUTORS).default("auto")`. Ciclo e descoberta validam
com os schemas do contrato (`createCycleInputSchema`, `createDiscoverySchema`), que ganham o mesmo campo com default.
Valor fora do enum: `VALIDATION_FAILED` 400, como hoje.

#### 4.3 Persistência

- `RunRecord.requestedExecutor`; `NewRun` inclui o campo; `newRunFor` recebe e repassa.
- `applyCompletion` decide o pedido da run seguinte: dentro do ciclo, pelo plano; fora, por `inheritedExecutor`.
- `CycleRecord.executorPlan`; `NewCycle` inclui o campo (o `createOnBoard` espalha `...cycle`,
  `cycle.repository.ts:151-152`).
- `DiscoveryRecord.requestedExecutor`; `startDiscovery` grava na descoberta e na run.
- `claimNext` move o prazo da run na entrega (fatia 0).

#### 4.4 Erros

| `error.code` | Status | Quando | Novo? |
|--------------|--------|--------|-------|
| `RUN_EXECUTOR_CHOICE_UNAVAILABLE` | 409 | Runner local ou Nuvem pedido e o executor não serve àquela pessoa naquela etapa (disparo, ciclo, descoberta) | sim |
| `RUN_NO_CREDENTIAL_FOR_STAGE` | 409 | Automático, etapa sem executor possível | não |
| `RUN_EXECUTOR_UNAVAILABLE` | 503 | Automático, sem executor agora | não |
| `CYCLE_RUNNERS_UNAVAILABLE` | 409 | Duas specs, plano com etapa em runner, menos de duas vagas online | não (regra muda) |
| `VALIDATION_FAILED` | 400 | `requestedExecutor` fora do enum | não |

`apiErrors.RUN_EXECUTOR_CHOICE_UNAVAILABLE` entra em `translations/packages/shared/utils.ts`; o teste
`apiErrorCodesTranslated.test.ts` cobra.

Na promoção, o pedido que deixou de servir termina a run com o motivo de hoje: Runner local → `no_runner` (reexecutável,
a retentativa herda Runner local); Nuvem → `no_credential` (não reexecutável, `run.ts:58-75`).

### 5. Front-end (`apps/app`)

#### 5.1 Rotas

Nenhuma rota nova. Telas tocadas: diálogo de disparo (quadro e detalhe do card), aba Execuções e linha do tempo do card,
Novo ciclo, detalhe do ciclo, Nova descoberta, detalhe da descoberta.

#### 5.2 Dados

- `queryKeys.boards.executorOptions(id)` em `apps/app/shared/lib/queryKeys.ts`.
- Hook `useFindBoardExecutorOptions(boardId, { enabled })` + `findBoardExecutorOptions` no mesmo arquivo,
  `boards/(hooks)/useFindBoardExecutorOptions.tsx`. `enabled` = diálogo ou formulário aberto; `staleTime: 0`, sem
  `refetchInterval`. Depois do 409 novo, `invalidateQueries` dessa chave.
- `triggerMutation` (`useBoardCardCrud.tsx:154-178`) passa `requestedExecutor` ao `apiClient.boardCard.trigger`.

#### 5.3 Formulários e listas

| Tela | Campo | Componente |
|------|-------|------------|
| `TriggerStageDialog` (não tem formulário hoje) | escolha | `RadioGroupInput` do design system, com estado local; `RadioOption.description` para o aviso de vaga |
| `NewCycleClient` | `requestedExecutor` | `HookFormRadioGroup` (o formulário já usa três, `NewCycleClient.tsx:99`, `:263`, `:271`) |
| `NewDiscoveryForm` | `requestedExecutor` | `HookFormRadioGroup` |

Quando `showsExecutorPicker` é falso, o seletor some e fica o texto de hoje (`TriggerStageDialog.tsx:221-230`; na
descoberta, `RunsOnLine`, `NewDiscoveryForm.tsx:38-70`).

Estados de cada tela:

- **Diálogo · a etapa disparada · estados: carregando (opções lendo: seletor em skeleton de uma linha e confirmar
  habilitado em Automático), vazio (só um executor: sem seletor, texto de hoje), erro (falha ao ler opções: sem seletor,
  dispara em Automático), cheio (três opções, Runner local com aviso quando ocupado).** Componentes: `Dialog`,
  `RadioGroupInput`, `Skeleton`.
- **Novo ciclo · a escolha e o plano por etapa · estados: carregando, vazio (sem seletor; plano oculto em Automático),
  erro (sem seletor, cria em Automático), cheio (seletor + lista "onde cada etapa roda" com o motivo das que caem para
  Automático).** Componentes: `HookFormRadioGroup`, lista simples com `Badge`.
- **Detalhe do ciclo · a escolha e o plano · estados: ciclo antigo sem plano (mostra Automático, sem lista), plano todo
  em Automático (só a linha da escolha), cheio (linha da escolha + lista por etapa).**
- **Nova descoberta · onde a descoberta roda · mesmos quatro estados do diálogo.** O bloqueio de hoje para a nuvem
  (`runsDiscoveries`, `NewDiscoveryForm.tsx:35-36`) passa a ler as opções da descoberta.
- **Aba Execuções · onde cada run rodou:** `cloud` → "Nuvem", `fake` → "Executor de teste", `local` → o rótulo do runner de
  hoje (`cardRunLabels.ts:50-61`).
- **Linha do tempo · evento de disparo:** com `requestedExecutor` `local`/`cloud`, frase com o executor; com `null`, a de
  hoje (`CardEventItem.tsx:89-99`).

Tratamento da recusa no diálogo: `confirmTrigger` (`StageRunDialogs.tsx:109-131`) hoje fecha em qualquer erro. Com
`apiErrorCodeOf(error) === "RUN_EXECUTOR_CHOICE_UNAVAILABLE"` (`apps/app/shared/lib/apiErrorCode.ts`), o diálogo continua
aberto, volta a escolha para Automático e relê as opções; o toast genérico do `rollback` (`useBoardCardCrud.tsx:62-82`)
continua mostrando o texto de `apiErrors`. Os outros erros fecham como hoje.

Direção visual: a da [`design-overhaul`](../../design-overhaul/spec.md), sem troca de tema, paleta, fonte ou acento. O
seletor é a lista vertical de `RadioGroupInput` que o Novo ciclo já usa. Não houve busca de referência visual da Uizze
(MCP opcional, não usado). Não há motion nova: o seletor herda a transição do `Dialog`, então a auditoria de animação
não se aplica.

#### 5.4 i18n e a11y

O `RadioGroupInput` já liga rótulo e descrição; o aviso de vaga vai na `description` da opção, lido pelo leitor de tela
junto com ela. A recusa mantém o foco no diálogo (não fecha). Chaves na seção 10.6.

### 6. Autorização e segurança

- Guard e papel do disparo não mudam (`requireBoardApi("trigger")`, `canTriggerStages`, `roles.ts:47-49`); o `viewer`
  recebe a recusa de papel de hoje antes de qualquer leitura de opção.
- A escolha só alterna entre credenciais **de quem disparou** (`docs/board/ACCESS.md`, "Com que credencial a execução
  roda"): o runner continua pegando só run do próprio dono (`runner-claim.ts:87`) e a nuvem abre só a tarefa do
  `triggeredBy` (`cloud-executor.ts:90-94`). Resposta de outra pessoa volta para Automático porque a credencial muda.
- O endpoint de opções devolve só booleanos e estados; nenhum `fireUrl`, token ou nome de tarefa sai da API (regra 15).
- O texto do disparo para a nuvem continua com os mesmos campos; nenhum conteúdo de descoberta (contexto, foco) viaja
  nele (regra 16): a sessão lê por `get_discovery`.

### 7. Testes (Vitest)

Todos no nível mais barato. Só um toca infra, e diz por quê.

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| contrato | `packages/kanban-contract/__tests__/executorChoice.test.ts` (novo) | `chooseStageExecutor` com `requested`: local com runner → `local`; local sem runner → `choice_unavailable` (nunca `cloud`); cloud com runner online e tarefa → `cloud`; cloud sem tarefa → `choice_unavailable`; emulado serve qualquer pedido com `fake`; `auto` igual a hoje. `stageExecutorOptions` (`busy`, etapa só `local`, emulado). `showsExecutorPicker`. `inheritedExecutor` para cada gatilho da tabela. `cycleStageKeys` para `testing` e `pull_request`. `planCycleExecutors` com Testando `[local]` em Nuvem, sem tarefa, Runner local em etapa só `cloud` |
| contrato | `cycle.test.ts`, `discovery.test.ts` | default `"auto"` nos schemas; valor inválido recusado |
| contrato | `scheduledTask.test.ts` | descoberta manda `cardId = discoveryId`, `slug: ""`; card igual a hoje; `v` continua 1 |
| api, pura | `runnerClaim.test.ts` | `findUnclaimed` poupa run com runners do dono online, saudáveis, que conhecem o tipo e estão cheios; não poupa runner offline, sem login, de outro tipo ou com vaga; `claimDeadline` preserva o tempo da etapa |
| api, transação mockada | `runnerClaimTransaction.test.ts` | `claimNext` grava `deadlineAt` e `tokenExpiresAt` movidos e devolve a run com o prazo novo |
| api, mock do repo | `orchestratorTick.test.ts` | `tick` não encerra run esperando vaga e encerra quando o runner some |
| api | `executorChoice.test.ts` | `executorsForRuns` respeita o pedido; lê tarefas de quem pediu Nuvem com runner online; lê tarefa para run de descoberta; `executorOptionsFor` monta etapas, `spec` e descoberta com uma leitura de cada |
| api, rota com `vi.mock` | `cardRunsRoutes.test.ts` | 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE` para pedido que não serve; 400 para valor fora do enum; `viewer` 403; `triggerStage` recebe o pedido; `recordCardAction` recebe o detalhe só em local/cloud |
| api, rota | `boardExecutorOptionsRoute.test.ts` (novo) | forma da resposta, papel, nada de credencial no corpo |
| api | `orchestratorDecide.test.ts` ou teste novo de `nextRequestedExecutor` | herança no `applyCompletion`: `retry`/`usage_limit` herdam, `transition` e `pr_comment` voltam para Automático, dentro do ciclo segue o plano |
| api | `orchestratorResumeAfterAnswer.test.ts` | quem pediu responde → herda; outra pessoa → Automático; card que saiu do ciclo respondido por quem iniciou → executor do plano |
| api | `orchestratorRetry.test.ts` / pump | `pumpBoard` termina `no_runner` (local) e `no_credential` (cloud) quando o pedido sumiu |
| api, rota | `boardCyclesRoutes.test.ts` | plano gravado; Nuvem sem etapa em nuvem → 409 novo; duas specs com plano todo na nuvem e sem runner → criado; plano com etapa em runner e uma vaga → `CYCLE_RUNNERS_UNAVAILABLE` |
| api | `cycleMapper.test.ts`, `discoveryMapper.test.ts`, mapper de run | default de doc antigo; DTO com os campos |
| api, rota | `discoveryRoute.test.ts` | Automático sem runner e com tarefa `spec` → criado; Nuvem sem tarefa → 409 novo; escolha gravada |
| app, componente | `triggerStageDialog.test.tsx` | seletor só com as duas opções; aviso de vaga; some com um executor; 409 mantém aberto e relê |
| app | `newCycleClient.test.tsx`, `newCycleSchema.test.ts` | seletor, lista do plano com motivo, aviso de vagas só com runner no plano, pedido enviado |
| app | `newDiscoveryForm.test.tsx` | seletor; Nuvem possível habilita o envio sem runner |
| app | `cardRunLabels.test.ts`, `cardEventItemAction.test.tsx`, `cycleDetailClient.test.tsx` | "Nuvem" na aba; frase do evento com executor; escolha e plano no detalhe |

Teste com emulador: estender um caso de `runnerClaim.emulator.test.ts` para a run que espera vaga e é pega depois da
carência. Prova o que o mock não prova: a consulta real do `claim` (`runner.repository.ts:386-393`) junto com o prazo
movido dentro da transação do Firestore. Os demais ficam no unitário.

### 8. O que o `/test` vai percorrer

Ambiente: emulador + `pnpm seed` + `pnpm dev`, um runner local registrado contra o emulador para o caso "ocupado", tema
claro e escuro, 375 px e desktop.

| Fluxo | Como produzir o estado |
|-------|------------------------|
| Diálogo com seletor (arrasto, "Rodar de novo", "Aprovar e seguir") | no emulador, o executor de teste serve qualquer pedido, então as duas opções aparecem; conferir Automático marcado nos três |
| Aviso de vaga | runner com `--slots 1` rodando uma etapa longa; abrir o diálogo de outra etapa |
| Recusa 409 | abrir o diálogo, parar o runner, escolher Runner local (fora do emulador) ou chamar a API direto com `requestedExecutor: "cloud"` numa etapa `runners: [local]` |
| Linha do tempo | disparar em Runner local e em Nuvem; ler o evento |
| Aba Execuções | run com executor de teste e, se houver nuvem configurada, uma em nuvem |
| Novo ciclo com plano | `board.yml` do seed com uma etapa `runners: [local]`; escolher Nuvem e ler a lista |
| Detalhe do ciclo | abrir o ciclo criado acima |
| Nova descoberta com seletor | sem runner online, conferir que o envio fica habilitado quando há opção |
| A60 | runner `--slots 1` ocupado por mais de 4 minutos com outra run promovida: a run espera e começa quando a vaga abre |

O disparo real para a nuvem (sinais 1, 4 e os da descoberta em nuvem) depende da tarefa agendada em produção; sem ela, o
`/test` registra como não medido e manda para `docs/PRE-PRODUCTION.md`.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Run local espera vaga com os runners ocupados (A60)**
  Com todos os runners online e saudáveis do dono cheios e conhecendo o tipo da run, uma run local promovida não termina
  `no_runner` depois de `RUNNER_CLAIM_GRACE_MS`. Ela começa quando uma vaga abre, e o prazo da etapa conta a partir do
  `claim`. Com o runner offline, sem login do Claude ou com outro tipo, a run termina `no_runner` aos 4 minutos, como
  hoje. Se a espera passar do `stageTimeoutMinutes`, a run termina `timeout` e a retentativa segue a regra de hoje.

- [ ] **Diálogo oferece só o que a etapa aceita e a pessoa tem**
  Em arrasto, "Rodar de novo" e "Aprovar e seguir", o diálogo mostra Automático, Runner local e Nuvem, com Automático
  marcado, quando os dois executores servem. Runner local exige runner online e pronto; Nuvem exige tarefa agendada da
  pessoa para a etapa e `cloudSettings()` ligado. Com um executor só, o seletor some e fica a frase de hoje. Com todos os
  runners ocupados, Runner local avisa que a etapa espera vaga. As opções vêm do endpoint da API, lidas ao abrir.

- [ ] **Recusa da escolha com código próprio**
  Pedido de Runner local ou Nuvem que não serve recebe 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`, o mesmo para os dois. O
  diálogo continua aberto, volta para Automático e relê as opções; no arrasto o card volta à coluna de origem até a
  nova confirmação. Em Automático as recusas continuam `RUN_NO_CREDENTIAL_FOR_STAGE` (409) e `RUN_EXECUTOR_UNAVAILABLE`
  (503). Um `viewer` recebe a recusa de papel de hoje antes de qualquer checagem.

- [ ] **Nuvem com runners online vai para a nuvem**
  Com runners online e a tarefa agendada da etapa cadastrada, escolher Nuvem grava `requestedExecutor: "cloud"`, a
  promoção dá `executor: "cloud"`, a run recebe a URL da sessão e nenhum runner a pega. Em Automático, com runner
  online, a etapa vai para o runner como hoje.

- [ ] **Escolha explícita nunca troca de executor sozinha**
  Com Runner local escolhido e os runners desligados antes da promoção ou do claim, a run termina `no_runner`, a
  retentativa nasce com `requestedExecutor: "local"` e nada vai para a nuvem. Com Nuvem escolhida e a tarefa apagada
  antes da promoção, a run termina `no_credential`. No emulador, o executor de teste serve qualquer pedido sem executor
  real.

- [ ] **Herança da escolha no disparo avulso**
  `retry` e `usage_limit` herdam o pedido da run anterior; "Rodar agora" não cria run. `transition` (etapa seguinte e
  retrabalho), `pr_comment`, `pr_conflict` e `pr_checks` nascem em Automático. "Rodar de novo" passa pelo diálogo, sempre
  em Automático. A resposta a pergunta herda quando quem responde é quem disparou a run que perguntou; de outra pessoa,
  Automático.

- [ ] **Linha do tempo e aba de execuções**
  O evento de disparo com escolha explícita mostra o executor ("disparou a etapa na nuvem"); em Automático, a frase de
  hoje. A aba Execuções mostra "Nuvem" para run na nuvem, "Executor de teste" para o executor de teste e o runner para
  run local. Runs antigas aparecem como hoje.

- [ ] **Novo ciclo com escolha e plano**
  O Novo ciclo ganha o seletor com Automático marcado, sob a mesma regra de visibilidade do diálogo. Runner local aparece
  com runner online e pronto; Nuvem com pelo menos uma etapa do ciclo que aceite `cloud` e tenha tarefa da pessoa. Antes
  de confirmar, a lista mostra onde cada etapa roda e por que uma etapa cai para Automático (etapa não aceita o executor;
  sem tarefa agendada). A API calcula o mesmo plano, grava no ciclo e recusa com 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE` a
  escolha que não serve.

- [ ] **Ciclo segue o plano gravado**
  A primeira etapa, as transições, o retrabalho e a retentativa de um card no ciclo nascem com o executor do plano para
  aquela etapa. O ciclo na fila usa o plano gravado na criação. Se o executor some no meio, a run termina com o motivo de
  hoje, a retentativa fica no mesmo executor e o `onFailure` decide. Card que sai do ciclo por pergunta, respondido por
  quem iniciou o ciclo, roda de novo no executor do plano; a etapa seguinte vai em Automático.

- [ ] **Vagas só quando o plano usa runner**
  Com duas specs, o ciclo só exige duas vagas online (`CYCLE_RUNNERS_UNAVAILABLE`) quando alguma etapa do plano não é
  Nuvem. Ciclo em Nuvem com duas specs, plano todo na nuvem e nenhum runner online é criado. No emulador, a checagem de
  vagas continua pulada.

- [ ] **Tela do ciclo mostra escolha e plano**
  O detalhe do ciclo mostra a escolha e, quando ela não é Automático, a lista por etapa com o motivo de cada queda.
  Ciclo criado antes desta entrega aparece em Automático, sem lista.

- [ ] **Descoberta com escolha e caminho para a nuvem**
  A Nova descoberta mostra o seletor com as opções que `specAuthoring.runners` aceita e a pessoa tem: Runner local com
  runner online que conheça o tipo `discovery`; Nuvem com tarefa da etapa `spec` e a nuvem ligada. Em Automático, sem
  runner online e com a tarefa, a descoberta roda na nuvem em vez de ser recusada. O disparo para a nuvem manda o id da
  descoberta em `cardId` e `slug` vazio, e a tarefa já cadastrada roda `/spec --board <id>` sem mudança de prompt. A
  escolha fica gravada na descoberta e na run, e o detalhe da descoberta a mostra.

### 10. Blueprint técnico

Ver Etapa 2.

## Etapa 2: blueprint técnico

### 10.0 Fatia 0: A60

`apps/api/(shared)/lib/runner/runner-claim.ts`:

```ts
/** Every available runner of the person that knows `kind` is running as many stages as it has slots. */
export function runnersAllBusy(
    runners: Pick<RunnerRecord, "lastSeenAt" | "deletedAt" | "health" | "kinds" | "currentRunIds" | "slots">[],
    kind: RunKind,
    now: Date
): boolean {
    const capable = runners.filter(
        (runner) => isRunnerAvailable(runner, now) && runner.kinds.includes(kind)
    );
    return capable.length > 0 && capable.every((runner) => runner.currentRunIds.length >= runner.slots);
}

/**
 * Local runs nobody claimed in time. A run whose owner's runners are all online and full waits for
 * a slot instead: the claim hands it over when one of them finishes.
 */
export function findUnclaimed(
    runs: RunRecord[],
    now: Date,
    waitsForSlot: (run: RunRecord) => boolean = () => false
): RunRecord[] {
    return runs.filter(
        (run) =>
            /* condições de hoje */ &&
            !waitsForSlot(run)
    );
}

/** A run claimed after waiting keeps its whole stage time, counted from the claim. */
export function claimDeadline(
    run: Pick<RunRecord, "startedAt" | "notBefore" | "deadlineAt">,
    now: Date
): Date | null {
    if (run.deadlineAt === null) {
        return null;
    }
    const waitsFrom = waitsUntil(run);
    return new Date(Date.parse(run.deadlineAt) + Math.max(0, now.getTime() - waitsFrom));
}
```

`orchestrator.ts` (`endRunsWithoutRunner`, `:733-756`):

```diff
-    const orphaned = [
-        ...findUnclaimed(runs, now).map(...)
+    const late = findUnclaimed(runs, now);
+    const busy = await ownersWaitingForSlot(late, now); // listByUser só dos donos de `late`
+    const orphaned = [
+        ...findUnclaimed(late, now, (run) => busy.has(`${run.triggeredBy.userId}:${run.kind}`)).map(...)
```

`ownersWaitingForSlot` lê `runnerRepository.listByUser` uma vez por dono distinto e devolve as chaves `userId:kind` em que
`runnersAllBusy` é verdadeiro. Com `late` vazio, nenhuma leitura.

`runner.repository.ts` (`claimNext`, `:419-454`):

```diff
+                const deadlineAt = claimDeadline(run, now) ?? new Date(run.deadlineAt);
                 transaction.update(this.runRef(run.id), {
                     runnerId: stored.id,
                     runnerName: stored.name,
                     claimedAt: now,
                     tokenHash,
-                    tokenExpiresAt: new Date(run.deadlineAt),
+                    tokenExpiresAt: deadlineAt,
+                    deadlineAt,
                     updatedAt: now,
                 });
 ...
                 return {
-                    run: { ...run, runnerId: stored.id, claimedAt: now.toISOString() },
+                    run: { ...run, runnerId: stored.id, claimedAt: now.toISOString(), deadlineAt: deadlineAt.toISOString() },
```

O `pickClaimable` continua exigindo prazo no futuro (`runner-claim.ts:90-91`), coerente com `findExpired`: a espera tem
teto no `stageTimeoutMinutes` (45 min por padrão, `boardConfig.ts:12`), depois `timeout`, que é reexecutável.

### 10.1 Fatia 1: contrato (`packages/kanban-contract`)

`src/executorChoice.ts` (novo, exportado no barrel `src/index.ts`):

```ts
export const REQUESTED_EXECUTORS = ["auto", "local", "cloud"] as const;
export type RequestedExecutor = (typeof REQUESTED_EXECUTORS)[number];
export const requestedExecutorSchema = z.enum(REQUESTED_EXECUTORS);

export type LocalOptionState = "ready" | "busy";
/** What one stage offers one person now; `null` hides the option. */
export type StageExecutorOptions = { local: LocalOptionState | null; cloud: boolean };

export function stageExecutorOptions(input: {
    stageRunners: readonly RunnerKind[];
    hasOnlineRunner: boolean;
    runnersBusy: boolean;
    hasCloudTask: boolean;
    emulated: boolean;
}): StageExecutorOptions {
    const serves = (requested: RequestedExecutor) =>
        chooseStageExecutor({ ...input, requested }).ok;
    const local = serves("local") ? (input.hasOnlineRunner && input.runnersBusy ? "busy" : "ready") : null;
    return { local, cloud: serves("cloud") };
}

export const showsExecutorPicker = (options: StageExecutorOptions): boolean =>
    options.local !== null && options.cloud;

/** The triggers that go on the same stage for the same person: they keep the choice. */
export const EXECUTOR_INHERITING_TRIGGERS: readonly RunTrigger[] = ["retry", "usage_limit"];

export function inheritedExecutor(trigger: RunTrigger, previous: RequestedExecutor): RequestedExecutor {
    return EXECUTOR_INHERITING_TRIGGERS.includes(trigger) ? previous : "auto";
}

export const CYCLE_EXECUTOR_FALLBACKS = ["stage_not_accepted", "no_cloud_task"] as const;
export type CycleExecutorFallback = (typeof CYCLE_EXECUTOR_FALLBACKS)[number];
export type CycleExecutorPlanEntry = {
    stageKey: string;
    executor: RequestedExecutor;
    /** Why a stage runs in automatic mode although the cycle asked for another executor. */
    fallback: CycleExecutorFallback | null;
};

/** The stages a cycle can run: from the first one up to where it holds the card. */
export function cycleStageKeys(config: Pick<BoardConfig, "stages">, until: CycleUntil): string[] { … }

export function planCycleExecutors(input: {
    stages: { key: string; runners: readonly RunnerKind[] }[];
    requested: RequestedExecutor;
    hasCloudTask: (stageKey: string) => boolean;
}): CycleExecutorPlanEntry[] { … }

/** The executor a cycle run asks for; a stage missing from the plan runs in automatic mode. */
export const plannedExecutor = (plan: readonly CycleExecutorPlanEntry[], stageKey: string): RequestedExecutor =>
    plan.find((entry) => entry.stageKey === stageKey)?.executor ?? "auto";
```

Regra de `planCycleExecutors`: com `auto`, toda etapa `auto` e `fallback: null`. Com `local`: etapa que não aceita `local`
→ `auto` + `stage_not_accepted`. Com `cloud`: etapa que não aceita `cloud` → `auto` + `stage_not_accepted`; aceita mas sem
tarefa → `auto` + `no_cloud_task`.

`src/credential.ts`:

```diff
 export type StageExecutorRefusal =
     | "no_executor"
     | "stage_not_served"
-    | "runner_outdated";
+    | "runner_outdated"
+    | "choice_unavailable";

 export function chooseStageExecutor(input: {
     …
+    /** `local` or `cloud` accepts only that executor, or the fake one against the emulator. */
+    requested?: RequestedExecutor;
 }): StageExecutorChoice {
+    const requested = input.requested ?? "auto";
+    if (requested !== "auto") {
+        const accepts = input.stageRunners.includes(requested);
+        const available = requested === "local" ? input.hasOnlineRunner : Boolean(input.hasCloudTask);
+        if (accepts && available) return { ok: true, executor: requested };
+        if (accepts && input.emulated) return { ok: true, executor: "fake" };
+        return { ok: false, refusal: "choice_unavailable" };
+    }
     /* ramo automático de hoje, sem mudança */
```

`src/cycle.ts` (só isto):

```diff
 export const cycleOptionsSchema = z.object({
     until: z.enum(CYCLE_UNTIL),
     concurrency: z.union([z.literal(1), z.literal(2)]),
     onFailure: z.enum(CYCLE_ON_FAILURE),
+    requestedExecutor: requestedExecutorSchema.default("auto"),
 });
```

`src/discovery.ts`: `createDiscoverySchema` ganha `requestedExecutor: requestedExecutorSchema.default("auto")`.

`src/cardEvent.ts`: nada no enum; o detalhe é campo do documento.

`src/run.ts` (`StageDispatch`) ganha `discoveryId: string | null`. `src/scheduledTask.ts`:

```diff
-        cardId: dispatch.cardId,
-        slug: dispatch.slug,
+        cardId: dispatch.kind === "discovery" ? (dispatch.discoveryId ?? "") : dispatch.cardId,
+        slug: dispatch.kind === "discovery" ? "" : dispatch.slug,
```

A conversão poderia morar em `toStageDispatch`, mas o executor de teste usa `cardId` da dispatch para escrever a nota
(`fake-executor.ts:160-164`); manter a conversão no texto da nuvem limita o efeito a quem precisa dela.

### 10.2 Fatia 2: disparo avulso

**SDK** (`packages/sdk/src/types/board/run.ts`):

```ts
export type TriggerStageRequest = { stageKey: string; requestedExecutor?: RequestedExecutor };
// RunDTO e CardRunDTO ganham:
    /** What the person who triggered asked for; `executor` says who ran it. */
    requestedExecutor: RequestedExecutor;
```

`packages/sdk/src/types/board/executorOptions.ts` (novo):

```ts
export type BoardExecutorOptionsDTO = {
    /** Every stage of `board.yml` plus `spec`, as the trigger dialog asks about them. */
    stages: Record<string, StageExecutorOptions>;
    /** The spec stage for a discovery, which needs a runner that knows discovery runs. */
    discovery: StageExecutorOptions;
};
```

`packages/sdk/src/actions/boardExecutorOptions/action.ts`: `find(boardId): Promise<BoardExecutorOptionsDTO>` →
`GET /boards/{boardId}/executor-options`; registrada no `Client` (`src/client/index.ts`). `cardEvent.ts` do SDK:

```diff
-    | (CardEventBase & { type: "action"; action: CardAction });
+    | (CardEventBase & {
+          type: "action";
+          action: CardAction;
+          /** The executor the person asked for when triggering; `null` in automatic mode and on other actions. */
+          requestedExecutor: Exclude<RequestedExecutor, "auto"> | null;
+      });
```

**API**

`executor-mode.ts`: `chooseStageExecutorMode` repassa `requested`.

`executor-choice.ts`:

```diff
 export async function chooseExecutorFor(
     userId: string,
     now = new Date(),
     stage?: StageRunners,
-    scope?: CloudScope
+    scope?: CloudScope,
+    requested: RequestedExecutor = "auto"
 ): Promise<StageExecutorChoice> {
     const online = await hasOnlineRunner(userId, now);
     const localServes = online && (stage?.runners.includes("local") ?? true);
+    const readsCloud = requested === "cloud" || (requested === "auto" && !localServes);
     const hasCloudTask =
-        scope !== undefined && !localServes
+        scope !== undefined && readsCloud
             ? (await cloudStagesOf(scope.boardId, userId)).has(scope.stageKey)
             : false;
-    return chooseStageExecutorMode({ hasOnlineRunner: online, hasCloudTask, stageRunners: stage?.runners });
+    return chooseStageExecutorMode({ hasOnlineRunner: online, hasCloudTask, stageRunners: stage?.runners, requested });
 }

+/** The options of every stage, the spec stage and a discovery for one person: one read of runners, one of tasks. */
+export async function executorOptionsFor(
+    userId: string,
+    board: { id: string; config: Pick<BoardConfig, "stages" | "specAuthoring"> },
+    now: Date
+): Promise<BoardExecutorOptionsDTO> { … }

 export async function executorsForRuns(
-    runs: Pick<RunRecord, "id" | "kind" | "stageKey" | "triggeredBy">[],
+    runs: Pick<RunRecord, "id" | "kind" | "stageKey" | "triggeredBy" | "requestedExecutor">[],
     …
     const needsCloud = (userId: string): boolean =>
         runs.some(
             (run) =>
                 run.triggeredBy.userId === userId &&
-                run.kind === "card" &&
-                !(onlineByUser.get(userId) ?? []).some((runner) => runner.kinds.includes(run.kind))
+                (run.requestedExecutor === "cloud" ||
+                    (run.requestedExecutor === "auto" &&
+                        !(onlineByUser.get(userId) ?? []).some((runner) => runner.kinds.includes(run.kind))))
         );
 …
-            const hasCloudTask = run.kind === "card" && (cloudByUser.get(...)?.has(run.stageKey) ?? false);
+            const hasCloudTask = cloudByUser.get(run.triggeredBy.userId)?.has(run.stageKey) ?? false;
             return [run.id, chooseStageExecutorMode({ …, requested: run.requestedExecutor })];
```

Em `executorOptionsFor`, `runnersBusy` usa `runnersAllBusy` da fatia 0, e `hasOnlineRunner` da descoberta conta só runner
com `kinds.includes("discovery")`.

Rota nova `apps/api/app/(routes)/boards/[id]/executor-options/route.ts`:

```ts
/** What the signed-in person can choose for each stage now; read when a dialog opens, never on the board poll. */
export const GET = requireBoardApi("trigger", async (_req, ctx) =>
    Response.json({ data: await executorOptionsFor(ctx.profile.id, ctx.board, new Date()) })
);
```

Resposta de exemplo:

```json
{
  "data": {
    "stages": {
      "spec": { "local": "ready", "cloud": true },
      "analysis": { "local": "ready", "cloud": true },
      "review": { "local": "busy", "cloud": true },
      "testing": { "local": "busy", "cloud": false }
    },
    "discovery": { "local": "ready", "cloud": true }
  }
}
```

`run.schema.ts`: `triggerStageSchema` ganha `requestedExecutor: requestedExecutorSchema.default("auto")`.

`runs/route.ts`:

```diff
         const choice = await chooseExecutorFor(
             ctx.profile.id, new Date(),
             stageRunnersOf(ctx.board.config, parsed.value.stageKey),
-            { boardId: ctx.board.id, stageKey: parsed.value.stageKey }
+            { boardId: ctx.board.id, stageKey: parsed.value.stageKey },
+            parsed.value.requestedExecutor
         );
         if (!choice.ok) {
-            return choice.refusal === "stage_not_served" ? … : …;
+            return refusalResponse(choice.refusal);
         }
         const result = await triggerStage({
             …,
+            requestedExecutor: parsed.value.requestedExecutor,
         });
 …
-            await recordCardAction(ctx, result.card, action);
+            await recordCardAction(ctx, result.card, action, { requestedExecutor: result.run.requestedExecutor });
```

`refusalResponse` fica num helper pequeno em `apps/api/(shared)/lib/orchestrator/executor-refusal.ts`, usado também por
ciclo e descoberta, que hoje repetem o mesmo ternário (`runs/route.ts:44-52`, `cycle.ts:91-96`,
`discoveries/route.ts:50-55`):

```ts
export function executorRefusal(refusal: StageExecutorRefusal): { code: string; status: number } {
    if (refusal === "choice_unavailable") return { code: "RUN_EXECUTOR_CHOICE_UNAVAILABLE", status: HTTP_STATUS.CONFLICT };
    if (refusal === "stage_not_served") return { code: "RUN_NO_CREDENTIAL_FOR_STAGE", status: HTTP_STATUS.CONFLICT };
    return { code: "RUN_EXECUTOR_UNAVAILABLE", status: HTTP_STATUS.SERVICE_UNAVAILABLE };
}
```

Payload e resposta:

```json
POST /boards/b1/cards/stage-executor-choice/runs
{ "stageKey": "review", "requestedExecutor": "cloud" }

201 { "data": { "card": { … }, "run": { "id": "r1", "executor": "cloud", "requestedExecutor": "cloud", … } } }
409 { "error": { "code": "RUN_EXECUTOR_CHOICE_UNAVAILABLE" } }
```

`activity-log.ts` (`recordCardAction`): quarto parâmetro opcional `detail?: { requestedExecutor: RequestedExecutor }`;
grava `requestedExecutor: detail?.requestedExecutor === "auto" ? null : detail?.requestedExecutor ?? null`.
`card-event.mapper.ts`: campo no documento, no `CardEventWrite` e no DTO do evento `action`.

`decide.ts`:

```diff
 export function newRunFor(input: {
     …
     cycleId: string | null;
+    requestedExecutor: RequestedExecutor;
     command?: string;
 }): NewRun {
     return { …, cycleId: input.cycleId, requestedExecutor: input.requestedExecutor };
 }

 export function planTrigger(card, input: { …; requestedExecutor?: RequestedExecutor }) {
     …
-        run: newRunFor({ …, cycleId, command: prRun?.command }),
+        run: newRunFor({ …, cycleId, command: prRun?.command, requestedExecutor: input.requestedExecutor ?? "auto" }),

+/** The executor the run that follows a result asks for: the cycle's plan inside a cycle, the inheritance rule outside it. */
+export function nextRequestedExecutor(input: {
+    trigger: NonNullable<CompletionPlan["next"]>["trigger"];
+    stageKey: string;
+    previous: RequestedExecutor;
+    cyclePlan: readonly CycleExecutorPlanEntry[] | null;
+}): RequestedExecutor {
+    return input.cyclePlan === null
+        ? inheritedExecutor(input.trigger, input.previous)
+        : plannedExecutor(input.cyclePlan, input.stageKey);
+}

 // pumpBoard: o motivo de fim de quem pediu e perdeu o executor
-const REFUSAL_END_REASON: Record<StageExecutorRefusal, RunEndReason> = { … };
+const REFUSAL_END_REASON: Record<Exclude<StageExecutorRefusal, "choice_unavailable">, RunEndReason> = { … };
+// choice_unavailable: "local" → "no_runner", "cloud" → "no_credential"
```

`decide.ts:855` (`toStageDispatch`) ganha `discoveryId: run.discoveryId`.

`run.repository.ts` (`applyCompletion`, `:604-620`):

```diff
+        const stillInCycle = card.cycleId !== null && !leavesCycle && cycle !== null;
         if (next !== null) {
             transaction.set(input.nextRef, newRunDocument(newRunFor({
                 …,
                 cycleId: leavesCycle ? null : card.cycleId,
+                requestedExecutor: nextRequestedExecutor({
+                    trigger: next.trigger,
+                    stageKey: next.stage.key,
+                    previous: run.requestedExecutor,
+                    cyclePlan: stillInCycle ? cycle.executorPlan : null,
+                }),
                 command: next.command,
```

`run.mapper.ts`: `requestedExecutor: oneOf(REQUESTED_EXECUTORS, record.requestedExecutor, "auto")` no `toDTO`;
`toRunDTO` e `toCardRunDTO` levam o campo. `newRunDocument` já espalha `...run`, então grava sem mudança.

`orchestrator.ts`:

```diff
 export async function triggerStage(input: {
     …
+    requestedExecutor?: RequestedExecutor;
 }) {
     … planTrigger(card, { …, requestedExecutor: input.requestedExecutor })

 export async function resumeAfterAnswer(input) {
     …
+    const asked = card.lastRun === null ? null : await runRepository.findById(card.lastRun.id);
+    const requested =
+        asked !== null && asked.triggeredBy.userId === input.by.userId ? asked.requestedExecutor : "auto";
     const choice = await chooseExecutorFor(
         input.by.userId, input.now,
         stageRunnersOf(input.board.config, card.stageKey),
-        { boardId: input.board.id, stageKey: card.stageKey }
+        { boardId: input.board.id, stageKey: card.stageKey },
+        requested
     );
     if (!choice.ok) return;
-    await triggerStage({ …, trigger: "answer", now: input.now });
+    await triggerStage({ …, trigger: "answer", now: input.now, requestedExecutor: requested });
```

A run que perguntou num ciclo nasceu com o executor do plano e com `triggeredBy = startedBy`; por isso a mesma regra
cobre "respondido por quem iniciou o ciclo → executor do plano" sem ler o ciclo.

**App**

```
boards/(hooks)/useFindBoardExecutorOptions.tsx       novo: useFindBoardExecutorOptions + findBoardExecutorOptions
boards/(components)/ExecutorChoiceField.tsx          novo: RadioGroupInput com as três opções a partir de StageExecutorOptions
boards/(components)/TriggerStageDialog.tsx           estado da escolha, seletor ou frase de hoje, onConfirm(request, requestedExecutor)
boards/(components)/StageRunDialogs.tsx              confirmTrigger passa a escolha; 409 novo não fecha e relê opções
boards/(hooks)/useBoardCardCrud.tsx                  TriggerCardInput.requestedExecutor → apiClient.boardCard.trigger
boards/(components)/cardRunLabels.ts                 runRunnerLabel: "Nuvem" e "Executor de teste" por run.executor
boards/(components)/CardEventItem.tsx                headline: actionsOn[action][requestedExecutor] quando houver
apps/app/shared/lib/queryKeys.ts                     boards.executorOptions(id)
```

`ExecutorChoiceField` recebe `options`, `value`, `onChange` e o dicionário; monta `RadioOption[]` com Automático sempre,
Runner local quando `options.local !== null` (descrição de vaga se `"busy"`) e Nuvem quando `options.cloud`. O mesmo
mapeamento de opções vira um helper puro `executorChoiceOptions(options, copy)` em `boards/(components)/executorChoiceOptions.ts`,
usado também pelos `HookFormRadioGroup` do ciclo e da descoberta.

### 10.3 Fatia 3: ciclo

**SDK** (`types/board/cycle.ts`): `CycleOptionsDTO` já é `CycleOptions` e ganha o campo pelo contrato; `CycleDTO` ganha
`executorPlan: CycleExecutorPlanEntry[]`. `CreateCycleRequest` não muda de forma.

**API**

`cycle.mapper.ts`: `CycleRecord.executorPlan`; `PERSISTED_KEYS` inclui `executorPlan`; `toOptions` lê
`requestedExecutor` com default `"auto"`; `toExecutorPlan` lê a lista e descarta entradas inválidas; `toCycleDTO` leva o
plano. `cycle.repository.ts`: `NewCycle` inclui `executorPlan`.

`cycle.ts` da API (`checkCycle`, `:63-106`):

```diff
-    const firstStage = board.config.stages[0]?.key;
-    const choice = await chooseExecutorFor(by.userId, now, …firstStage…);
+    const context = await executorContextFor(by.userId, board.id, now); // 1 leitura de runners + 1 de tarefas
+    const stages = cycleStageKeys(board.config, input.options.until).map((key) => ({
+        key, runners: stageRunnersOf(board.config, key)?.runners ?? [],
+    }));
+    const plan = planCycleExecutors({
+        stages, requested: input.options.requestedExecutor, hasCloudTask: (key) => context.cloudStages.has(key),
+    });
+    const requested = input.options.requestedExecutor;
+    if (
+        (requested === "local" && !context.hasOnlineRunner && !isEmulated()) ||
+        (requested === "cloud" && !plan.some((entry) => entry.executor === "cloud") && !isEmulated())
+    ) {
+        return refuse("RUN_EXECUTOR_CHOICE_UNAVAILABLE", HTTP_STATUS.CONFLICT);
+    }
+    const firstStage = stages[0];
+    const choice = chooseStageExecutorMode({
+        hasOnlineRunner: context.hasOnlineRunner, hasCloudTask: context.cloudStages.has(firstStage.key),
+        stageRunners: firstStage.runners, requested: plannedExecutor(plan, firstStage.key),
+    });
     if (!choice.ok) {
-        return choice.refusal === "stage_not_served" ? … : …;
+        const refusal = executorRefusal(choice.refusal);
+        return refuse(refusal.code, refusal.status);
     }
+    const usesRunner = plan.some((entry) => entry.executor !== "cloud");
     if (
         input.options.concurrency === MIN_SLOTS_FOR_TWO &&
+        usesRunner &&
         choice.executor !== "fake" &&
-        (await onlineSlotCount(by.userId, now)) < MIN_SLOTS_FOR_TWO
+        context.onlineSlots < MIN_SLOTS_FOR_TWO
     ) {
         return refuse("CYCLE_RUNNERS_UNAVAILABLE", HTTP_STATUS.CONFLICT);
     }
-    return { ok: true, cards };
+    return { ok: true, cards, plan };
```

`executorContextFor` (em `executor-choice.ts`) devolve `{ hasOnlineRunner, runnersBusy, onlineSlots, cloudStages }` e é a
mesma base de `executorOptionsFor`. Com ela o `checkCycle` lê os runners uma vez, onde hoje lê duas
(`chooseExecutorFor` e `onlineSlotCount`, `cycle.ts:51-56` e `:80`).

`createCycle` grava `executorPlan: checked.plan`. `startItem` (`:171-202`):

```diff
-async function startItem(board, input: { cycleId; slug; by; now })
+async function startItem(board, input: { cycleId; slug; by; now; plan: CycleExecutorPlanEntry[] })
     const stageKey = board.config.stages[0]?.key ?? "";
     const started = await triggerStage({
         …, trigger: "cycle", cycleId: input.cycleId,
+        requestedExecutor: plannedExecutor(input.plan, stageKey),
```

`advance` passa `advanced.cycle.executorPlan` (o `applyAdvance` devolve o `CycleRecord`; conferir no `/develop` que o
tipo dele inclui o plano). Transições, retrabalho e retentativa já saem de `applyCompletion` (fatia 2) com o plano.

Quando o ciclo está `queued`, o plano gravado na criação é o que vale: `startNextQueued` só chama `advance`.

**App**

```
boards/(validations)/newCycleSchema.ts         requestedExecutor no form, default "auto"; toCreateCycleRequest leva o campo
boards/(pages)/[id]/cycles/new/NewCycleClient.tsx
    useFindBoardExecutorOptions(boardId, { enabled: true })
    opções do ciclo: local = alguma etapa do ciclo com local !== null; cloud = alguma etapa com cloud
    HookFormRadioGroup "requestedExecutor" quando showsExecutorPicker
    CycleExecutorPlan com planCycleExecutors(...) calculado no cliente a partir das opções
    runnersWarning (ConcurrencyField, :108) só quando o plano tem etapa fora da nuvem
boards/(components)/CycleExecutorPlan.tsx      novo: lista etapa → onde roda + motivo; usado no Novo ciclo e no detalhe
boards/(components)/CycleSummary.tsx           linha "Onde roda: …" e CycleExecutorPlan quando a escolha não é Automático
```

No Novo ciclo, o cliente não sabe quais etapas têm tarefa; deriva `hasCloudTask(key)` de `options.stages[key].cloud`, que
já é "aceita cloud e tem tarefa e a nuvem está ligada". É a mesma informação que a API usa.

### 10.4 Fatia 4: descoberta

**SDK**: `CreateDiscoveryRequest` herda o campo opcional do contrato; `DiscoveryDTO.requestedExecutor`.

**API**

`discoveries/route.ts` (`:43-56`):

```diff
     const choice = await chooseExecutorFor(
         ctx.profile.id, now,
-        ctx.board.config.specAuthoring
+        ctx.board.config.specAuthoring,
+        { boardId: ctx.board.id, stageKey: SPEC_STAGE_KEY },
+        parsed.value.requestedExecutor
     );
```

Com o `scope`, Automático passa a contar a tarefa da etapa `spec` (decisão da spec, "Descoberta em Automático passa a
seguir a regra das etapas de card"). O `hasOnlineRunner` de `chooseExecutorFor` não olha `kinds`; para a descoberta isso
já é assim hoje, e a promoção trata o runner antigo como `runner_outdated` (`executor-choice.ts:84-91`). Fica como está.

`discovery-start.ts`: `requestedExecutor: params.requestedExecutor` na descoberta e na run (o tipo `run` de
`enqueueDiscovery` é `Omit<NewRun, …>` e passa a exigir o campo). `discovery.mapper.ts`: campo no documento novo, no
`toDTO` (default `"auto"`) e no `toDiscoveryDTO`.

`executorsForRuns`: a mudança da fatia 2 já lê tarefa para a run da descoberta. `toStageDispatch` + `scheduledTask.ts`
(fatia 1) mandam o id certo para a nuvem.

**App**

```
boards/(validations)/newDiscoverySchema.ts      requestedExecutor, default "auto"
boards/(components)/NewDiscoveryForm.tsx
    useFindBoardExecutorOptions → options.discovery
    runsDiscoveries passa a ser "options.discovery.local !== null || options.discovery.cloud" (com fallback ao board.executor enquanto carrega)
    HookFormRadioGroup quando showsExecutorPicker; senão RunsOnLine, que ganha a frase da nuvem
boards/(pages)/[id]/discoveries/[discoveryId]/DiscoveryDetailHeader.tsx   linha "Onde roda" quando a escolha não é Automático
```

### 10.5 i18n

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
executorChoice: {
    label: "Onde roda",
    auto: "Automático",
    autoDescription: "Runner local se algum estiver online; senão, a nuvem.",
    local: "Runner local",
    localDescription: "Roda num runner seu.",
    localBusy: "Seus runners estão ocupados: a etapa espera uma vaga.",
    cloud: "Nuvem",
    cloudDescription: "Roda na sua tarefa agendada desta etapa.",
    loading: "Carregando onde a etapa pode rodar…",
},
trigger: {
    // existentes…
    cloudExecutor: "Roda na sua tarefa agendada, na nuvem.",
},
cycles: {
    new: {
        executor: {
            planTitle: "Onde cada etapa roda",
            fallback: {
                stage_not_accepted: "o board.yml não aceita esse executor nesta etapa: roda em Automático",
                no_cloud_task: "você não tem tarefa agendada para esta etapa: roda em Automático",
            },
        },
        concurrency: {
            runnersWarning: /* texto de hoje, sem mudança */
        },
        footer: "As PRs abrem como o board.yml manda; o merge é seu.",
    },
    detail: {
        executor: "Onde roda: {executor}",
    },
},
discoveries: {
    new: {
        runsOnCloud: "Roda {command} na nuvem, na sua tarefa agendada de Rascunhos.",
    },
    detail: {
        executor: "Onde roda: {executor}",
    },
},
cardDetail: {
    runs: {
        cloud: "Nuvem",
        fake: "Executor de teste",
    },
    timeline: {
        actionsOn: {
            trigger: { local: "{login} disparou a etapa no runner local", cloud: "{login} disparou a etapa na nuvem" },
            rerun: { local: "{login} rodou a etapa de novo no runner local", cloud: "{login} rodou a etapa de novo na nuvem" },
            approve_stage: { local: "{login} aprovou a etapa para rodar no runner local", cloud: "{login} aprovou a etapa para rodar na nuvem" },
        },
    },
},
```

O `footer` do Novo ciclo hoje diz "Roda nos seus runners." (`boards.ts:582`), o que deixa de ser verdade com Nuvem; a
frase sai e o resto fica.

`translations/packages/shared/utils.ts` (`apiErrors`):

```ts
RUN_EXECUTOR_CHOICE_UNAVAILABLE:
    "O executor escolhido não está disponível para esta etapa agora. Escolha outra opção.",
```

### 10.6 Documentação

- `docs/board/ACCESS.md`, seção "Com que credencial a execução roda": um parágrafo dizendo que quem dispara pode pedir
  Runner local ou Nuvem, sempre entre as próprias credenciais, e que a escolha explícita não troca de executor sozinha.
- `docs/board/DECISIONS.md`, item "Runner padrão de cada board: local ou nuvem?": registrar que o padrão continua local
  primeiro e a exceção é de quem dispara.
- O guia de Minhas credenciais e o `SCHEDULED_TASK_PROMPT` não mudam (seção 1.3).

### 10.7 Ordem de implementação e commits

Um commit por pacote ou app, na ordem de dependência, pulverizado por fatia:

1. `fix(api): keep a local run waiting while its runners are full` (fatia 0: `runner-claim.ts`, `orchestrator.ts`,
   `runner.repository.ts` + testes).
2. `feat(kanban-contract): requested executor, stage options and cycle plan` (fatia 1 + testes).
3. `feat(sdk): requested executor on runs, cycles and discoveries` (fatias 2 a 4, tipos e action).
4. `feat(api): honor the requested executor on trigger and promotion` (fatia 2: schema, rota, `executor-choice`,
   `decide`, `run.repository`, `orchestrator`, mapper de run e de evento, rota de opções + testes).
5. `feat(api): cycle executor plan` (fatia 3 + testes).
6. `feat(api): run discoveries in the cloud` (fatia 4 + testes).
7. `feat(app): executor choice in the trigger dialog` (fatia 2 app + testes).
8. `feat(app): executor choice and plan in the cycle` (fatia 3 app + testes).
9. `feat(app): executor choice in discoveries` (fatia 4 app + testes).
10. `feat(internationalization): executor choice copy` (todas as chaves + `apiErrors`).
11. `docs(board): executor choice` (seção 10.6).
12. `docs(features): stage-executor-choice` (artefatos).

As chaves de i18n entram no mesmo PR; o app só compila com elas, então o `/develop` escreve as duas partes juntas e o
plano de commits separa.

### 10.8 Env e config

Nenhuma env nova e nenhum campo novo no `board.yml`. Nuvem continua exigindo `CREDENTIALS_ENCRYPTION_KEY` e
`API_PUBLIC_URL` (`cloud-config.ts:10-16`).

## Riscos

- **Contenção com a `cycle-controls`.** A branch `feat/cycle-controls` existe e está num worktree ativo, sem commits além
  da `main` em 2026-12-05. Ela declara `packages/kanban-contract/src/cycle.ts` em `contends_on` e mexe no estado e na tela
  do ciclo. Este plano põe tudo de escolha em `executorChoice.ts` e muda em `cycle.ts` só uma linha do schema; em
  `CycleSummary.tsx` e no mapper do ciclo, a soma é aditiva. Quem mergear depois resolve conflito trivial.
- **`melhorar-os-elementos-visuais-no` e `run-session-log`.** As duas foram mergeadas (PR #39 e PR #46), mas as specs
  continuam `in-progress` em `specs/features/`. A contenção no `TriggerStageDialog.tsx` e no `run.mapper.ts` não existe
  mais no código; o `/spec --sync` deve arquivá-las.
- **Pesquisa web na descoberta em nuvem.** No runner, a permissão de `WebSearch` depende das fontes; na nuvem, só a
  instrução do `/spec` limita. Uma descoberta sem `web` nas fontes pode pesquisar na web se o agente desobedecer.
- **`cloudCredentialsEnabled` sem `API_PUBLIC_URL`.** Minhas credenciais deixa cadastrar a tarefa e o diálogo não oferece
  Nuvem. As opções seguem a API, então o disparo não quebra; a tela de credenciais fica como está (fora do corte).
- **Espera por vaga tem teto.** Com runners cheios por mais de `stageTimeoutMinutes`, a run termina `timeout` e volta como
  retentativa. É o comportamento de prazo de hoje, agora contado a partir do `claim` para a run que espera menos.
- **Limites da nuvem.** Ciclo inteiro em Nuvem com duas specs põe duas sessões ao mesmo tempo na conta; o 429 aparece como
  `cloud_rate_limited`, e o teto de sessões simultâneas não está documentado (spec, Riscos).
- **Plano envelhece.** Tarefa cadastrada depois da criação do ciclo não entra no plano (decisão da spec).
- **Emulador mostra as duas opções.** O executor de teste serve qualquer pedido, então o diálogo no emulador sempre mostra
  o seletor nas etapas que aceitam os dois executores. A suíte E2E confirma em Automático e não muda; quem lê print do
  emulador vê um seletor que em produção poderia estar escondido.

## Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| 1 | A60 entra como fatia 0: `findUnclaimed` poupa run cujo dono tem runners online, saudáveis, do tipo da run e todos cheios; o `claim` move o prazo para a run manter o tempo da etapa. Espera acima do `stageTimeoutMinutes` termina `timeout`. | spec | não |
| 2 | Nome técnico `requestedExecutor` (`"auto" \| "local" \| "cloud"`) em run, ciclo, descoberta, pedidos e DTOs, para não colidir com `executor` (quem rodou) nem com `StageExecutorChoice` (resultado da escolha). | least_impact | não |
| 3 | Opções saem de `GET /boards/[id]/executor-options` (guard `trigger`), lido ao abrir diálogo e formulários, com uma leitura de runners e uma de tarefas; nunca no poll do board. | spec | não |
| 4 | A regra das opções é a própria regra de escolha: uma opção aparece se `chooseStageExecutor` com aquele pedido dá certo. No emulador, o executor de teste faz as duas aparecerem. | spec | não |
| 5 | Pedido explícito que some até a promoção termina `no_runner` (Runner local) ou `no_credential` (Nuvem), no avulso e no ciclo. No ciclo, a falta da tarefa vira `no_credential`, não `dispatch_failed`, e não tem retentativa. | spec | não |
| 6 | A tarefa da etapa `spec` serve a descoberta sem trocar o prompt: o texto da nuvem leva o id da descoberta em `cardId` e `slug` vazio, como o runner já faz. Versão do texto continua 1. | repo_pattern | não |
| 7 | A descoberta não tem retentativa no código; a escolha fica gravada na descoberta e na run, e nada mais é construído para a linha "Retentativa da descoberta". | least_impact | não |
| 8 | Resposta a pergunta herda quando quem responde é quem disparou a run que perguntou; isso cobre o card que saiu do ciclo sem ler o ciclo. Se o executor herdado não serve, a etapa não dispara, como hoje sem executor. | spec | não |
| 9 | No Novo ciclo e na Nova descoberta o seletor some quando só um executor é possível, como no diálogo. | repo_pattern | sim |
| 10 | Plano do ciclo cobre as etapas da primeira até a que segura o card pelo `until` (todas com "Até abrir a PR"); etapa fora do plano roda em Automático. | least_impact | não |
| 11 | Ciclo em Runner local exige runner online e pronto na criação; em Nuvem, ao menos uma etapa do plano na nuvem. Fora disso, 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`. | spec | não |
| 12 | Textos visíveis: "Onde roda", descrições das três opções, aviso "Seus runners estão ocupados: a etapa espera uma vaga.", motivos do plano e frases da linha do tempo da seção 10.5; o rodapé do Novo ciclo perde "Roda nos seus runners." | least_impact | sim |
| 13 | Na aba Execuções, só run em nuvem e no executor de teste ganha rótulo novo ("Nuvem", "Executor de teste"); run local mantém o nome do runner. | least_impact | sim |
| 14 | O tipo, a regra de opções e o plano ficam num arquivo novo do contrato, `executorChoice.ts`, para reduzir o conflito com a `cycle-controls` em `cycle.ts`. | least_impact | não |

## Perguntas em aberto

Nenhuma. As decisões de produto (9, 12, 13) seguem o padrão do diálogo ou o menor impacto e ficam para o dono conferir
em "Para revisar".
