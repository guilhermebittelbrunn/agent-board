# Handoff: interrupted-stage-resume

O disparo automático (`usage_limit` e `retry`) agora leva `continuation`. Não há rota, estado de card nem `error.code` novo, então `apiErrors` não muda.

## Blueprint e arquivos

| Item | Arquivos |
|---|---|
| 10.1 contrato | `kanban-contract/src/runResume.ts` (novo), `runner.ts`, `run.ts`, `stageEstimate.ts`, `index.ts` |
| 10.2 SDK | `sdk/src/types/board/run.ts` |
| 10.3 decisão | `api/(shared)/lib/orchestrator/automatic-resume.ts` (novo), `decide.ts` |
| 10.3 fechamento e `finish` | `repositories/run.repository.ts`, `repositories/runner.repository.ts`, `mappers/run.mapper.ts`, `mappers/card.mapper.ts`, rota `finish` |
| 10.3 espera e soltura | `lib/runner/runner-claim.ts`, `orchestrator.ts`, `executor-choice.ts`, rotas `claim` e `heartbeat`, `runner-job.ts`, `agent-card-view.ts`, `stage-estimates.ts` |
| 10.3.9 linha do tempo | `retry-events.ts`, `runner-finish.ts` |
| 10.4 runner | `src/resume.ts` (novo), `run-job.ts`, `session.ts`, `supervisor.ts`, `poll.ts`, `scripts/stub-agent.mjs` |
| 10.5 app | `boards/(components)/nextStepOf.ts`, `cardRunLabels.ts`, `CardRuns.tsx` |
| 10.6 i18n | `translations/apps/app/pages/common/boards.ts` |
| 10.9 docs | `docs/board/{CONTRACT,ARCHITECTURE,DECISIONS}.md`, `docs/SETUP.md` |

## Contrato

Todos os campos são opcionais: `RunnerJob.resume.reason`, `resumeFailed` no `finish`, `endReason` na resposta do heartbeat, `CardActiveRun.continuesOn` e `CardRunDTO.resume`. Quem consome é o runner (os três primeiros) e o detalhe do card no app.

No Firestore entram `continuation.reason`, `continuation.runnerName`, `timeoutResumes`, `previousRunId` e `resumeFailure`, sem backfill, índice ou regra.

## Desvios do plano

- `resumePrompt` ficou em `session.ts`, ao lado de `CONTINUE_PROMPT`, para não criar import circular com `resume.ts`.
- `automaticResume` nasceu em arquivo próprio (`automatic-resume.ts`), que o plano previa como alternativa.
- O runner importa os tipos do contrato só como tipo, sem cópia de constantes. `runnerConstants.test.ts` não mudou.
- `startNote` manteve o texto "continuou a sessão de".
- A nota do claim por outro runner é assinada pelo board (`appendBoardUpdate`), sem `runId`.
- `finishMarkdown` também escreve o motivo do teto por prazo quando o `finish` chega depois do fechamento.

## Merge de teste

Medido com `git merge-tree --write-tree` sobre um commit temporário fora de qualquer branch:

- `feat/failure-diagnosis`: conflito em `apps/runner/src/supervisor.ts`;
- `feat/run-steering`: conflito em `card.mapper.ts`, `runner.repository.ts`, rota `heartbeat`, `stub-agent.mjs`, `run-job.ts`, `supervisor.ts`, `CONTRACT.md`, `kanban-contract/src/run.ts` e `runner.ts`;
- `feat/agent-config-from-base`: sem conflito.

Se `feat/run-steering` entrar antes, vale medir de novo a detecção de "sessão não abre".

## Validação

| Comando | Resultado |
|---|---|
| `pnpm check` | 1732 arquivos, sem correção pendente |
| `pnpm turbo run typecheck` | 13 de 13 |
| `pnpm --filter api test:emulator` (JDK 21) | 23 arquivos passaram, saída 0 |
| `pnpm turbo run test` | 13 de 13 tarefas; api 208 arquivos, runner 31, app 242 |
| `vitest run` de `supervisor`, `runJob`, `poll`, `session` no runner | 140 passaram |
| `vitest run cardNextStep cardRun` no app | 96 passaram |

`apiErrorCodes` não foi rodado à parte: não há código novo, e a suíte da API inteira passou.

Comportamento coberto por teste:

- ligação no `finish`, `continuesOn` no card, `finish` antes do fechamento e card parado (`runFinishContinuation.emulator.test.ts`);
- teto por prazo, janela de 72 h, soltura em 15 min e `no_runner` em 19 min (`automaticResume.test.ts`);
- mesma sessão com arquivo sem commit, sessão que não abre e pasta apagada (`runJob.test.ts`, com o stub);
- `endReason: "timeout"` vira `deadline` (`supervisor.test.ts`).

## A verificar no `/test`

Nenhum servidor subiu nesta etapa.

- Detalhe do card em claro, escuro e 390 px: espera do limite de uso, repetição por prazo e espera do runner com `continuesOn`, sem runner online, e Execuções com "Continuou" e cada motivo de recomeço.
- Fechamento por `timeout` depois do `finish` cria a próxima já ligada (R2 inteiro). O emulador prova só que o `finish` grava pasta e sessão.
- Claim por outro runner depois dos 15 min: o trabalho chega sem `resume` e a nota aparece na linha do tempo.
- "Rodar agora" numa retomada mantém o vínculo, e os 15 min contam do clique.
- Com pouco disco, o `poll` apaga as pastas vencidas.
- `--resume` real de uma sessão morta por SIGTERM no meio de uma ferramenta, e sob sandbox.

## Lacunas de teste

Sem teste próprio: `poll` com pouco disco, nota do claim abandonado, `endReason` na rota de heartbeat, `runResumeLabel` e `resume` no `toCardRunDTO`, textos novos de `retry-events` e `runner-finish`.

## Pendências

Infraestrutura: nada a criar. No deploy, a API sobe antes de atualizar o runner em cada máquina. O custo de uma sessão retomada segue sem medição (plano, 4.10).
