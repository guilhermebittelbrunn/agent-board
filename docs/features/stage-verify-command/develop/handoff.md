# Handoff: stage-verify-command

Implementação completa do plano, no working tree, sem commit. A dependência `stage-push-check` não foi tocada.

## Blueprint e arquivos

`A/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/`.

| Item | Arquivos |
|------|----------|
| Contrato | `packages/kanban-contract/src/`: `boardConfig.ts`, `boardConfigDiff.ts`, `stageVerification.ts` (novo), `runner.ts`, `index.ts` |
| SDK | `packages/sdk/src/types/board/cardEvent.ts` |
| Run guarda comando, gate e medição | `apps/api/(shared)/`: `mappers/run.mapper.ts`, `lib/orchestrator/decide.ts`, `lib/discovery/discovery-start.ts`, `lib/backlog-audit/backlog-audit-start.ts`, `repositories/run.repository.ts` |
| Claim e heartbeat | `apps/api/app/(routes)/runner/claim/route.ts`, `.../runs/[runId]/heartbeat/route.ts`, `(shared)/lib/runner/runner-job.ts`, `(shared)/repositories/runner.repository.ts` |
| Fechamento e relatório | `apps/api/(shared)/lib/agent-contract/`: `agent-tools.ts`, `stage-verification.ts` (novo), `mcp.ts`; `(shared)/mappers/card-event.mapper.ts`; `(shared)/lib/orchestrator/orchestrator.ts` |
| Runner: executar o comando | `apps/runner/src/`: `stage-gate.ts`, `stage-gate-server.ts`, `stage-gate-hook.ts` (novos), `supervisor.ts`, `leftovers.ts`, `report.ts`, `job.ts`, `session.ts`, `protected-branch-hook.ts` |
| Runner: ligar à sessão | `apps/runner/src/`: `run-job.ts`, `api.ts`, `session-log.ts`; `scripts/stub-agent.mjs` |
| App | `A/StageVerification.tsx` (novo), `A/CardEventItem.tsx`, `A/BoardStagesTable.tsx` |
| i18n | `translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` |
| Docs, kit e este repo | `docs/board/{CONTRACT,IMPORT,ARCHITECTURE,DECISIONS}.md`, `kit/README.md`, `kit/.kanban/board.yml` (exemplo comentado), `.kanban/board.yml` (`verify` em `develop` e `review`) |

## Contrato

- `stages[].verify?: { command (1 a 500), timeoutMinutes (1 a 60, padrão 10) }`. Consumidores: snapshot na run,
  `RunnerJob.verify`, diff de configuração e a tabela de etapas.
- `claim` ganha `verifies`; o heartbeat ganha `verification`. O runner novo manda os dois; a API antiga descarta
  `verifies`.
- O evento de relatório ganha `verification: StageVerificationReport | null` (SDK). Consumidor: `CardEventItem`.

## Códigos de erro

`AGENT_VERIFICATION_PENDING` (409), com copy em `apiErrors`.

## Desvios do plano

- O relato da medição é um método próprio, `api.reportVerification`, e não um quinto parâmetro de `heartbeat`
  (o lint recusa a assinatura).
- `newRunFor` também deixa sem gate a run de um card com `discard.pending`, para a nova tentativa de um registro de
  descarte não passar pelo comando.
- O executor de teste também grava `verification`, para o relatório mostrar "Não medido".
- `protectedBranchHookCommand` virou `nodeHookCommand`, usado pelos dois hooks.
- `formatElapsed` saiu de `run-job.ts` para `report.ts`.
- O `pre` da saída fica dentro de uma `section` com foco, por causa do lint de acessibilidade, com um `biome-ignore`
  no `tabIndex`.
- O servidor do gate só abre imediatamente antes da sessão, para um erro anterior não deixar porta aberta.

Todas são técnicas, nenhuma de produto. Regras: a primeira, a quinta e a sexta por `repo_pattern`; a segunda e a
terceira por `spec`; a quarta e a sétima por `least_impact`.

## Telas

- Relatório da etapa: bloco com selo, duração, comando em mono e "Final da saída" recolhido. Reusa `Badge` e
  `Collapsible`. Estados: passou, falhou, estourou o tempo, não medido; sem `verify`, o bloco não aparece.
- Configuração do board: segunda linha sob o comando na tabela de etapas. Sem controle novo.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run lint typecheck test` | 27 de 27 tasks. api 2782, app 2178, kanban-contract 977, runner 493, auth 211, design-system 176; demais verdes |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |
| `pnpm check` (depois dos docs) | 1737 arquivos, sem correção |
| `pnpm --filter @repo/kanban-contract test` (depois dos docs) | 977 de 977 |
| Parse dos dois `board.yml` com `parseBoardConfig` (teste temporário, removido) | válidos; o deste repo traz `verify` em `develop` e `review` |

Não rodei `test:emulator`, não subi servidor e não abri o browser.

## A verificar no `/test`

- Runner e `claude -p` reais: etapa que falha, corrige e passa; etapa que falha sempre.
- Se hook que sai com código 1 bloqueia com `onFailure: "block"` (o plano só mediu o estouro de tempo).
- Sessão em que um subagent chama `complete_stage`.
- Parar pelo board durante a verificação: nenhum processo sobra em 40 s. Repetir com o segundo Ctrl+C.
- Verificação de 200 s sem `runner_lost`.
- Contador de recusas em zero depois de uma recusa do gate.
- Telas em claro, escuro e 390 px nos cinco estados (gravar eventos de relatório no emulador com `verification`).
- Linha da tabela de etapas e "{coluna}: verificação" depois de "Recarregar configuração".
- Tempo do comando deste repo contra `timeoutMinutes: 10`, com uma vaga e com duas.

## Lacunas de teste

- Os arquivos `*.emulator.test.ts` receberam só ajuste de tipo e não rodaram; a gravação da medição no Firestore não
  tem teste contra o emulador.

## Pendências de infra

1. Publicar API e app.
2. Depois, `pnpm --filter runner install-bin` em cada máquina.
3. Depois do merge, "Recarregar configuração" no board.

Sem variável de ambiente, índice ou regra nova. PRs abertas que mexem em `run-job.ts`, `agent-tools.ts` e na
assinatura do heartbeat podem conflitar (#114, #116, #125, #126, #130, na data do plano).

## Retrabalho: anel de foco da caixa "Final da saída"

O `CollapsibleContent` recorta o que passa da sua borda (`overflow-hidden`) e tem o mesmo tamanho da `section`, então
o anel de 2 px desenhado por fora sumia. A `section` em `A/StageVerification.tsx` ganhou `focus-visible:ring-inset`,
que desenha o anel por dentro. O componente do design system ficou como estava, e não achei no app nem no design
system outro padrão para este caso.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1737 arquivos, sem correção |
| `pnpm --filter app exec vitest run cardEventItem` | 2 arquivos, 38 de 38 |

A verificar no `/test`: o anel aparece nos quatro lados quando a caixa recebe foco com Tab, em claro, escuro e 390 px,
inclusive com a saída rolada. Os testes rodam em jsdom, que não calcula layout.

