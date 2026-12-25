# Relatório de teste: o board segue andando sem ninguém com ele aberto

Branch `feat/unattended-board-clock`. Nenhum defeito de produção encontrado. Três arquivos de teste mudaram, no
working tree.

## Gates

JDK 21 (Zulu) exportado, sem `--force`.

| Comando | Resultado |
|---|---|
| `pnpm turbo run lint typecheck test` | 27 de 27 tarefas, 0 em cache |
| `pnpm stack:run pnpm test` (é o `pnpm test` do root, com emulador) | 14 de 14 tarefas, 13 em cache do passo anterior; `test:emulator` rodou de fato |
| `pnpm stack:run pnpm e2e` | 25 de 25 em 5,3 min, sem retentativa |
| `pnpm check` | 1732 arquivos, sem erro |

| Workspace | Testes |
|---|---|
| `api` | 2793 em 210 arquivos |
| `api` (emulador) | 224 em 23 arquivos |
| `app` | 2171 |
| `kanban-contract` | 965 |
| `runner` | 466 |
| `auth`, `design-system`, `security`, `shared`, `analytics`, `e2e`, `next-config`, `internationalization`, `sdk` | 211, 176, 65, 51, 41, 40, 34, 33, 16 |

`apiErrorCodes` não se aplica: não há `error.code` novo (o arquivo roda dentro da suíte da `api`).

## Testes criados

| Arquivo | Caso | Nível |
|---|---|---|
| `apps/api/__tests__/boardClock.test.ts` | o minuto da memória conta do fim do movimento, não da chamada. Sem a regravação em `board-clock.ts` o caso falha (conferido removendo a linha e restaurando) | unit |
| `apps/api/__tests__/cronSweepResilience.test.ts` (novo) | falha comum num board durante a varredura do cron, com o `tickSafely` real: o board seguinte é movido e o log leva só o nome do erro | rota com mocks |
| `apps/api/__tests__/runnerClockBudget.test.ts` | board com etapa de PR e nenhum card nela: 8 leituras no movimento e duas escritas (`clockMovedAt`, `pullRequestCheckedAt`) | rota com `fakeFirestore` |

Nenhum teste da faixa cara. Para trava, consulta de membro e runner perdido já existiam os casos de emulador.

## Verificar no `/test`

Os runners das medições por HTTP são scripts que chamam `claim` e heartbeat, em processos separados. O binário de
`apps/runner` não foi usado: ele precisa clonar um repositório do GitHub e rodar o Claude. A API, os guards, os
repositórios e o emulador são os reais.

| # | Item | Veredito | Medição |
|---|---|---|---|
| 1 | Ritmo do relógio | confirmado | runner com uma vaga, sem tela, 10 min: um board, 60,0 s (um intervalo de 90,1 s); dois boards, 60,0 a 60,4 s. Ver ressalva abaixo |
| 2 | F1, runner morto com o app fechado | confirmado | tabela abaixo |
| 3 | F2, coluna com limite 1 | confirmado | prazo adiantado, e na consulta seguinte (0,3 s depois) a primeira fechou com `timeout` e a segunda saiu da fila; o mesmo runner a pegou 30 s depois |
| 4 | F3, tela e runner juntos | confirmado | 102 leituras de tela em 6 min e heartbeat: nenhum intervalo abaixo de 60 s nos dois boards |
| 5 | `after()` não atrasa a resposta | confirmado no `next dev` | `claim` com 15 boards vencidos respondeu em 22 e 19 ms, e os 15 fecharam 864 e 770 ms depois do envio. Sem nada a mover, 14 a 24 ms (96 ms na primeira chamada) |
| 6 | F5, `pnpm e2e` | confirmado | 25 de 25; a caminhada de cinco etapas do `boardFlow.spec.ts` levou 31 s, com limite de 90 s |
| 7 | F6, cron | confirmado | sem header e com segredo errado, 401 `CRON_UNAUTHORIZED` sem mexer na execução; com o segredo, 200 `{ boards: 0, fired: 0, moved: 73 }` em 2,2 s; o board de contagem nula, que a consulta de um runner não moveu, fechou por `timeout` e passou a ter contagem 1 |
| 8 | Leituras por dia | confirmado | seção abaixo |

O item do handoff sobre o `after()` rodar depois da resposta é o 5. O que só a produção mostra (`after()` na Vercel,
painel do Firebase, cota esgotada) continua impossível sem infraestrutura externa.

### Ressalva do item 1

"Entre 60 e 95 s" vale para um runner acompanhando boards alinhados. Num dos dois boards com tela apareceu um
intervalo de 101,4 s logo depois que as leituras de tela pararam: na olhada anterior do runner a trava daquele board
ainda corria (a tela a tinha ganhado antes), e a memória de 60 s segurou a olhada seguinte. Com um único runner
consultando a cada 120 s, os intervalos foram de 120 s, como o plano previa. A spec pede no máximo uma vez por minuto,
e isso se manteve em todas as medições.

### Tempos do F1

Contados do último heartbeat. `kill -9` logo depois dele, nenhum `GET /boards/*` nesses boards.

| Outro runner | Declarada `runner_lost` | Tentativa pega | Plano (seção 4) |
|---|---|---|---|
| consulta a 30 s | 3 min 1 s | 3 min 31 s | 3 a 4,5 min; até 5,5 min |
| consulta a 120 s | 4 min 1 s | 6 min 1 s | 3 a 5 min; até 7 min |

## Sinais de pronto e outras provas por HTTP

| Sinal | Resultado |
|---|---|
| Runner morto, app fechado | `runner_lost` e repetição (F1) |
| Fila anda depois do prazo vencido | F2 |
| Duas consultas no mesmo minuto movem uma vez | dois membros consultaram juntos (200 em 55 e 59 ms): uma gravação de `clockMovedAt`, um fechamento, um evento; uma terceira consulta 4 s depois não gravou |
| Falha no relógio não chega ao runner | board com `cardId` vazio na execução: `tick_failed boardId=... name=Error` no log, `claim` 200 em 19 ms, o board seguinte fechou |
| Quem não é membro atual não move | não membro, convite pendente e papel no GitHub perdido: `job: null`, execução vencida intacta, `clockMovedAt` nulo. Token adulterado: 401 |

## Leituras por dia com um runner ocioso

| Número | Valor | Como foi obtido |
|---|---|---|
| Leituras por consulta, nada ativo | 3 (`runner`, consulta de runs, consulta de boards), 2 antes da resposta, 0 escrita | medido pela lista de leituras do `fakeFirestore` em `runnerClockBudget.test.ts` |
| Consultas por dia no ritmo ocioso (120 s) | 720 | calculado |
| Leituras por dia | 2.160 (antes eram 1.440) | calculado, 720 x 3 |

O emulador não expõe contador de leituras, então não há medição do total em runtime. A cifra vale para uma instalação
sem board ativo: com boards ativos de outras pessoas, a consulta global também os lê (seção 5 do plano).

## Lacunas de teste herdadas

| Lacuna do review | Situação |
|---|---|
| Memória regravada no fim do movimento | fechada |
| Falha comum num board na varredura do cron com o `tickSafely` real | fechada |
| Etapa de PR dentro do movimento, contando leituras | fechada para a etapa sem card; com cards continua aberta |
| `after()` na Vercel, painel do Firebase, cota esgotada real | fora de escopo, só em produção |

## Validação visual e Impeccable

Não se aplica. O diff toca `apps/api`, `packages/kanban-contract`, documentação e a spec, sem tela nem componente.
Não houve passada de `agent-browser` nem prints.

## Ambiente

| Pilha | Portas | Fim |
|---|---|---|
| Primeira `stack:up` (refeita para passar variável de ambiente) | 50139 a 50146 | `stack:down` confirmou liberadas |
| Segunda `stack:up` | app 50275, API 50276, Auth 50277, Firestore 50278, 50279, Storage 50280, hub 50281, logging 50282 | `stack:down` confirmou liberadas; conferido com `lsof` |
| `stack:run` (test e e2e) | reservadas pelo comando | liberadas pelo comando; no e2e, 49164 a 49169 sem ninguém escutando depois |

A pilha de teste zera o `CRON_SECRET`. Para o F6 encerrei só o processo da API que o `stack:up` tinha criado e subi
outro na mesma porta, com o ambiente da pilha e um segredo gerado na hora, depois apagado. Encerrei esse processo
antes do `stack:down`.

Os dados (contas `qa-clock-*@example.com`, boards `qa-*`) existiram só no emulador e sumiram com ele. Nenhuma conta em
projeto real.

## Fora do escopo

- O ciclo só se reconcilia quando alguém abre a tela dele (`reconcileCycle`, `apps/api/(shared)/lib/orchestrator/cycle.ts:445`).
  Já apontado no review.
- O `next dev` da API repete "Ecmascript file had an error" (499 linhas no log da pilha): o Edge Instrumentation
  importa `web-push-config.ts`, que usa `node:crypto` (`apps/api/instrumentation.ts:96`).
- `apps/e2e/support/stackEnv.ts` zera `CRON_SECRET`, então os crons não podem ser exercitados na pilha de teste sem
  trocar o processo da API à mão.
