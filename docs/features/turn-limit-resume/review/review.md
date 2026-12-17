# Revisão: turn-limit-resume

Revisão por leitura do diff `origin/main...HEAD` (59 arquivos, contrato, SDK, API, runner, app, i18n e docs), em modo
board dentro de um ciclo. Nenhum achado bloqueia a entrega. Uma correção foi aplicada na API; o resto são notas
para o `/test` e riscos já registrados no plano.

## Branch

- `feat/turn-limit-resume`, nomeada pelo board e reutilizada. Base `origin/main`, já mesclada.
- Regex do `git-commits.md`: passou (`branch OK: feat/turn-limit-resume`). No modo board quem nomeia a branch é o
  board, então ela não foi renomeada.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `apps/api/(shared)/lib/orchestrator/decide.ts:257` | `planContinue` criava a continuação com o comando da etapa. Se a execução que parou era de um comando de PR (`/mediate`, `/fix-checks`), a continuação ficava com o comando errado no `run`, na linha do tempo e no aviso de início do runner, embora retome a sessão do outro comando. O `retry` e a espera do limite de uso já repetem `run.command` (`decide.ts:678`, `decide.ts:771`). | Corrigido: passa `previous.command` quando difere do comando da etapa. |
| 🟢 | `apps/api/(shared)/lib/runner/runner-finish.ts:76` | A nota "O worktree ficou nesta máquina para a etapa continuar." sai sempre que o runner manda `worktreeKept`, inclusive quando a API não grava `continuation` (o card já tem outra última execução, ou o fim não foi `turn_limit`). A frase continua verdadeira sobre a máquina, mas sugere que dá para continuar. | Registrado, sem mudança. |
| 🟢 | `packages/kanban-contract/src/runner.ts:37` × `apps/runner/src/job.ts:6` | O contrato aceita `sessionId` começando com `-`; o runner recusa esse formato no `resume`. A API guardaria o id e ofereceria "Continuar", e o runner rejeitaria o job (`runner_outdated`). O Claude gera UUID, então não acontece na prática, e só o próprio runner do dono informa o id. Apertar o regex do contrato faria o `finish` inteiro falhar com `VALIDATION_FAILED` e prenderia a vaga do runner. | Registrado, sem mudança. |
| 🟢 | `apps/runner/src/run-job.ts:888` | O runner apaga `runs/<runId>` antes de gravar a marca em `kept/`. Se o processo morrer entre as duas escritas, o worktree fica sem marca e sem `run.json`, e só o `releaseBranchWorktrees` de uma próxima etapa na mesma branch o remove. | Registrado, sem mudança. |
| 🟢 | `apps/runner/src/run-job.ts:770` | Pendência que o handoff já listava: a marca sai antes do `resumeWorktree`; se a pasta estiver em outra branch (`run-job.ts:299`), ela fica em disco sem marca. Mover o `unmark` para depois do `resumeWorktree` resolve, mas mexe na ordem que `runJob.test.ts` e `leftovers.test.ts` conferem, e a revisão não roda testes. | Registrado, sem mudança. |
| 🟢 | `apps/runner/src/run-job.ts:871` | Uma continuação que bate de novo no `turn_limit` também guarda o worktree por 72 h, embora o limite de uma continuação já tenha sido atingido. É o que faz o card mostrar "já continuou uma vez" (a API precisa do `worktreeKept` para gravar `continuations: 1`), então o custo é só disco. | Registrado, sem mudança. |
| 🟢 | `apps/app/.../boards/(components)/CardRunControls.tsx:171` | "Continuar" desabilitado não aponta para o motivo (`aria-describedby`). O motivo aparece logo abaixo, na linha de razão. | Registrado, sem mudança. |
| ✅ | `apps/api/app/(routes)/boards/[id]/cards/[slug]/continue/route.ts` | `requireBoardApi("trigger")` resolve o papel efetivo antes de agir, como `stop` e `run-now`. O card é checado contra o board (`continue-stage.ts:37`). | Sem ação. |
| ✅ | `apps/api/(shared)/lib/orchestrator/continue-stage.ts:52` | Só o dono do runner continua; o dono é conferido antes da disponibilidade, então ninguém descobre se o runner de outra pessoa está online. | Sem ação. |
| ✅ | `apps/api/(shared)/lib/orchestrator/decide.ts:225` | Limite de continuações e janela de 72 h aplicados no servidor por `cardContinueRefusal`, de novo dentro da transação (`planContinue`). Duplo clique cai em `CARD_RUN_ACTIVE`. | Sem ação. |
| ✅ | `apps/api/(shared)/lib/runner/runner-claim.ts:88` | O `claim` só entrega a continuação ao runner gravado em `continuation.runnerId`; a consulta já filtra pelo dono. | Sem ação. |
| ✅ | `apps/api/(shared)/repositories/runner.repository.ts:557` | `continuation` só é gravada com `turn_limit`, execução de card, `sessionId` presente e `lastRun.id === run.id`. O `finish` exige `run.runnerId === runner.id`. | Sem ação. |
| ✅ | `apps/api/(shared)/mappers/run.mapper.ts:315` | `sessionId`, `worktreeId` e `continuation` ficam fora de `RunDTO` e `CardRunDTO`. O card expõe só nome do runner, login do dono, `keptAt` e contagem. | Sem ação. |
| ✅ | `apps/runner/src/job.ts:50` | `resume` validado antes de chegar ao `--resume` e ao caminho do worktree; só vale em job de card. O prompt da continuação é fixo (`session.ts:30`). O `mcp.json` com o token novo fica em `runs/<runId>`, fora do worktree mantido. | Sem ação. |
| ✅ | `apps/api/(shared)/lib/orchestrator/decide.ts:855` | Continuação nunca vira `retry` automático. A transição continua com o orquestrador. | Sem ação. |
| ✅ | i18n | Texto de UI e os cinco `CARD_CONTINUE_*` no dicionário; nenhuma string solta no JSX. | Sem ação. |
| ✅ | comentários | Nenhum comentário cita artefato do fluxo. | Sem ação. |

Segurança (`security-audit`, modo guidance): as fronteiras tocadas são a rota de board, o `finish` e o `claim` do
runner e o argv do `claude`. O dado que vem do runner (`sessionId`) passa pelo schema do contrato na API e por um
regex mais estrito no runner antes de virar argumento. `worktreeId` é gerado pela API. Nenhum segredo novo sai da
API.

UI (`web-design-guidelines`, `review-animations`): o diff não tem animação. O botão usa `Button` do design system,
`aria-label` do dicionário e `type="button"`. A única nota é a do `aria-describedby` acima.

## Correções aplicadas

- `apps/api/(shared)/lib/orchestrator/decide.ts`: `planContinue` passa `command: previous.command` para
  `newRunFor` quando o comando da execução anterior difere do comando da etapa. Com isso o `agent` fica `null`
  nesse caso, como no `retry` de um comando de PR.

## Raio de impacto

- `@repo/kanban-contract`: `RunTrigger` ganhou `continue`, `CardAction` e `InterventionKind` ganharam
  `continue_stage`, `CardLastRun.continuation` e `RunnerJob.resume` são opcionais. Consumidores: API (rota,
  `recordCardAction`, mappers, `claim`, `finish`), app (botões, motivo, linha do tempo, métricas) e runner (`job`,
  `session`, `report`). Os três passam no typecheck.
- `@repo/sdk`: só a ação nova `continueStage`.
- Compatibilidade: runner antigo não manda `worktreeKept`, então nunca nasce continuação para ele. API antiga
  ignora `worktreeKept`. Deploy da API antes do runner, como diz o `STATE.md`.

## Verificar no `/test`

1. **Emulador** (maior risco, sustenta o corte): `finishRun` grava `lastRun.continuation` só com
   `lastRun.id === run.id` e `endReason === "turn_limit"`, e o `complete_stage` do runner chega antes do `finish`.
   Repro: `pnpm --filter api test:emulator` (JDK 21).
2. **`--resume` real numa sessão cortada no meio de uma ferramenta.** Repro: board com `maxTurnsPerStage: 3`, rodar
   `/develop`, clicar "Continuar" e ler `logs/<runId>.jsonl`: a sessão segue sem reler o plano e termina com
   `complete_stage`.
3. **`--max-turns` na retomada** conta só os turnos novos. Mesmo repro: turnos da continuação contra
   `maxTurnsPerStage`.
4. **Sandbox ligado:** o `--resume` acha a sessão quando o runner roda com sandbox. Mesmo repro com
   `sandbox.enabled: true`.
5. **Fluxo de recusas:** segunda continuação → `CARD_CONTINUE_LIMIT_REACHED`; runner parado →
   `CARD_CONTINUE_RUNNER_UNAVAILABLE`; outra pessoa com `trigger` → `CARD_CONTINUE_NOT_OWNED`, sem criar execução.
6. **Espera pelo runner certo:** com dois runners da mesma pessoa, o livre não pega a continuação; com o runner
   certo offline, ela fecha como `no_runner` depois da tolerância de 4 min.
7. **Tela:** fileira de botões em tema claro, escuro e 390 px, no board e no detalhe do card, com "Continuar"
   habilitado, desabilitado por limite e por prazo.
8. **Limpeza:** "Rodar de novo" na mesma máquina remove o worktree guardado; com `keptAt` da marca editado para
   mais de 72 h, o próximo job ou o `start` removem pasta e marca.

## Lacunas de teste

- `runJob` com `keepWorktrees: true` e continuação (do handoff): continua aberta.
- `cli.ts` chamando `sweepKeptWorktrees` ao iniciar (do handoff): continua aberta.
- Nova: `planContinue` com execução anterior de comando de PR deve manter o comando e `agent: null`
  (`orchestratorDecide.test.ts`, bloco `planContinue`).
- Nova: `endRunsWithoutRunner` com continuação, cobrindo o predicado `runner:<id>` (`orchestrator.ts:946`);
  hoje só `ownersWaitingForSlot` tem teste.

## Decisões em aberto

Nenhuma. As decisões tomadas nesta etapa estão no relatório do board.

## Gates estáticos

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api typecheck` | sem erro (rodado de novo depois da correção) |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm check` | sem erro (1554 arquivos) |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando |

A suíte de testes não rodou aqui; é do `/test`.

## Plano de commits

1. `fix(api): keep the original command when continuing a stage`:
   `apps/api/(shared)/lib/orchestrator/decide.ts`
2. `docs(features): turn-limit-resume review`:
   `docs/features/turn-limit-resume/review/review.md`, `docs/features/turn-limit-resume/STATE.md`

## Commits realizados

- `2cb83a00` fix(api): keep the original command when continuing a stage
- o commit `docs(features): turn-limit-resume review` leva este arquivo e o `STATE.md`

Os dois foram enviados para `origin/feat/turn-limit-resume` no fim da etapa, como o modo board determina.
