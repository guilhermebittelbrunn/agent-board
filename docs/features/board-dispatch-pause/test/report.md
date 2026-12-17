# Relatório de teste — board-dispatch-pause

Sem defeito de código. Quatro critérios ficaram 🔒 porque dependem de GitHub real ou de um ciclo rodando.

## Merge com a base pendente

O merge de `origin/main` na branch não entrou: há conflito em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx` e em `packages/internationalization/translations/apps/app/pages/common/boards.ts`. O merge foi abortado e a etapa rodou na branch como estava. Tudo abaixo vale sem a `main`; depois da resolução do conflito, vale uma passada rápida de tela.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 141 arquivos, 1245 testes, passou |
| `pnpm --filter api test` | 150 arquivos, 1975 testes, passou |
| `pnpm --filter @repo/internationalization test` | 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 464 testes, passou |
| typecheck de `app` e `api` | sem erro |
| `pnpm check` | passou |
| `pnpm test` (raiz, sem `--force`) | exit 0, 14 de 14 tarefas; `test:emulator` com 13 arquivos e 181 testes |

A primeira execução do `pnpm test` deu `Timeout starting forks runner` em `api#test`, com os 1975 testes passando. Foi sobrecarga da máquina; a repetição passou. O emulador rodou com JDK 21 (`/opt/homebrew/opt/openjdk@21`), que existia e só não estava no `PATH`.

## Testes criados

- `apps/app/__tests__/boardDispatchPause.test.tsx`: dica do diálogo no singular.
- `apps/app/__tests__/boardActivityItem.test.tsx`: texto "parou 1 execução".

Nenhum teste caro novo. As rotas `pause` e `resume` já tinham `boardDispatchPauseRoutes.test.ts`, e o orquestrador já tinha `orchestratorTick`, `orchestratorDecide` e `orchestratorDispatchPause`.

## Itens "Verificar no /test"

1. Transação da pausa contra `promote` no documento real: confirmado no emulador.
2. WIP 1 com duas runs na fila: confirmado no emulador. `notBefore` vencido: 🔒, só há teste unitário.
3. Comentários acumulados viram um disparo por card: 🔒, exige webhook do GitHub.
4. 403 do viewer pela rede: confirmado (`pause` e `resume` devolvem 403 `BOARD_ROLE_INSUFFICIENT`). Operator com permissão `read` no GitHub: 🔒.
5. Parar em lote dentro de um ciclo: 🔒, a tela de Ciclos não foi aberta.
6. Singular: confirmado no diálogo ("1 rodando agora. Ela para como se você parasse o card."). No texto da Atividade só há teste unitário.
7. Claro, escuro e 390 px: confirmado para faixa, selo e diálogo; "Retomar" fica ao lado do texto, sem corte. Faltam captura do diálogo em claro e do selo em 390 px. Foco do diálogo: 🔒, não medido.
8. Sem polling quando não há run ativa: confirmado. O leitor continuou vendo a faixa 12 s depois da retomada e só a perdeu ao recarregar. Com run rodando, a faixa aparece e some em cerca de 5 s.
9. Contagem de `GET /boards/:id` ao alternar Colunas e Lista: 🔒, não medido.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Singular da copy | fechada (teste criado) |
| `BoardClient` inteiro | fechada na tela (botão no dono, ausente no leitor, faixa no topo); sem teste automático |
| `stopRun` em lote contra o Firestore | aberta como teste; na tela o executor falso parou as duas runs |
| Observador de `boards.detail` | aberta |
| Ciclo, comentários e webhook de PR | abertas (🔒) |
| `<output>` da faixa como segunda região viva | fica para a resolução do merge |

## Evidências de tela

- Pausa sem parar: um único `POST /pause` mesmo com duplo clique.
- Faixa âmbar "Disparos pausados por … em 3 de dez. de 2026, 11:06…"; selo "Board pausado" e cabeçalho "1 rodando · 1 na fila"; detalhe "Análise começa quando alguém retomar".
- Retomada: a faixa some e o cabeçalho passa a "2 rodando · 0 na fila".
- Pausa parando: "2 rodando agora…", botão vermelho, cards "Parado por …".
- Atividade: três textos (pausa, retomada, parada).
- Leitor: sem botões.
- 390 px: faixa em 4 linhas com "Retomar" ao lado.
- API: 403 para viewer; 400 para `stopRuns:"yes"`, chave extra, corpo ausente e JSON quebrado; 413 para corpo de 120 KB (`VALIDATION_FAILED`); 404 para board inexistente; segunda pausa devolve 200 e mantém `pausedAt`; retomar sem pausa devolve 200.
- Cosmético: em 390 px o login do owner quebra no hífen mesmo com `translate="no"`.

Os prints (`01` a `14`) ficam em `docs/features/board-dispatch-pause/test/e2e/`, que o `.gitignore` descarta. O `agent-board-upload` falhou nos 11 envios com `STORAGE_NOT_CONFIGURED`, então eles não chegaram ao board.

## Ambiente

- Pilha própria: app 62649, api 62650, Auth 62651, Firestore 62652, Storage 62654.
- `pnpm stack:down` liberou as portas 62649 a 62656; conferido com `lsof`.
- Estado de dev: duas contas só no Auth do emulador, sem senha. Nada em Firebase real, então `docs/PRE-PRODUCTION.md` não mudou.
