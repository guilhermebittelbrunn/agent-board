# Revisão: executor na nuvem (`cloud-routines-runner`)

Revisão feita no modo board, sobre `git diff origin/main...HEAD` (58 arquivos já commitados pelo `/develop`) e
o `develop/handoff.md`. Nenhum achado bloqueante. Quatro correções pequenas ficaram no working tree.

## Branch

- `feat/cloud-routines-runner`, reutilizada. O board deu o nome e a base é `origin/main`, já mergeada.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK: feat/cloud-routines-runner`). Sem
  prefixo de projeto, que é a forma aceita para mudança em vários apps.

## Revisão: cloud-routines-runner

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/app/.../boards/(components)/NewDiscoveryForm.tsx:36` — com só uma tarefa agendada e nenhum runner online,
  `resolveExecutorFor` devolve `executor: "cloud"` na visão do board (`executor-choice.ts:75`). O formulário de
  descoberta tratava qualquer executor diferente de `null` como apto: o botão ficava ativo, o aviso "Nenhum runner
  seu está online" sumia, e a API recusava com `503 RUN_EXECUTOR_UNAVAILABLE`, porque descoberta nunca roda na nuvem
  (D12/D16). **Corrigido**: `runsDiscoveries` trata `cloud` como sem executor para descoberta; o aviso volta e o
  botão fica desligado.
- `apps/api/(shared)/lib/orchestrator/cloud-executor.ts:129` — o timeout de 10 s aborta a espera, mas a Anthropic
  pode ter aceitado o `/fire`. O `run` fecha com `dispatch_failed`, que é retentável, e o retry dispara uma segunda
  sessão. A primeira perde o token (o `run` dela fechou, as ferramentas respondem `409 AGENT_RUN_CLOSED`), mas
  ainda consegue fazer push na branch do card. O plano aceitou esse caminho em D4. Ficou registrado aqui e em
  "Decisões em aberto"; o código não mudou.
- `apps/app/.../credentials/BoardCredentialsClient.tsx:193` — o guia mostra o host de `NEXT_PUBLIC_API_URL`, mas a
  sessão chama `API_PUBLIC_URL`, variável só do servidor. Quando as duas diferem (em dev, `localhost:3002`), o guia
  manda liberar o domínio errado. Em produção, com API e app no mesmo domínio público, coincidem. Ver "Decisões em
  aberto".

### 🟢 Sugestão / nit

- `apps/app/.../ScheduledTaskGuide.tsx:52` — a chave `cloud.guide.copyFailed` existia no dicionário e não era
  usada; o guia lia `credentials.register.copyFailed`. **Corrigido**: usa a chave do guia.
- `apps/api/(shared)/lib/orchestrator/executor-mode.ts:15` — linha do JSDoc com mais de 120 colunas.
  **Corrigido** (quebra de linha).
- `apps/api/(shared)/lib/orchestrator/executor.ts:9` — linha em branco solta no meio dos imports. **Corrigido**.
- `apps/app/.../TriggerStageDialog.tsx:194` — o diálogo tem nota para os executores `fake` e `local`, nenhuma para
  `cloud`. Seria copy nova de produto; não mexi.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:521` — se `setSessionUrl` lançar, o laço do `pumpBoard`
  para e os próximos `run` promovidos ficam sem despacho até o próximo pump. O risco é baixo (um `update` no
  Firestore). Não mexi.
- `pumpBoard` roda dentro da requisição que enfileirou o `run`, então disparar na nuvem pode segurar a resposta
  por até 10 s por `run` da nuvem promovido. Aceitável com o volume de um board pessoal.

### ✅ OK

- Segredos: o token da tarefa e o `runToken` só aparecem no `fetch` (`cloud-executor.ts:113-130`). Os
  `logEvent` levam `boardId`, `runId`, `stageKey` e `status`. O `catch` não registra o erro, que poderia carregar
  a URL, e o `reason` (`fire_<status>`) não é gravado nem devolvido. `openScheduledTask` devolve `null` para
  documento ausente, ilegível ou com JSON inválido, sem lançar.
- SSRF: a Fire URL guardada passa pelo regex `SCHEDULED_TASK_FIRE_URL`, que só aceita `api.anthropic.com/.../trig_*/fire`,
  e é validada de novo ao abrir (`scheduledTaskInputSchema`).
- Regra 16: `buildScheduledTaskFireText` monta só os 12 campos fixos, todos de `StageDispatch` ou do servidor. Spec,
  comentários e respostas do card ficam fora. O prompt manda ignorar o resto do bloco.
- O header beta e a versão da API existem só em `cloud-executor.ts:12-13` (fora do teste e da doc).
- 401/403/404 viram `cloud_unauthorized` e gravam `rejected`; 429 vira `cloud_rate_limited` sem tocar a
  credencial; 5xx, rede e timeout viram `dispatch_failed`. O `pumpBoard` fecha o `run` com o `endReason` do
  resultado. Os dois motivos novos têm texto em `runReason` (com a coluna) e em `discoveries.detail.failed`, e ficam
  fora de `RETRYABLE_END_REASONS`.
- `PUT …/scheduled-tasks/[stageKey]`: `requireBoardApi("trigger")` resolve o papel efetivo, a etapa vem de
  `stageRunnersOf` (inclui `spec`), chave desconhecida dá `404 CREDENTIAL_STAGE_NOT_FOUND` e etapa sem `cloud` dá
  `409 CREDENTIAL_STAGE_NOT_CLOUD`. Nenhum `error.code` novo.
- `fetch` tem `AbortSignal.timeout(10_000)`, que cobre também a leitura do corpo. Exceção em `openTask` ou
  `issueToken` vira `dispatch_failed` pelo `.catch` do `pumpBoard`.
- Contrato: a ordem em `chooseStageExecutor` mantém o runner local primeiro e o fake do emulador antes da nuvem, e
  `stage_not_served`/`runner_outdated` continuam iguais quando não há tarefa. O app não usa `STAGE_EXECUTOR_KINDS`
  de forma exaustiva; o runner não lê `executor`.
- App: todo texto novo vem de `boards.ts`. O guia não chama a API. A tabela de tarefas reutiliza o
  `useListBoardCredentials` que já existia (SDK).
- Comentários: nenhum cita artefato do fluxo. Os dois comentários de regra (`env.ts`, `scheduledTask.ts`) explicam
  o porquê.
- `docs/features/cloud-routines-runner/`: varrido por senha, token, `trig_`, `kbl_` e e-mail. Nada encontrado.

### 👁 Verificar no `/test`

1. Disparo real (afirmação central do handoff, e a de maior risco): o formato da resposta do `/fire`
   (`claude_code_session_url`) e o header beta vêm só da documentação, e nenhum teste chamou a Anthropic. Repro:
   API pública com `API_PUBLIC_URL`, runner offline, tarefa criada pelo guia numa etapa, arrastar o card. Conferir
   `run.executor === "cloud"`, `run.sessionUrl` começando com `https://claude.ai/`, card em "rodando" e commit na
   branch.
2. A sessão segue o `SCHEDULED_TASK_PROMPT`: lê só os campos listados, chama as ferramentas por HTTP com o
   `runToken` e faz push só na branch do card. Só o disparo real mostra.
3. Formulário de descoberta com `executor: "cloud"` (correção desta revisão): o aviso "Nenhum runner seu está
   online" aparece e o botão "Começar descoberta" fica desligado. O emulador não reproduz o caso, porque o fake
   atende antes da nuvem. Repro: teste de componente com `board({ executor: "cloud" })`, ou API fora do emulador com
   tarefa cadastrada e runner offline.
4. Tela de Minhas credenciais em light, dark, desktop e mobile: linha "Rascunhos" no topo, badge "Recusada" com a
   data, guia aberto e fechado, bloco do prompt com rolagem (`max-h-64`) e botão "Copiar prompt".
5. Card com `lastRun.endReason` `cloud_unauthorized` e `cloud_rate_limited` (gravados no emulador) mostra o texto do
   motivo com o nome da coluna.
6. No emulador, com tarefa cadastrada, o fake continua atendendo e nada chama a Anthropic.
7. Sem `API_PUBLIC_URL`, a API sobe e a etapa que só aceita nuvem termina com `no_credential`.
8. Host mostrado no guia: em dev ele mostra o host de `NEXT_PUBLIC_API_URL`. Anotar qual host aparece e se bate com
   `API_PUBLIC_URL`.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/app/.../boards/(components)/NewDiscoveryForm.tsx` | `runsDiscoveries(executor)` trata `cloud` como sem executor para descoberta: mostra `noRunner` e desliga o envio. |
| `apps/app/.../boards/(components)/ScheduledTaskGuide.tsx` | `copyFailed` vem de `cloud.guide.copyFailed`; saiu a variável `registerCopy`. |
| `apps/api/(shared)/lib/orchestrator/executor-mode.ts` | Quebra de linha no JSDoc. |
| `apps/api/(shared)/lib/orchestrator/executor.ts` | Linha em branco removida entre os imports. |

## Raio de impacto

- `@repo/kanban-contract`: `STAGE_EXECUTOR_KINDS` ganhou `cloud`, `RUN_END_REASONS` ganhou dois valores,
  `StageDispatch.baseBranch` é obrigatório e `chooseStageExecutor` aceita `hasCloudTask`. Consumidores: API
  (orquestrador, mappers, testes), app (`cardRunReason`, dicionário indexado por `RunEndReason`, telas que comparam
  `board.executor`). O runner local não usa nenhum desses símbolos. O typecheck dos três workspaces fecha.
- Escolha do executor (todos os boards): com a nuvem desligada (sem chave ou sem `API_PUBLIC_URL`),
  `cloudStagesOf` devolve vazio sem ler o Firestore, e a escolha fica como antes. Com a nuvem ligada, há uma leitura
  de `listOwned` por pessoa sem runner capaz online, e também em cada `GET /boards/[id]` dessa pessoa.
- `board.executor === "cloud"` na visão do board: `NewSpecDialog`, `BoardClient`, `CardRunControls`,
  `CardDetailClient` e `DiscoveryDetailClient` só testam `!== null`, o que é certo para etapa de card. Descoberta era
  a exceção e foi corrigida.
- Sem mudança no `@repo/sdk`.

## Lacunas de teste

- `openScheduledTask` e `recordCheck` (repositório, Firestore): continua aberta, como no handoff.
- `getStageExecutor("cloud")` e `cloudSettings()`: continua aberta.
- Mapper de `run` lendo `executor: "cloud"`: continua aberta. É barata (teste de mapper, sem emulador).
- Nova: `NewDiscoveryForm` com `executor: "cloud"` (aviso visível, botão desligado). O teste existente em
  `apps/app/__tests__/newDiscoveryForm.test.tsx:136` cobre só `executor: null`.
- Nova: `pumpBoard` quando `setSessionUrl` lança. Baixa prioridade.

## Decisões em aberto

1. Timeout do `/fire` retentável (D4). Recomendação: manter por ora. Tirar o timeout do retry exigiria um
   `endReason` novo e copy nova, e a duplicidade só acontece se a Anthropic aceitar e demorar mais de 10 s para
   responder.
2. Host do guia. Recomendação: a API expor `apiPublicUrl` (ou só o host) na resposta de
   `GET …/credentials`, e o guia usar esse valor no lugar de `NEXT_PUBLIC_API_URL`. Não apliquei porque muda o
   contrato do SDK; se API e app ficarem no mesmo domínio público, não há o que fazer.
3. Nota "roda na nuvem" no `TriggerStageDialog` para `executor: "cloud"`. É copy de produto; fica a seu critério.

## Gates estáticos

| Gate | Resultado |
|------|-----------|
| `pnpm --filter api typecheck` | ok |
| `pnpm --filter app typecheck` | ok |
| `pnpm --filter @repo/kanban-contract typecheck` | ok |
| `pnpm check` | 1144 arquivos, sem erros |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

Suíte completa não rodada aqui; fica para o `/test`.

## Plano de commits

Ordem do repositório: api, app, docs.

1. `style(api): wrap the executor choice docs and group its imports`
   - `apps/api/(shared)/lib/orchestrator/executor-mode.ts`
   - `apps/api/(shared)/lib/orchestrator/executor.ts`
2. `fix(app): keep the discovery form off when only a scheduled task serves the person`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewDiscoveryForm.tsx`
3. `fix(app): use the guide copy for a failed prompt copy`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ScheduledTaskGuide.tsx`
4. `docs(features): cloud-routines-runner review`
   - `docs/features/cloud-routines-runner/review/review.md`
   - `docs/features/cloud-routines-runner/STATE.md`

## Commits realizados

Revisão no modo board: o disparo pelo board vale como aprovação do plano e do push.

- `11110c8` style(api): wrap the executor choice docs and group its imports
- `28463b1` fix(app): keep the discovery form off when only a scheduled task serves the person
- `ca19a02` fix(app): use the guide copy for a failed prompt copy
- este commit: docs(features): cloud-routines-runner review

Os commits foram enviados ao remoto, na branch `feat/cloud-routines-runner`.

## Como as decisões em aberto ficaram

Nenhuma delas virou pergunta no board, porque nenhuma impede a etapa e nenhuma está no corte da spec:

1. O timeout do `/fire` continua retentável, como recomendado.
2. O host do guia fica como está. O `/test` confere se ele bate com `API_PUBLIC_URL` (item 8 da lista); se não
   bater no ambiente real, a correção é a API devolver o host público no `GET …/credentials`.
3. A nota "roda na nuvem" no `TriggerStageDialog` não entrou. Fica como pendência de produto.
