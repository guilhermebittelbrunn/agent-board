# Relatório de teste — stage-executor-choice

Resultado: sem defeito de código bloqueante. Há itens que só se medem com runner e tarefa agendada reais; ficam 🔒.

## Verificar no `/test` (lista do review)

| # | Item | Veredito |
|---|------|----------|
| 1 | Nuvem com runner online | Parcial. No emulador, escolher Nuvem gravou o pedido e a linha do tempo mostrou "disparou a etapa na nuvem". A aba Execuções mostrou "Executor de teste", porque o emulador troca a nuvem por `fake`. A promoção para a nuvem real e o disparo da tarefa agendada: 🔒. |
| 2 | 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE` com o diálogo aberto | 🔒 na UI (o emulador serve qualquer pedido). Coberto por `stageRunDialogsExecutorChoice.test.tsx` e `cardRunsRoutes.test.ts`. |
| 3 | A60, espera de vaga sem `no_runner` | 🔒, falta runner real. Coberto por `runnerClaim.test.ts` e `runnerClaimTransaction.test.ts` com Firestore falso. |
| 4 | Herança da escolha | Confirmada em teste. No navegador, a etapa seguinte (`transition`) nasceu sem sufixo na linha do tempo, ou seja, em Automático. |
| 5 | Ciclo | Parcial. O detalhe mostrou a queda para Automático com o motivo. A troca de `until` só tem teste de unidade, porque o `board.yml` do seed não tem etapa `runners: [local]`. Ver achado 1. |
| 6 | Descoberta na nuvem | 🔒. Criada uma descoberta em Automático; o clique no rádio "Nuvem" da Nova descoberta não mudou a seleção (pode ser limite do `agent-browser`). `newDiscoveryForm.test.tsx` cobre a escolha. |
| 7 | `viewer` sem `GET /executor-options` | Confirmado em teste; não percorrido no navegador. |
| 8 | Layout claro, escuro e 375 px | Confirmado. O esqueleto de carregamento passou rápido demais para captura; `role="status"` está coberto por `triggerStageDialog.test.tsx` e leitura do código. |

## Testes

- app: 180 arquivos, 1533 testes, passou. Mais 2 testes novos em `newCycleClient.test.tsx` (13 testes no arquivo, passou).
- api: 155 arquivos, 2092 testes, passou. `apiErrorCodes`: 2 testes.
- `@repo/internationalization`: 33. `@repo/kanban-contract`: 565. `@repo/sdk`: 16. Todos passaram.
- Typecheck de app, api, kanban-contract e sdk: sem erro.
- `pnpm check`: limpo, 1375 arquivos.
- `pnpm test` na raiz: falhou só em `api#test:emulator`, porque neste ambiente só o emulador de Firestore respondia nas portas padrão. Os outros 12 tasks passaram.
- `pnpm stack:run pnpm test` com JDK 21: 14/14 tasks, exit 0; `test:emulator` da api: 14 arquivos, 189 testes.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Teste do `viewer` no `newCycleClient` | Fechada (teste criado). |
| `claimNext` contra o emulador | Aberta, follow-up. |
| Rota da descoberta com Runner local e runner sem `discovery` | Aberta, baixo valor. |
| `CycleExecutorPlan` sem teste isolado | Fora de escopo: coberto pelo `newCycleClient`. |
| Descoberta na nuvem sem as travas do runner | Aberta. É decisão de produto. |

## Achados

1. 🟡 No emulador, o plano do Novo ciclo diverge do gravado: a tela mostrou 5 etapas em "Nuvem", e o ciclo gravou 5 em Automático ("sem tarefa agendada"). `executorOptionsFor` trata o emulador como servindo nuvem; `checkCycle` (`apps/api/(shared)/lib/orchestrator/cycle.ts`) lê só as tarefas reais, e o 409 é pulado por `isEmulated()`. Em produção as duas leituras coincidem. Não bloqueia.
2. 🟢 No Novo ciclo, clicar direto no rádio "Nuvem" não marcou a opção; clicar no rótulo ou usar as setas funcionou. Não confirmado como defeito.

## Validação visual

- Feita com `agent-browser` em tema claro, escuro e 375 px: diálogo de disparo, Novo ciclo, detalhe do ciclo, Nova descoberta e aba Execuções.
- Pilha própria nas portas 49980 a 49987; `pnpm stack:down` saiu com exit 0 e liberou todas.
- 10 prints enviados ao board com `agent-board-upload`. Os arquivos ficam em `test/e2e/` (gitignored).
- Login com contas do emulador; nada persistido fora dele.

### Qualidade visual

- Sem achado alto. `impeccable critique/audit` não rodou; a passada foi a conferência de layout acima.
- Baixo: `CycleExecutorPlan.tsx` repete a mesma frase longa cinco vezes quando todas as etapas caem em Automático.

## Pendências

- Medir com tarefa agendada real: disparo em Nuvem, descoberta na nuvem e o 409 pela UI (vai para `docs/PRE-PRODUCTION.md`).
