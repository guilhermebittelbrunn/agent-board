# Handoff do develop: falha da etapa explicada

Plano: [`../analyze/plan.md`](../analyze/plan.md). Base `origin/main` já mergeada em `60d3f6cd`. Nada commitado.

`boards/` abaixo é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| 10.1 contrato | `packages/kanban-contract/src/failure.ts` (novo: `describeFailure`, `cliErrorSchema`, `reportedCliError`), `index.ts`, `agentContract.ts` (`cliError`), `run.ts` (`CardLastRun.cliError`, `executor`, `triggeredBy`) |
| 10.2 SDK | `packages/sdk/src/types/board/run.ts` (`CardRunDTO.cliError`) |
| 10.3 runner | `apps/runner/src/turns.ts`, `supervisor.ts`, `run-job.ts`, `scripts/stub-agent.mjs` (`STUB_CLI_ERROR`) |
| 10.4 API | `agent-tools.ts`, `orchestrator.ts`, `decide.ts`, `run.mapper.ts`, `card.mapper.ts` (em `apps/api/(shared)/`) |
| 10.5 faixa | `boards/(components)/cardFailure.ts` e `CardFailureNotice.tsx` (novos), `CardRunControls.tsx`, `cardRunReason.ts`, `SpecDraftDetail.tsx`, `BoardClient.tsx`, `CardDetailClient.tsx`, `paths.ts` (`scheduledTasks`, `stageSettings`) |
| 10.5 registro por endereço | `linkedRun.ts` e `useOpenRunLog.ts` (novos), `CardContentTabs.tsx`, `CardRuns.tsx` |
| 10.5 lista de execuções | `cardRunLabels.ts` (`runOutcomeLabel` usa `describeFailure`) |
| 5.5 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` |
| 10.6 docs | `docs/board/CONTRACT.md`, `ARCHITECTURE.md`, `SCREENS.md`, `docs/design/README.md` |

## Contrato e quem consome

- `describeFailure`: `cardRunReason`, `cardFailureOf` e `runOutcomeLabel`, todos no app.
- `complete_stage.cliError` (opcional, `.catch(undefined)`): enviado pelo runner, lido em `agent-tools.ts`. Não entra em repetição, transição nem trava de runner.
- `CardLastRun` ganhou três campos opcionais. `CardRunDTO.cliError` é obrigatório (`string | null`), e por isso as fixtures de `RunRecord` e de `CardRunDTO` nos testes ganharam o campo.
- `CardRuns` passou a ser controlado (`openRunId`, `onOpenRun`, `focusRunId`). O único consumidor é `CardContentTabs`.
- `lastRunOf` aceita `executor` e `triggeredBy` opcionais no `run`, para o `stopOnCard`, que só tem `id` e `stageKey`.

## Códigos de erro

Nenhum `error.code` novo e nada em `apiErrors`.

## Telas

- Card falho (quadro, detalhe, rascunho): a faixa usa `Button`, `buttonVariants` e a receita `border-destructive/30 bg-destructive/5` do `CardNextStep`. Estados cobertos: com ação sugerida, sem ação, só leitura, falha de outra pessoa. Sem animação, ícone ou cor nova.
- Aba Execuções: mesmo texto do título da faixa; o item ligado pelo endereço abre e recebe foco.

## Desvios do plano

- Com faixa, a fileira de botões e a linha de motivo antigas não renderizam; os botões ficam dentro da faixa, com o mesmo `data-run-controls`.
- `useOpenRunLog` só troca o endereço quando não há painel aberto **e** o caminho é o do card. Só o caminho não bastaria: o `pushState` do painel também sincroniza o `usePathname` para o endereço do card.
- `clearLinkedRun` tira só o parâmetro `run` e mantém o resto da busca (`artifact`, `path`).
- O foco do item ligado vem de um `ref` de callback no `AccordionTrigger`, sem `useEffect`.
- O lint de complexidade pediu três extrações: `createCliErrorReader` (supervisor), `reportedByCli` (run-job) e `RunBadges` (`CardRunControls`).

## Decisões tomadas sem você

As 14 do plano (seção 11) valem. No develop surgiram duas, técnicas:

| Decisão | Regra |
|---------|-------|
| `clearLinkedRun` preserva os outros parâmetros da URL | menor impacto |
| Não fazer o smoke local; a passada de browser fica inteira no `/test` | política (`cycle-policy.md` §3.1) |

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1736 arquivos, sem erro |
| `pnpm --filter <app\|api\|runner\|@repo/kanban-contract\|@repo/sdk\|@repo/internationalization> typecheck` | sem erro |
| `pnpm turbo run test` | 13/13 tasks. contrato 46 arquivos/988 testes, runner 31/473, api 207/2766, app 244/2191 |
| `pnpm --filter api test apiErrorCodes` | 2/2 |

`cardReadBudget.test.ts` passou sem edição (roda na suíte da API e não aparece no `git status`). O teste que percorre `RUN_END_REASONS` é `packages/kanban-contract/__tests__/failure.test.ts`.

`pnpm test:emulator` e `pnpm e2e` não rodaram: não há consulta, índice nem regra nova.

## A verificar no `/test`

Nada abaixo foi visto em browser nem num `claude -p` real; não houve smoke.

1. Stream real com erro (por exemplo, credencial inválida num ambiente de teste): conferir o campo `error` da mensagem `assistant` e o `is_error` do `result`. A leitura vem da documentação, e o stub a imita.
2. F1 a F6 da seção 8 do plano. `STUB_CLI_ERROR=server_error`, `authentication_failed` e um código inventado.
3. "Ver registro da sessão" no painel em modo lateral e modal: o `onOpenAutoFocus` do painel pode tirar o foco do item quando as execuções já estão em cache.
4. O mesmo botão a partir do quadro, do painel já aberto, da página do card e no celular; Voltar e Avançar depois.
5. Trocar de aba e abrir ou fechar itens à mão: `Tabs` e `Accordion` agora são controlados.
6. Contraste da frase sobre `destructive/5` nos dois temas.
7. Coluna do quadro e 390 px com três botões ("Ver registro da sessão", "Continuar", "Rodar de novo"); clicar no link de um card arrastável.
8. Página do card com `?run=` aberta direto pela URL (`useSearchParams`), inclusive num `build && start`.

## Lacunas de teste

- `BoardClient`, `CardDetailClient` e `SpecDraftDetail` passando `currentUserId`: nenhum teste novo confere o repasse.
- Foco dentro do painel (item 3).

## Pendência fora do código

Atualizar o runner em cada máquina depois do merge (`pnpm --filter runner install-bin`). Até lá os erros da CLI aparecem como "Etapa terminou em falha".
