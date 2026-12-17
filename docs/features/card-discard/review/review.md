# Revisão: card-discard

## Branch

`feat/card-discard`, reutilizada. O nome veio do board (modo board, dentro de um ciclo) e a branch já estava
em dia com `origin/main`. Passou no regex de validação do `git-commits.md` (`branch OK: feat/card-discard`).
Nada renomeado, nada criado.

## Escopo lido

`git diff origin/main...HEAD` (100 arquivos) e o `develop/handoff.md`. O plano só foi consultado onde o
handoff não bastava; a spec, para conferir papel exigido, ciclo e sync.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `apps/api/(shared)/lib/card-discard-rules.ts:36` | A etapa de registro (`discard.via`) de um descarte já pendente que reportasse `discarded` em vez de `success` era recusada com `AGENT_DISCARD_NOT_ALLOWED` quando o board não tem `discard.byAgent`. A run fechava como `failed` sem nova tentativa e o card ficava parado em "Descartando". O `resolveDiscard` do contrato já trata `discarded` nessa etapa como sucesso, então a recusa contrariava a própria transição. | Corrigido: card com descarte pendente na etapa `via` passa direto pela checagem. |
| 🟡 | `apps/app/.../(components)/ReopenCardDialog.tsx:95` | O aviso "A etapa de onde ele saiu não existe mais no board.yml" aparecia para todo card sem etapa de origem, inclusive o descartado de Tarefas, que nunca teve etapa. | Corrigido: o aviso só aparece quando havia etapa de origem e ela sumiu do config. |
| 🟢 | `apps/app/.../(components)/useCardDiscardDialogs.tsx:49` | O anúncio para leitor de tela de "o board vai rodar {stage}" usava a chave da etapa (`graduate`) e não o nome da coluna. | Corrigido: usa `column` do config, com a chave como reserva. |
| 🟢 | `apps/app/.../(components)/CardEventItem.tsx:98` | A linha do tempo mostra a chave da etapa nos eventos `discarded`/`reopened`, porque o componente não recebe o config. Desvio já registrado no handoff. | Mantido. Corrigir exige passar o config por `CardTimeline`; fica para depois. |
| 🟢 | `apps/app/.../(components)/cycleProgress.ts:33` | Card descartado dentro de um ciclo aparece com todas as células pendentes na tabela de progresso do ciclo. O item do ciclo fecha como `stopped`, então o resultado do item está certo; só as células ficam neutras. | Mantido, sem impacto no fluxo. |
| ✅ | `apps/api/app/(routes)/boards/[id]/cards/[slug]/discard/route.ts`, `reopen/route.ts` | As duas rotas usam `requireBoardApi("trigger")` (papel efetivo `operator` ou acima, o mesmo de `canTriggerStages` na UI), validam o corpo com o schema do contrato e buscam o card por `findBySlug(ctx.board.id, …)`, no escopo do board. As regras de recusa rodam de novo dentro da transação do repositório. | Nada a fazer. |
| ✅ | `apps/api/(shared)/lib/card-sync.ts` + `backlogPlacement` | `backlogPlacement` devolve `null` para a raia `discarded`, então o sync não move card descartado. Há teste novo em `cardSync.test.ts`. | Nada a fazer. |
| ✅ | `apps/api/(shared)/lib/orchestrator/cycle.ts:53` | `isCycleCandidate` exige `lane === "tasks"`: card descartado não entra em ciclo. `planTrigger` recusa qualquer disparo em card descartado e, com descarte pendente, só aceita a própria etapa de registro. | Nada a fazer. |
| ✅ | `packages/kanban-contract/src/pullRequest.ts` + `settlePullRequest` | Merge ou fechamento da PR de um card com descarte pendente leva a Descartados (`recorded` `true` ou `false`) por `finishDiscard`, transacional e idempotente. | Nada a fazer. |

### Segurança (security-audit, modo guidance)

Fronteiras olhadas: pessoa com papel abaixo de `operator` nas rotas novas (barrada pelo guard), agente com
`runToken` de outro card (o contexto vem do token, e o descarte só age em `ctx.card`), agente de board sem
`discard.byAgent` (recusado, e a run fecha como `failed` sem nova tentativa) e o motivo digitado por uma
pessoa chegando ao agente pelo `get_card` (vai como dado, até 300 caracteres, e a UI o renderiza como texto,
sem markdown). Nenhum achado confirmado. O `AgentCardView` não expõe `userId` nem `login` de quem descartou,
só `by: "agent" | "person"`.

### UI (web-design-guidelines, só leitura)

Coluna recolhida com `aria-expanded`, `aria-label` com a contagem e foco devolvido ao botão certo depois de
abrir ou recolher. Os diálogos usam `type="button"` no cancelar e `variant="destructive"` no confirmar do
descarte. O fechamento é bloqueado enquanto a mutação roda. Não há animação nova no diff.

## Correções aplicadas

- `apps/api/(shared)/lib/card-discard-rules.ts`: `agentDiscardRefusal` lê `card.discard` e não recusa o
  `discarded` da etapa de registro de um descarte pendente.
- `apps/app/.../(components)/ReopenCardDialog.tsx`: o aviso de etapa removida só aparece quando o card tinha
  etapa de origem.
- `apps/app/.../(components)/useCardDiscardDialogs.tsx`: o anúncio de descarte pendente usa o nome da coluna.

## Raio de impacto

- `CardLane` ganhou `discarded`, `STAGE_OUTCOMES` ganhou `discarded` e `RUN_TRIGGERS` ganhou `discard`.
  Os `switch` e `Record` exaustivos em API, app, runner e e2e foram ajustados; o typecheck dos workspaces
  afetados passa.
- `CardDTO.discard` é campo novo e obrigatório no SDK. Os fixtures de teste do app foram atualizados.
- `AgentCardView` ganhou `card.discard` e `run.trigger`, lidos pelos agentes no `get_card`.
- `board.yml` aceita o bloco `discard`, e o kit passou para a versão 5. Repositórios importados precisam
  aplicar o kit 5 para o agente poder descartar.
- O `toLane` da notificação `card_moved` passou a ser `CardLane`, e `lanes.discarded` existe no dicionário.

## Verificar no `/test`

1. **Etapa de registro reportando `discarded` (correção desta revisão).** Board com `discard.via` e sem
   `byAgent`; descartar um card pela UI; no executor falso, fazer a etapa `via` terminar com `discarded`.
   Esperado: o card vai para Descartados (ou fica "Descartando", idle, se a etapa abre PR), sem 403.
2. **Fluxo com `discard.via` e PR.** Descartar, deixar a etapa abrir a PR, mergear (`feat/qa-pr-merged`) e
   conferir Descartados com `recorded: true`; repetir fechando sem merge (`feat/qa-pr-closed`) e conferir o
   aviso `notRecorded` no banner.
3. **Descarte pelo agente** com `FakeOutcome` `discarded`, com e sem `byAgent`. Sem `byAgent`: 403
   `AGENT_DISCARD_NOT_ALLOWED`, run `failed`, sem nova tentativa.
4. **Papel `viewer`**: não vê Descartar nem Reabrir; `POST .../discard` e `.../reopen` com cookie de viewer
   respondem 403.
5. **Card em ciclo**: descartar um card que espera a vez num ciclo; o item fecha como `stopped`, o ciclo
   segue com os outros e o card não volta a ser pego.
6. **Reabrir**: para a etapa de origem e para Tarefas, com `retries` e `reworkLoops` zerados e o card
   parado. Reabrir um card descartado de Tarefas não deve mostrar o aviso de etapa removida.
7. **Página do card descartado**: nenhum controle de execução (rodar de novo, próximo passo) aparece. Pela
   leitura, `cardRunActions` devolve nada para `lane` `discarded` e `stageKey` `null`, mas `CardNextStep`
   não foi percorrido.
8. **Visual**: coluna Descartados recolhida e aberta, diálogos e banner em tema claro, escuro e celular.

## Lacunas de teste

- Recusa de `discarded` em run de descoberta e de auditoria: **continua aberta**.
- Transações de `discard`, `reopen` e `finishDiscard` contra o emulador: **continua aberta**.
- Teste de componente para `DiscardedColumn`, diálogos e banner: **continua aberta**.
- Nova: `agentDiscardRefusal` não tem caso para "descarte pendente + etapa `via` + `byAgent` desligado".
  **Aberta**, cabe em `agentToolsRoutes.test.ts`.

## Decisões em aberto

Nenhuma. As três correções seguem o comportamento que o contrato já define.

## Gates estáticos

- `pnpm --filter api typecheck`, `pnpm --filter app typecheck`, `pnpm --filter @repo/kanban-contract typecheck`,
  `pnpm --filter @repo/sdk typecheck`: sem erro.
- `pnpm check`: 1474 arquivos, sem problema.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes, passou.
- A suíte de testes não foi rodada aqui (é do `/test`). Os números do handoff valem para o código antes das
  três correções.

## Plano de commits

1. `fix(api): accept discarded outcome from the record stage of a pending discard`
   `apps/api/(shared)/lib/card-discard-rules.ts`
2. `fix(app): show removed-stage notice and stage name only when they apply`
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ReopenCardDialog.tsx`,
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useCardDiscardDialogs.tsx`
3. `docs(features): card-discard review`
   `docs/features/card-discard/review/review.md`, `docs/features/card-discard/STATE.md`

## Commits realizados

- `57574b37` fix(api): accept discarded outcome from the record stage of a pending discard
- `592830ef` fix(app): show removed-stage notice and stage name only when they apply
- este registro, em `docs(features): card-discard review`

Os commits foram enviados para `origin/feat/card-discard` no fim da etapa, pelo disparo do board.
