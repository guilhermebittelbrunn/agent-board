# Handoff do develop: modelo e esforço por disparo

O plano foi seguido sem desvio de comportamento. Tudo está no working tree, sem commit nem branch nova.

## Blueprint para arquivos

- **Contrato** (`packages/kanban-contract`): `src/runModel.ts` novo (`runModelChoiceSchema`, `resolveRunModel`, `inheritedModelOverride`), exportado em `src/index.ts`. Teste em `__tests__/runModel.test.ts`.
- **SDK** (`packages/sdk/src/types/board/`): `run.ts` (`modelOverride` em `RunDTO` e `CardRunDTO`; `model?` e `effort?` em `TriggerStageRequest`) e `cardEvent.ts` (`modelOverride` no evento `action`).
- **API** (`apps/api`):
  - `(shared)/validation/run.schema.ts`: `model` e `effort` opcionais no corpo.
  - `(shared)/lib/orchestrator/decide.ts`: `newRunFor` e `planTrigger` recebem `modelChoice`.
  - `(shared)/lib/orchestrator/orchestrator.ts`: `triggerStage` repassa `modelChoice`; `resumeAfterAnswer` herda a troca só quando quem responde é quem disparou.
  - `(shared)/repositories/run.repository.ts`: `applyCompletion` herda via `inheritedModelOverride` (`retry`, `usage_limit`).
  - `(shared)/mappers/run.mapper.ts`: `modelOverride` em `RunRecord`, `NewRun`, `toDTO`, `toRunDTO`, `toCardRunDTO`; helper `modelChoiceOrNull` exportado.
  - `(shared)/mappers/card-event.mapper.ts` e `(shared)/lib/activity-log.ts`: campo no evento de ação.
  - `app/(routes)/boards/[id]/cards/[slug]/runs/route.ts`: passa `modelChoice` e grava o `modelOverride` da run na ação.
  - `discovery-start.ts` e `backlog-audit-start.ts`: `modelOverride: null` (o tipo agora exige o campo).
- **App** (`apps/app/.../boards/`):
  - `(validations)/cardEventSchemas.ts`: `buildTriggerStageSchema` e `TriggerStageFormValues`.
  - `(components)/TriggerStageDialog.tsx`: seção recolhida "Trocar modelo e esforço" com dois `HookFormSelect`, linha de detalhes com a escolha atual e o padrão da etapa, `onConfirm` leva `model`/`effort` só quando diferem da etapa. O formulário foi extraído para o hook `useTriggerStageForm` (o Biome reprovou a complexidade da versão inline).
  - `(components)/StageRunDialogs.tsx` e `(hooks)/useBoardCardCrud.tsx`: repassam `model` e `effort`.
  - `(components)/CardEventItem.tsx`: selo no evento de ação. `(components)/CardRuns.tsx`: fato na run.
- **i18n**: `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`trigger.modelChoice`, `cardDetail.runs.modelOverride`, `cardDetail.timeline.modelOverride`).
- **Docs**: `docs/board/ARCHITECTURE.md`, `DECISIONS.md`, `ACCESS.md`.

## Contrato e raio de impacto

`modelOverride` é obrigatório em `RunDTO`, `CardRunDTO`, no evento `action` e em `NewRun`. Quebraram na compilação e foram ajustados: fixtures de teste da API (`runnerFixtures`, `runMapper`, `runRepository*`, `runSession.emulator`, `orchestratorDecide`) e do app (`cardRuns`, `cardEventItemAction`). Runner e nuvem não mudam: já leem `model` e `effort` da run.

## Códigos de erro

Nenhum novo. Valor fora do enum cai em `VALIDATION_FAILED`, que já existe. `apiErrors` não foi tocado.

## Desvios

- `runDetails` passou a receber um objeto, e o reset do formulário depende de `open` (diálogo aberto ou não) em vez do objeto `request`, por causa das regras de lint. Efeito prático igual: o formulário volta aos valores da etapa a cada abertura.
- Nenhum teste novo em `stageRunDialogs.test.tsx`: o repasse é uma linha e o `TriggerStageDialog` já prova o que `onConfirm` recebe.

## Pendências e decisões em aberto

Nenhuma decisão em aberto. Sem JDK 21 nesta máquina, o teste de emulador não rodou (ver abaixo).

## Validação

- `pnpm turbo run typecheck`: 13 de 13 tarefas passaram.
- `pnpm check`: sem erros.
- `pnpm --filter api test`: 174 arquivos, 2380 testes passando. `pnpm --filter app test`: 206 arquivos, 1802 testes passando (o processo imprimiu "something prevents Vite server from exiting" e o pnpm marcou falha de saída, com todos os testes verdes). `@repo/kanban-contract`: 767 passando; `@repo/sdk` e `@repo/internationalization` passando.
- `pnpm turbo run test` completo falhou em `runner/__tests__/installBin.test.ts` e `design-system/__tests__/dateInputNavigation.test.tsx`, ambos por tempo (30 s e 41 s) com a máquina carregada; não tocam arquivos desta mudança. Não reexecutei isoladamente.
- Cobertura do `apiErrors`: sem código novo; a suíte da API passou inteira.

## A verificar no `/test`

- **Teste de emulador novo.** `apps/api/__tests__/orchestratorRuns.emulator.test.ts` (caso de retry) agora dispara com `modelChoice` e espera `modelOverride` herdado na run `retry`. `pnpm test:emulator orchestratorRuns` falhou aqui com "firebase-tools no longer supports Java version before 21", então não foi executado. Rodar com JDK 21.
- Todo o roteiro da seção 9 do plano, no navegador, em claro, escuro e 390 px: diálogo com a seção fechada, selects preenchidos, linha "padrão da etapa", selo na linha do tempo, fato na aba Execuções, `GET .../runs` com `modelOverride`, viewer recebendo 403 e `"model": "gpt"` recebendo 400. Nada disso foi medido por mim; só os testes de componente (jsdom) cobrem o texto e o `onConfirm`.
- Largura dos dois selects em 390 px (empilham via `sm:grid-cols-2`) e legibilidade do selo: sem medição.
- Comando do runner com `--model opus --effort high`: depende de runner real; por leitura, `runner-job.ts` copia da run e `session.ts` passa os flags.

## Lacunas de teste conhecidas

- `StageRunDialogs` repassando `model`/`effort` à mutation: sem teste dedicado.
- `useBoardCardCrud` montando o corpo do `POST` com `model`/`effort`: sem teste dedicado.
