# Handoff do develop: números do fluxo (`flow-metrics`)

Nada foi commitado. As mudanças estão no working tree da branch `feat/flow-metrics`.

## Blueprint para arquivos

| Item do plano | Arquivos |
|---|---|
| 10.1 Contrato | `packages/kanban-contract/src/flowMetrics.ts` (novo), `src/run.ts` (`runDurationMs`), `src/index.ts`; testes em `__tests__/flowMetrics.test.ts` e `__tests__/run.test.ts` |
| 10.2 SDK | `packages/sdk/src/types/board/metrics.ts`, `types/board/index.ts`, `actions/boardMetrics/action.ts`, `client/index.ts` (`boardMetrics`) |
| 10.3 API | `apps/api/(shared)/mappers/run.mapper.ts` (importa `runDurationMs` do contrato), métodos `listFinishedSince`, `listPersonEventsSince` e `listDoneSince` nos três repositórios, `(shared)/lib/flow-metrics.ts`, `(shared)/validation/flow-metrics.schema.ts`, `app/(routes)/boards/[id]/metrics/route.ts`, `firestore.indexes.json` (3 índices), `packages/shared/utils/helpers/log.ts` (escopo `flow-metrics`), `__tests__/flowMetricsRoute.test.ts` |
| 10.4 App | `boards/(pages)/[id]/metrics/{page,loading,BoardMetricsClient}.tsx`, `(hooks)/useFindBoardFlowMetrics.tsx`, `(components)/{FlowMetricsPeriodToggle,FlowMetricsSummary,FlowMetricsTables}.tsx` e `flowMetricsRows.ts`, `BoardSectionNav.tsx`, `paths.ts`, `panelTitles.ts`, `queryKeys.ts`; testes `useFindBoardFlowMetrics.test.tsx`, `flowMetricsRows.test.ts`, `boardSectionNav.test.tsx` (ajustado: 6 seções) |
| 10.5 i18n | `translations/apps/app/pages/common/boards.ts` (`nav.metrics`, bloco `metrics`), `routes/index.ts`, `translations/packages/shared/utils.ts` (`FLOW_METRICS_INDEX_MISSING`) |
| 10.6 Docs | `docs/PRE-PRODUCTION.md`, `docs/board/SCREENS.md`, `docs/GLOSSARY.md` |

## Contrato

- `FlowMetrics` e `computeFlowMetrics` vivem em `@repo/kanban-contract`. `BoardFlowMetricsDTO` no SDK é um alias.
- `runDurationMs` saiu do mapper da API e foi para `run.ts`. Quem consome: `toCardRunDTO` (aba Execuções) e o cálculo de tempo médio. A regra não mudou.
- `CARD_ACTION_GROUP` é um `Record<CardAction, ...>`: uma ação nova em `CARD_ACTIONS` deixa de compilar até ser classificada.

## Códigos de erro novos

`FLOW_METRICS_INDEX_MISSING` (503), com copy em `apiErrors`. `pnpm --filter api test flowMetricsRoute apiErrorCodes` passou (9 testes, incluindo `apiErrorCodesTranslated`).

## Desvios

- **Teste de emulador não escrito** (`flowMetricsQueries.emulator.test.ts`, previsto no plano). O ambiente tem Java 17 e o `test:emulator` exige JDK 21; um teste que eu não consegui executar não entrou no gate do CI. Fica como lacuna.
- `computeFlowMetrics` foi dividido em `runMetrics` e `personMetrics` porque o Biome recusa a complexidade da versão única. Mesma regra do plano.
- `BoardMetricsClient` separa o corpo em `MetricsBody` pelo mesmo motivo.
- Os arquivos de teste novos levam `biome-ignore-all noMagicNumbers`, como já fazem `sessionLog.test.ts` e `runSession.emulator.test.ts`.
- As tabelas usam o `Table` do design system, que já rola na horizontal dentro da própria caixa.
- Design: tela montada só com peças que o board já usa (`PageHeader`, `Container`, `Table`, `ToggleGroup`, `Alert`, `Empty`), sem token nem motion novos. Não rodei `hallmark` nem `anti-ui-slop` (decisão do plano); estados carregando, erro, vazio e cheio estão no código.

## Decisões em aberto

Nenhuma. O ciclo agendado (`cycle-schedule`) vai precisar de um campo que o separe do manual em `cycleStarts`.

## Validação

- `pnpm --filter @repo/kanban-contract test`: 29 arquivos, 554 testes passando (uma primeira execução acusou um erro de timer sem relação com a mudança; a segunda e a terceira saíram limpas).
- `pnpm --filter @repo/kanban-contract typecheck`, `pnpm --filter @repo/sdk typecheck`, `pnpm --filter api typecheck`, `pnpm --filter app typecheck`, `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm --filter app test flowMetricsRows useFindBoardFlowMetrics boardSectionNav`: 20 testes passando.
- `pnpm check`: sem erro.

## A verificar no `/test`

Nada abaixo foi medido por mim; não subi app nem emulador.

1. Navegação: a entrada Números aparece no cabeçalho e no menu móvel (390 px) e leva a `/boards/<id>/metrics` com `aria-current="page"`.
2. Período: trocar para 30 dias muda a URL para `?period=30` sem rolar, e a escolha sobrevive ao recarregar; `?period=14` abre em 7.
3. Contas com dados reais (`fake-executor`): arrastar para Análise soma 1 em disparos; falha seguida de sucesso dá 1 falha, "1 de 1" em novas tentativas e tempo médio; responder soma em respostas e não em intervenções; mover para Concluído soma em Concluídas e em movimentos; "6 de 7" dias sem intervenção.
4. Vazio, light, dark e 390 px: zeros com "Nada passou pelo board neste período.", tabelas rolando sem estourar a página.
5. Viewer vê a página inteira; não membro recebe 404 (`curl -i` com cookie de outra pessoa).
6. Primeira visita sem cookie `x-timezone`: servidor calcula em UTC e o cliente refaz uma vez no fuso do navegador (conferir no Network que são 2 chamadas no máximo).
7. As quatro consultas contra o Firestore real: combinação `in` + intervalo + `orderBy`, run ativa fora, comparação de `Timestamp`, `limit` cortando pelos mais recentes. Sem JDK 21 aqui, isto precisa do emulador; o índice composto só se prova em produção (ver `PRE-PRODUCTION.md`).
8. Chegada a Aguardando PR e `truncated`: só cobertos pelo unitário do contrato e pelo teste de rota.

## Lacunas de teste conhecidas

- Teste de emulador das consultas (item 7).
- Nenhum teste de componente para `FlowMetricsSummary`, `FlowMetricsTables` e `BoardMetricsClient`; a lógica testável está em `flowMetricsRows.ts`.
