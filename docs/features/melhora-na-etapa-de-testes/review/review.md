# Revisão: etapa de testes com portas próprias e nova tentativa automática

Revisão em modo board, sem ninguém no teclado. Escopo: os commits da feature em
`feat/melhora-na-etapa-de-testes` (de `c58bc45` a `f7fbeab`), sem o merge de `main`.

## Branch

`feat/melhora-na-etapa-de-testes`, reutilizada. No modo board quem nomeia a branch é o board, então ela não
foi renomeada nem recriada. Não é protegida, e o regex do `git-commits.md` deu `branch OK`.

## Revisão: contrato, orquestrador, runner, app, i18n, `apps/e2e/scripts/stack*` e regras do QA

### 🔴 Bloqueante

Nenhum. Os três defeitos abaixo foram corrigidos nesta etapa e não exigem reimplementar.

### 🟡 Atenção (corrigidos aqui)

- `apps/api/(shared)/lib/orchestrator/decide.ts:513`: falha numa execução de um ciclo que já não está
  `running` virava `waiting_input`, e o item do ciclo fechava como `stopped` em vez de `failed`. A nova
  tentativa punha o card em `queued`, o `startsNothingInCycle` via a fila num ciclo parado e o
  `haltedByCycle` trocava o estado por `waiting_input`, sem pergunta aberta. Antes da feature a falha ficava
  `failed`. Correção: `retryable` só vale quando não há ciclo ou o ciclo está `running`. Vale também para a
  etapa `spec`.
- `apps/api/(shared)/lib/orchestrator/decide.ts:484` (`nextRunAfter`): a nova tentativa de uma execução
  disparada por comentário de PR (`/mediate`, sem agente) criava a execução com o comando da etapa
  (`/observe`, agente `observador-tarefa`), porque `newRunFor` cai em `stage.command` quando não recebe
  `command`. O comentário já tinha sido consumido (`unhandledCommentAt: null`), então ficava sem resposta.
  Correção: a nova tentativa repete `run.command` quando ele é diferente do comando da etapa.
  `planCompletion` passou a aceitar `command` opcional em `run`. O orquestrador já passa o `RunRecord`
  inteiro, e os testes que mandam só `stageKey` continuam compilando.
- `apps/api/(shared)/lib/orchestrator/decide.ts:466` (`planCommentFollowUp`): a execução de comentário que
  sai de um card `failed` com as tentativas esgotadas herdava `retries`. O selo mostrava "Tentativa 2 de 2"
  durante o `/mediate`, e uma falha dele não repetia. A execução de comentário é um disparo novo, como o
  `planTrigger`, que já zera o contador. Correção: `retries: 0`.

### 🟢 Sugestão / nit

- `apps/e2e/scripts/stack.ts:470`: `pnpm stack:run` sem comando chegava como `["--"]`, e o
  `findIndex(... !== "--")` devolvia `-1`. O `slice(-1)` tentava executar `--` e a saída era
  `spawn -- ENOENT`, não a mensagem de uso. Corrigido: sem comando, a lista fica vazia e sai
  "informe o comando".
- `packages/kanban-contract/src/agentContract.ts:83`: `runnerExit` entra no schema do `complete_stage`, e o
  agente também enxerga o campo na ferramenta MCP. O pior caso é um agente mandar `turn_limit` e perder a
  nova tentativa, sem efeito de segurança. Fica registrado, sem mudança.
- `packages/internationalization/.../boards.ts:96`: com `maxStageRetries: 0` o resumo de regras mostra
  "até 0 por etapa que falhar". O `reworkLoopsValue` já tem o mesmo padrão. É copy de produto e não foi
  alterada.
- `apps/e2e/scripts/stack.ts:404`: se o estado guarda portas efêmeras que outro processo tomou depois de
  um reboot, `stack:down` devolve 1 e mantém o estado. Caso raro, só registrado.

### ✅ OK

- Contrato primeiro: `maxStageRetries` (0 a 3, padrão 1), `retries` em `CardPosition`, `canRetryStage`,
  `isRetryableFailure` (só `agent` e `dispatch_failed`) e o trigger `retry` vivem em `@repo/kanban-contract`.
  O `resolveTransition` zera `retries` em todo avanço, retrabalho e parada.
- O runner não fecha a etapa em `deadline` nem `stopped` (`apps/runner/src/report.ts:22`), então o prazo
  continua `timeout` e não repete. `turn_limit` chega por `runnerExit` e não repete.
- Todo disparo por pessoa passa por `planTrigger`, que zera `retries`; "Rodar de novo" zera o contador,
  como a documentação diz.
- A config do board é parseada de novo na leitura (`board.mapper.ts`), então boards antigos ganham
  `maxStageRetries: 1` sem migração.
- `retry-events.ts` escreve o texto da linha do tempo na API, como o `pull-request-events.ts` já faz.
- `card.mapper.ts` persiste e lê `retries` com `asCount`. Todo documento novo de card nasce com `retries: 0`.
- O selo usa `Badge` do design system e texto do dicionário. Nenhuma string solta no app.
- A reserva de porta usa `mkdir` atômico, sonda IPv4 e IPv6 e reconhece dono morto. `releasePort` só apaga
  trava do próprio worktree. O `.gitignore` cobre `firebase.test-stack*.json` e `.test-stack/`.
- `turbo.json` usa `envMode: loose`, então `TEST_STACK_FIREBASE_CONFIG` chega ao `test:emulator` dentro do
  `pnpm stack:run pnpm test`.
- Sem a variável, `urls.ts`, `stackEnv.ts`, `playwright.config.ts`, `emulator-tests.mjs` e
  `vitest.emulator.config.mts` mantêm as portas de hoje.
- Nenhuma rota, action ou `error.code` novo; `apiErrors` sem mudança.

### 👁 Verificar no `/test`

Nada abaixo foi medido nesta etapa. A ordem segue o risco.

1. Nova tentativa no board com executor `fake`: uma falha volta o card para a fila, a linha do tempo mostra
   "Tentativa 2 de 2: a execução anterior terminou em falha", a segunda falha deixa `failed` e `timeout` não
   repete. Repro: board de dev com `maxStageRetries: 1`, fazer o fake devolver `failed` e conferir
   `card.retries`, `run.trigger = "retry"` e o evento.
2. Revisão do board e `activeRuns` na nova tentativa (`applyCompletion` com `activeRuns: 0`). Só se prova no
   emulador. Repro: `orchestratorRuns.emulator.test.ts` com um caso de falha que repete.
3. Correções desta revisão: (a) falha num ciclo `stopped` deixa o card `failed` e o item `failed`; (b) um
   `/mediate` que falha repete `/mediate`, sem agente; (c) a execução de comentário depois de tentativas
   esgotadas sai com `retries: 0`. Repro: casos novos em `orchestratorDecide.test.ts` (`completeIn("failed",
   "develop", cycleOf("stopped"))`, `planCompletion` com `run: { stageKey: "pr", command: "/mediate" }`).
4. `pnpm stack:up` de verdade: emuladores, API e app respondem nas portas impressas, o CORS aceita o app e o
   login com conta do seed funciona. Repro: saída do comando, `.test-stack/state.json` e `curl` em
   `STACK_API_URL/health/ready`.
5. `stack:down` derruba o Java dos emuladores pelo `SIGINT` no grupo do `pnpm exec firebase`, e as oito
   portas fecham. Repro: `lsof -iTCP -sTCP:LISTEN -P` antes e depois.
6. Com o `pnpm dev` da pessoa em 3000/3002, `stack:up` sobe em outras portas e `stack:down` não toca nelas.
   Risco: o Next pode recusar um segundo `next dev` na mesma pasta (`.next/dev` travado).
7. Duas pilhas juntas (dois worktrees): portas disjuntas, `stack:down` de uma não derruba a outra, e a
   memória das duas.
8. Porta tomada entre a escolha e o boot, e faixa toda ocupada (`TEST_STACK_PORT_RANGE` curta): troca de
   porta, depois saída 1 com o serviço e o log.
9. `pnpm stack:run pnpm test` e `pnpm stack:run pnpm e2e` verdes com as portas fixas ocupadas, e o
   `firebase emulators:exec --config` aceitando o config gerado (exige JDK 21).
10. Selo "Tentativa N de M" e motivo "A sessão passou do limite de N turnos" em light, dark e 390 px.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/api/(shared)/lib/orchestrator/decide.ts` | `retryable` exige ciclo ausente ou `running` |
| `apps/api/(shared)/lib/orchestrator/decide.ts` | `nextRunAfter`: a nova tentativa repete o comando da execução que falhou |
| `apps/api/(shared)/lib/orchestrator/decide.ts` | `planCommentFollowUp` zera `retries` |
| `apps/e2e/scripts/stack.ts` | `stack:run` sem comando mostra a mensagem de uso |

A primeira correção, antes e depois:

```ts
// antes
const retryable = isRetryableFailure(input.outcome, input.endReason);
// depois
const cycleStartsRuns = cycle === null || cycle.status === "running";
const retryable =
    cycleStartsRuns && isRetryableFailure(input.outcome, input.endReason);
```

## Raio de impacto

- `CardPosition.retries` (obrigatório): todo chamador de `resolveTransition` passa o campo. Na API é só
  `planCompletion`; os testes do contrato foram atualizados.
- `CardDTO.retries` (obrigatório): lido pelo `CardRunControls` e preenchido pelo `toCardDTO`. As fixtures de
  `CardDTO` no app ganharam `retries: 0`.
- `RUN_END_REASONS` e `RUN_TRIGGERS` ganharam `turn_limit` e `retry`. Nenhum `Record` exaustivo sobre esses
  tipos no app ou no SDK; `cardRunReason` trata `turn_limit`.
- `completeStageInputSchema.runnerExit` (opcional): runner manda, API traduz. Agentes antigos não são
  afetados.
- `EMULATOR_UI_URL` virou `string | null`; não há uso no repositório.

## Lacunas de teste

- `applyCompletion` com nova tentativa (`activeRuns: 0`, revisão do board): continua aberta (item 2 acima).
- `stack.ts` (boot, derrubada, sinais) sem teste automatizado: continua aberta. O parsing de argumentos que
  corrigi também não tem teste.
- `runnerExit: "turn_limit"` → `endReason` de ponta a ponta: continua aberta. Há teste do campo no runner e
  da tradução na rota.
- Nova, aberta: nenhum teste cobre as três correções do orquestrador (item 3 acima).

## Decisões tomadas sem você

- As três correções do orquestrador seguem o comportamento anterior à feature ou o do `planTrigger`. Regra:
  `least_impact`.
- `runnerExit` visível ao agente e a copy "até 0" ficam como estão.

Nenhuma decisão de produto, escopo ou nome visível ficou em aberto.

## Gates estáticos

- `pnpm --filter <ws> typecheck` em kanban-contract, sdk, api, app, runner, e2e e internationalization: sem
  erro.
- `pnpm check`: `Checked 998 files ... No fixes applied`.
- `pnpm --filter api test apiErrorCodes`: 2 testes verdes.
- A suíte completa não foi rodada aqui; fica com o `/test`. Depois das correções, o orquestrador rodou
  `pnpm --filter api typecheck` e `orchestratorDecide.test.ts` + `orchestratorRetry.test.ts`: 54 testes
  verdes. O `command` da nova tentativa chega ao `newRunFor` em `run.repository.ts`.

## Plano de commits

1. `fix(api): keep stage retries out of stopped cycles and repeat the failed command` com
   `apps/api/(shared)/lib/orchestrator/decide.ts`
2. `fix(e2e): show the usage when stack run gets no command` com `apps/e2e/scripts/stack.ts`
3. `docs(features): melhora-na-etapa-de-testes` com `docs/features/melhora-na-etapa-de-testes/review/review.md`
   e `docs/features/melhora-na-etapa-de-testes/STATE.md`

Commits realizados:

- `b5e66e2` fix(api): keep stage retries out of stopped cycles and repeat the failed command
- `717197f` fix(e2e): show the usage when stack run gets no command
- `docs(features): melhora-na-etapa-de-testes`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/melhora-na-etapa-de-testes`. O modo board autoriza commit e push
pelo próprio disparo.
