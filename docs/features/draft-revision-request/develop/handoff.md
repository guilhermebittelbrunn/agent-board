# Handoff: pedir mudança num rascunho de spec já pronto

O blueprint de `analyze/plan.md` está implementado por inteiro, sem commit.

## Blueprint e arquivos

Prefixo: `boards/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Item | Arquivos |
|------|----------|
| 10.1 contrato | `packages/kanban-contract/src/run.ts` (`CardRunActions.revise`, calculado por `canApproveSpec`) |
| 10.2 recusa | `apps/api/(shared)/lib/orchestrator/decide.ts` (`draftFeedbackRefusal`), `orchestrator.ts` (repassa `feedback`) |
| 10.2 herança do pedido | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts` (`usage_limit` e `continue` em `CONTINUES_PREVIOUS`) |
| 10.3 app | `boards/(components)/SpecDraftDetail.tsx`, `TriggerStageDialog.tsx`, `CardRunControls.tsx`, `stageFeedback.ts`, `boards/(validations)/cardEventSchemas.ts` |
| 10.4 i18n | `translations/apps/app/pages/common/boards.ts`, `translations/packages/shared/utils.ts` |
| 10.5 kit | `kit/commands/spec.md`, `.claude/commands/spec.md`, `packages/kanban-contract/src/kit.ts` (10), `kit/.kanban/kit-version`, `.kanban/kit-version`, digest em `__tests__/kitSync.test.ts` |
| 10.6 docs | `docs/board/ARCHITECTURE.md`, `CONTRACT.md`, `SCREENS.md`, `kit/README.md` |

## Contrato

- `cardRunActions` devolve `revise`. Quem lê o campo é só `SpecDraftDetail`; `CardRunControls` monta os botões por nome e ignora o campo.
- `CardRunCommand` e `TriggerKind` ganharam `"revise"`. O `useStageRunDialogs` não mudou: o comando cai no `requestTrigger` que já existia.
- `buildStageFeedbackSchema` e `buildTriggerStageSchema` aceitam `{ required }`.
- O `packages/sdk` não mudou.

## Código de erro

`CARD_DRAFT_FEEDBACK_REQUIRED` (422), com entrada em `apiErrors`.

## Tela

Painel "Rascunho da tarefa": "Pedir mudança" (`Button` `outline`) ao lado do Aprovar, empilhado abaixo de `sm`. O diálogo é o `TriggerStageDialog` com textos próprios e o campo obrigatório. Sem componente, token ou animação novos. Os estados carregando, vazio, erro e cheio do painel já existiam e não mudaram.

## Desvios

- `TriggerStageDialog`: os três mapas por `kind` viraram a função `kindCopy`, que também escolhe rótulo e dica do campo. `TriggerStageDialog` e `planTrigger` passaram do limite de complexidade do Biome, por isso `kindCopy` e `draftFeedbackRefusal`.
- O comentário de `useStageRunDialogs` citado no plano não lista comandos, então ficou como está.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1728 arquivos, sem erro |
| `pnpm turbo run lint typecheck test` | 27 de 27 tasks (19 do cache): `api` 207 arquivos e 2768 testes, `app` 242 e 2179 |
| `pnpm --filter @repo/kanban-contract test` | dentro do turbo, depois de registrar o digest: 45 arquivos e 973 testes |
| `pnpm --filter api test apiErrorCodes` | 2 testes passam |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |

`test:emulator` e `pnpm e2e` não rodaram.

O que os testes unitários medem:

- `run.test.ts`: quando `revise` aparece e quando não.
- `orchestratorDecide.test.ts`: recusa sem texto num rascunho pronto; `failed`, `waiting_input`, interrompido, `drag`, `answer` e etapa comum seguem sem texto; run ativa continua `CARD_RUN_ACTIVE`.
- `agentCardFeedback.test.ts`: o pedido acompanha `retry`, `answer`, `usage_limit` e `continue`.
- `cardRunsRoutes.test.ts`: a recusa sai como 422 com o código (orquestrador mockado).
- `specDraftDetail.test.tsx` e `triggerStageDialog.test.tsx`: presença do botão; vazio e só espaços mostram o erro e não confirmam; o texto confirma aparado.

## A verificar no `/test`

Não houve smoke local: nenhum processo foi subido.

- Os dois botões em 1280 e 390 px, claro e escuro, na página do card e no detalhe sobre o quadro. Ponto a olhar: o Aprovar desabilitado tem uma linha de motivo embaixo, mas o "Pedir mudança" some nesses estados.
- Foco no campo quando a validação falha e de volta ao "Pedir mudança" ao cancelar. Depois do disparo, o foco deve cair no "Parar".
- Fluxo com o executor de teste: fila, Aprovar travado com motivo, pedido na linha do tempo, Aprovar de volta.
- `POST .../runs` real com `{ "stageKey": "spec" }` num rascunho pronto: 422; e o card sem run nem evento novo.
- `viewer` recusado pelo guard da rota.
- A spec aberta se atualiza quando a rodada termina (nova requisição a `GET .../spec`).
- Sem infra externa não dá para ver o agente real editar a spec nem seguir a precedência do trecho do kit.

## Lacunas de teste

- A transação de `enqueueOnCard` não tem caso próprio para a recusa; a prova é a da função pura.
- A suíte `pnpm e2e` não cobre Rascunhos.

## Pendências

Os repositórios importados precisam atualizar o kit (`node kit/apply.mjs <repo> --update`) e recarregar a configuração do board.

## Correção do rótulo do Aprovar cortado

O `/test` reprovou o layout no detalhe sobre o quadro. A linha dos botões virava pela largura da janela (`sm:`), e o painel é bem mais estreito que ela.

- `SpecDraftDetail.tsx:269`: os botões agora seguem a largura do painel, por container query (`@container` com `@md:`). Abaixo de 448 px ficam empilhados e ocupam a largura toda; a partir daí dividem a linha, como antes. O repo já usa container query em `field.tsx` e `card.tsx`.
- `SpecDraftActions.tsx:53`: o botão Aprovar ganhou `h-auto min-h-8 whitespace-normal py-1.5`, para o rótulo quebrar linha quando nem a largura toda basta. O único uso de `ApproveSpecButton` fora do teste é o `SpecDraftDetail` (`grep -rn ApproveSpecButton apps/app`).

Gates: `pnpm check` (1729 arquivos, sem erro), `pnpm --filter app typecheck` (sem erro), `pnpm --filter app test specDraft` (4 arquivos, 29 testes). Nenhum deles mede layout.

A verificar no `/test`, porque não houve smoke:

- as larguras da tabela do `test/report.md`: painel lateral em 640, 700, 768, 800 e 860 px; janela em 768, 800, 860 e 900 px, com o rótulo inteiro;
- 768 px no modo "Janela" (painel de 239 px): rótulo em duas linhas, sem sobra;
- 390 px: empilhados, largura total;
- página inteira e página do card em 1280 px: mesma linha quando o painel tem 448 px ou mais;
- Aprovar desabilitado (motivo embaixo) e carregando, nos painéis estreitos.
