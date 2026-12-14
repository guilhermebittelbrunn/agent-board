# Relatório de teste: cycle-contention-aware

Modo board, sem `--cycle`. Branch `feat/cycle-contention-aware`. Critérios em `test/criterios-aceite.md`
(10 critérios, todos aprovados).

## Itens de "Verificar no /test"

| # | Item | Veredito | Evidência |
|---|------|----------|-----------|
| 1 | Roteiro da seção 8 no emulador | Confirmado | Depois do sync da amostra, `contendsOn` ficou `["apps/app/board/Board.tsx"]` em `search-cards` e em `keyboard-shortcuts` (o `./` foi normalizado) e `[]` em `dark-theme`. Ciclo "Até 2": `search-cards` e `dark-theme` rodaram; `keyboard-shortcuts` ficou "Aguardando a vez" com "Espera por Busca por texto nos cards: mexem nos mesmos arquivos." Parando `search-cards` pelo card, a linha sumiu e `keyboard-shortcuts` passou a "Rodando". Com concorrência 1, sem linha de espera. |
| 2 | Linha de espera em claro, escuro e 390 px | Confirmado | Em 390 px a página tem `scrollWidth` 390 e a tabela rola dentro da caixa. Contraste calculado a partir dos valores `lab`: cerca de 7,1:1 no escuro e 6,0:1 no claro. |
| 3 | `GET` do ciclo não sobe `revision` | Confirmado | `board.revision` ficou em 14 antes e depois de três recarregamentos; o `updateTime` do documento do ciclo não mudou. |
| 4 | `pnpm --filter app test` completo | Confirmado | 207 arquivos, 1805 testes, sem falha. As 3 falhas da primeira rodada do develop não voltaram. |
| 5 | Ciclo agendado grava `contendsOn` | Confirmado por leitura | `createCycle` é a única origem de itens novos. `boardCyclesRoutes.test.ts` roda o `createCycle` real e confere `items[].contendsOn`. `cycleScheduleRun.test.ts` mocka `createCycle`, então não há teste direto do caminho do agendamento. |

Limite da medição do item 1: não havia runner, então os estágios seguintes ficaram "Na fila" e a saída de
`search-cards` foi simulada pelo botão "Parar" do card. Só o caminho `stopped` foi medido no emulador;
`done`, `failed`, `waiting_input` e `skipped` seguem cobertos só por teste unitário.

## Testes rodados

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 769 passaram |
| `pnpm --filter api test` | 2377 passaram (174 arquivos) |
| `pnpm --filter app test` | 1805 passaram (207 arquivos) |
| `pnpm --filter @repo/internationalization test` | 33 passaram |
| `pnpm --filter api test apiErrorCodes` | 2 passaram |
| `typecheck` de api, app, kanban-contract e sdk | sem erro |
| `pnpm --filter api test:emulator` (JDK 21) | `firestoreRules.emulator.test.ts` com 97 testes passou; 3 testes de `storageUpload.emulator.test.ts` falharam |
| `pnpm test` no root (JDK 21) | falhou nas duas execuções, por ambiente (abaixo) |

Falhas do `pnpm test` do root, todas fora do diff:

- 1ª execução: `runner#test` falhou em 3 testes de `runJob.test.ts` (recusa do sandbox e duas regras de
  `deny`). Isolado, o arquivo passa com 28 testes, e `turbo run test --filter=runner` passa com 417/417.
  O diff não toca `apps/runner`.
- 2ª execução: `api#test` passou com 2377 testes, mas o Vitest abortou com `Timeout starting forks runner`.
  `turbo run test --filter=api` isolado passou.
- `storageUpload.emulator.test.ts`: "An unexpected error has occurred" vindo do emulador de Storage. O diff
  não toca Storage. Não rodei o teste em `main`, então não afirmo que já falhava lá.

O gate do root não fechou verde neste worktree. Fica como follow-up reexecutar `pnpm test` num ambiente
com o emulador de Storage estável antes do merge.

## Testes criados

- `apps/api/__tests__/cardMapper.test.ts`, teste `reads contendsOn and falls back to an empty list when it
  is malformed`: cobre `card.mapper.ts:573` com documento sem `spec.contendsOn` e com valor malformado.
  Nível: mapper unitário, sem mock. 31 testes no arquivo passam.
- Não criei teste de emulador: nenhuma consulta, índice ou regra nova. Para as rotas e os módulos tocados,
  o que já existia (`boardCyclesRoutes`, `cycleReconcile`, `orchestratorDecide`, `cardSync`,
  `cycleMapper`, `cycle.test.ts` e `specFrontmatter.test.ts` do contrato, `cycleProgress`,
  `cycleDetailClient`) cobre o caminho feliz e os de erro.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Mapper do card lendo documento sem `contendsOn` | Fechada (teste acima) |
| Ciclo agendado até o snapshot | Aberta, de propósito: um teste direto pede cerca de 150 linhas de mock para provar o que `newItem` já prova. Vira bloqueante se o agendamento passar a montar itens por conta própria. |
| Card antigo só ganha o campo no próximo sync | Aberta, fora de escopo: não há consulta, índice nem regra nova. |
| Teto de tamanho por caminho no parser | Fora de escopo: muda o contrato do parser. |

## Qualidade visual

Aplicados os critérios de `critique` e `audit` lendo a captura e medindo o DOM; `impeccable detect` e
`sloplint` não rodaram. Notas: acessibilidade 4, tema 4, responsivo 4, densidade 3, estados 3.

- Baixo: em 390 px a coluna "Tarefa" ocupa mais da metade da caixa e empurra as outras colunas para a
  rolagem horizontal. Já era assim antes do diff.
- Baixo: o selo do Next em desenvolvimento cobre o número do item 2 em 390 px. Só existe em dev.

Nenhum achado alto.

## Prints

Em `test/e2e/` (descartados pelo `.gitignore`): `01-uma-por-vez-dark`, `02-concorrencia2-espera-dark`,
`03-pausado-espera-dark-full`, `04-espera-dark-390`, `05-pausado-espera-light-full`,
`06-espera-light-390`, `07-espera-some-apos-search-cards-sair`. As capturas 02, 04, 05 e 06 foram enviadas
ao card com `agent-board-upload`.

## Ambiente

`pnpm stack:up` reservou as portas 53762 a 53769 (app 53762, API 53763, Auth 53764, Firestore 53765,
Storage 53767). `pnpm stack:down` saiu com 0 e `lsof` confirmou as portas livres. A conta de QA existe só
no emulador; nenhuma senha foi gravada em arquivo. Nenhuma conta em projeto real, então
`docs/PRE-PRODUCTION.md` não muda.

## Veredito

Nenhum defeito de código. A funcionalidade se comporta como a spec pede no emulador e nos testes de
unidade. A única ressalva é o gate do root, que falhou por ambiente.
