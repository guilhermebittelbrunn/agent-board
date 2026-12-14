# Handoff do develop: resultado da etapa no card

Implementação seguindo o plano sem desvio de decisão (D1–D17). Nada foi commitado.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| Contrato: módulo `stageResult`, `result` no `complete_stage`, `ExecutorReport.result`, `KIT_VERSION` 7 | `packages/kanban-contract/src/stageResult.ts` (novo), `index.ts`, `agentContract.ts`, `run.ts`, `kit.ts` |
| SDK: `stageResults?` no `CardDTO` | `packages/sdk/src/types/board/card.ts` (`CardStageResultDTO`) |
| API: gravação na transação do `finishOnCard` | `apps/api/(shared)/lib/agent-contract/agent-tools.ts` (repassa `event.input.result`), `lib/orchestrator/orchestrator.ts` (`completeRun` e executor de teste), `repositories/run.repository.ts` (`stageResultPatch`, caminho `stageResults.<etapa>`) |
| API: DTO e mapper | `apps/api/(shared)/mappers/card.mapper.ts` (`stageResultDocument`, `toStageResults`) |
| API: MCP e executor de teste | `lib/agent-contract/mcp.ts` (descrição), `lib/orchestrator/fake-executor.ts` (`FAKE_RESULTS`) |
| App: selo no quadro | `boards/(components)/stageResults.ts`, `StageResultBadge.tsx` (novos), `BoardCardItem.tsx` (prop `config`, `CardResult`), `BoardColumns.tsx` |
| App: Lista | `BoardListView.tsx` (slot `md:w-44`, alternador "Ordem do quadro / Resultado", `sortByStageResult` fora de Tarefas e de não prontos) |
| App: detalhe | `CardStageResults.tsx` (novo), `[id]/cards/[slug]/CardDetailClient.tsx` (primeiro filho de `main`, fora de Rascunhos) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`view.sort`, `card.result`, `cardDetail.stageResults`) |
| Kit | `kit/.claude/rules/board-mode.md`, `.claude/rules/board-mode.md` (via `node kit/apply.mjs . --update --yes`), `kit/.kanban/kit-version` e `.kanban/kit-version` (7), digest 7 em `kitSync.test.ts` |
| Docs | `docs/board/CONTRACT.md` (linha do `complete_stage`) |

## Contrato e raio de impacto

- `completeStageInputSchema.result?` (`label` 1–40 após `trim`, `tone` em quatro valores). Consumidores: `callAgentTool` (HTTP e MCP), `completeStage`.
- `CardDTO.stageResults?` é opcional, então as fixtures de teste existentes não quebram. Consumidores: `BoardCardItem`, `BoardListView`, `CardStageResults`.
- `BoardCardItem` ganhou a prop obrigatória `config`; as duas fixtures que o montam direto (`cardPullRequest.test.tsx`, `cycleBadge.test.tsx`) passaram a mandá-la. `BoardColumns` é o único caller de produção.

## Códigos de erro

Nenhum novo. `label` inválido volta o `VALIDATION_FAILED` que já existe em `apiErrors`.

## Desvios

- `applyCompletion` passou do limite de complexidade cognitiva do Biome com o spread inline do plano. Extraí `stageResultPatch` (ao lado de `discardPatch`), sem mudar o comportamento.
- O alternador da Lista expõe `role="radiogroup"` (é o que o Radix emite no `type="single"`), não `group`.
- Mensagens de UI do plano mantidas como estão; sem chave nova além das três do plano.

## Pendências e bloqueios

- O teste do emulador (`orchestratorRuns.emulator.test.ts`, caso "keeps the last result of each stage…") foi escrito e passa no typecheck, mas não rodou: a máquina tem JDK 17 e o `test:emulator` exige 21. O caminho `stageResults.<etapa>` com hífen não está coberto nele, porque as chaves do `SAMPLE_BOARD_CONFIGS.valid` (`analyze`, `develop`, `review`, `test`, `pr`) não têm hífen; o mapper tem um caso com `pr-check`.
- Nenhuma decisão em aberto.

## Validação (instrumento)

- `pnpm --filter @repo/kanban-contract typecheck` e `pnpm --filter api typecheck`, `pnpm --filter app typecheck`, `pnpm --filter @repo/sdk typecheck`, `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: sem erro (depois de `pnpm fix`).
- `pnpm vitest run` em `packages/kanban-contract`: 38 arquivos, 766 testes passando, incluindo `kitSync` com o digest 7 e os casos novos de `result` (40 aceito, 41 recusado, vazio e só espaços recusados, `trim`, `tone` inválido).
- `NODE_ENV=test pnpm vitest run` em `apps/api`: 174 arquivos, 2379 testes passando; `apiErrorCodesTranslated` passa.
- `NODE_ENV=test pnpm vitest run` em `apps/app`: 211 arquivos, 1824 testes passando.
- Testes novos: `cardMapper` (mapa → array ordenado, entrada inválida descartada, corte em 40, documento sem o campo), `agentToolsRoutes` (repasse do `result`, ausência, 41 → 400 sem chamar `completeRun`, descarte recusado não repassa), `agentMcp` (`maxLength: 40` e `enum` no `tools/list`, descrição cita `result`), `fakeExecutor`, `stageResults`, `stageResultBadge` (variante por `tone`, `title`, prefixo `sr-only`, `<b>` como texto), `boardCardItem` (Concluído, Descartados com motivo, sem resultado), `cardStageResults`, `boardListView` (selo, alternador só com resultado, ordem por resultado sem mexer em Tarefas).

## Telas: o que as skills de design decidiram

- Card do quadro: selo único abaixo do título, `Badge` existente (`success`/`warning`/`destructive`/`neutral`), fora de `CardStatusBadges` para aparecer em Concluído e com `runControls`. Sem card novo, sem motion novo. Estados: vazio = nada renderiza; carregando e erro seguem os do quadro.
- Lista: slot de largura fixa no `md+`, alternador com o desenho do `BoardViewToggle`; só aparece com algum resultado no quadro.
- Detalhe: lista de definição (`dl`) com etapa, selo e data; some sem resultado.
- Não houve olhar para tela renderizada; nada foi dito sobre aparência.

## A verificar no `/test`

1. Gravação real: `node apps/api/scripts/fake-executor.mjs script <boardId> <slug> success needs_rework failed` e disparar as etapas; esperado `stageResults` com "Teste · 30/35" (positivo), "Teste · 12/35" (negativo) e nada novo no `failed` (o selo anterior fica). Instrumento: leitura do card na API/Firestore.
2. Rodar `pnpm --filter api test:emulator` com JDK 21 e confirmar o caso novo de `orchestratorRuns.emulator.test.ts` (substituição da mesma etapa, etapa sem `result` não apaga, `at` ISO).
3. `complete_stage` à mão com `agent-token.mjs`: `neutral`, label de 40 e 41 caracteres (41 → 400 `VALIDATION_FAILED`, etapa continua aberta).
4. Quadro: selo só do resultado mais recente, `title` "Etapa: rótulo", leitor de tela com "Resultado de Etapa:"; selo em Concluído e em Descartados com o motivo.
5. Lista: alinhamento do selo entre linhas (`md+`), ordem positivo → atenção → negativo → neutro → sem resultado em Concluído e colunas de etapa, Tarefas intactas, "Ordem do quadro" volta.
6. Detalhe (página e modal): bloco "Resultados" no topo, ordem das colunas, data; ausente em card sem resultado e em Rascunhos.
7. Temas claro e escuro: contraste AA do texto nas quatro variantes; 390 px sem rolagem horizontal e selo truncado com `title` inteiro.
8. Papel `viewer` vê os selos; não membro recebe 404 `BOARD_NOT_FOUND`.
9. Kit: `kitSync` passa (feito); aviso de kit atrasado na Configuração com kit 6 a verificar.

## Lacunas de teste conhecidas

- Emulador com chave de etapa com hífen não coberta (ver Pendências).
- Cards antigos sem `stageResults` não ganham selo (risco aceito na spec).
