# Handoff: o board segue andando sem ninguém com ele aberto

Plano seguido: `analyze/plan.md`, seções 10 e 11. Os commits estão na branch do card.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| 10.1 constante do intervalo | `packages/kanban-contract/src/run.ts` (`BOARD_CLOCK_INTERVAL_MS`) |
| 10.2 `clockMovedAt` e `UNREAD_BOARD_SYNC` | `apps/api/(shared)/mappers/board.mapper.ts` |
| 10.3 trava e boards ativos | `repositories/board.repository.ts` (`claimInterval`, `claimClock`, `listWithActiveRuns`) |
| 10.3 membros e runs | `board-member.repository.ts` (`listActiveByUserId`), `run.repository.ts` (`listBoardIdsWithActiveRuns`) |
| 10.3 dono no `claim` vazio | `runner.repository.ts` (`ClaimResult` passa de `null` para `{ run: null, userId }`) |
| 10.4 relógio | `lib/orchestrator/tick-safely.ts` (`isClockDue`, `moveOrRead`), `orchestrator.ts` (exporta `liveRunsOf`), `board-clock.ts` (novo) |
| 10.5 rotas | `runner/claim`, `runner/runs/[runId]/heartbeat`, `runner/runs/[runId]/finish` (só comentário), `cron/cycle-schedules` |
| 10.6 documentação | `docs/board/ARCHITECTURE.md`, `docs/board/CONTRACT.md`, `docs/PRE-PRODUCTION.md`, `docs/SETUP.md` |

## Contrato

SDK, app e i18n não mudaram. `claim` e heartbeat respondem os mesmos corpos e status. `GET /cron/cycle-schedules`
passa a responder `{ boards, fired, moved }`. Nenhum `error.code`, variável de ambiente ou índice novo.

`ClaimResult` é interno da API. O único consumidor de produção é a rota de `claim`.

## Desvios do plano

- `moveClocksOf` não é exportada de `board-clock.ts`, porque só `moveClocksAfterResponse` é usada de fora.
- Os casos de emulador ficaram em `runnerLost.emulator.test.ts`, como no plano. O caso do runner perdido adianta o
  `Date` em 2 minutos com timer falso, para passar da memória de 60 s que o heartbeat anterior deixou.
- `runnerClaim.emulator.test.ts` mudou só as asserções de `claim` vazio.

## Testes novos

- `boardClock.test.ts`: filtro por membro com papel efetivo, uma olhada por minuto por pessoa, erro comum e de cota
  dentro do `after`.
- `runnerClockBudget.test.ts`: rota de `claim` com os repositórios reais sobre o `fakeFirestore`, contando leituras.
- Casos novos em `tickSafely` (inclui duas leituras no mesmo minuto movendo uma vez), `cardReadBudget`,
  `boardRevisionWrites`, `boardMapper`, `runnerRoutes`, `cronCycleSchedulesRoute` e três no emulador (trava
  simultânea, runner perdido pelo `claim`, prazo vencido soltando a fila da coluna).

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run lint typecheck test` | 27 de 27 tarefas, sem cache; `api` 2790 testes, `app` 2171, `kanban-contract` 965, `runner` 466 |
| `pnpm --filter api test:emulator` (JDK 21) | 23 arquivos, 224 testes |
| `pnpm check` | 1731 arquivos, sem erro |

`apiErrorCodes` não se aplica em separado (nenhum código novo); a suíte da `api` rodou inteira.

Não fiz smoke com servidor de pé nem rodei `pnpm e2e`.

## Números medidos

`runnerClockBudget.test.ts`, lista de leituras do `fakeFirestore`:

- nada ativo: 3 (`runner`, consulta de runs, consulta de boards), 2 antes da resposta, nenhuma escrita;
- um board ativo, sem GitHub configurado: 6 (mais membro, trava e runs), com uma escrita de `clockMovedAt`;
- segunda consulta no mesmo minuto: 2, sem escrita.

O caso com etapa de PR não foi medido: no teste o cliente do GitHub é nulo, e a conferência sai antes de ler.

## A verificar no `/test`

- F1, runner morto com o app fechado: dois runners da mesma pessoa no emulador, `kill -9` depois do primeiro
  heartbeat, sem `GET /boards/*`. Anotar os tempos contra a seção 4 do plano.
- F2 com processos reais: o caso de emulador chama a rota direto, sem servidor.
- F3: board aberto e runner consultando por 5 minutos; `clockMovedAt` deve avançar de 60 em 60 s no mínimo.
- F5: `pnpm e2e`, em especial `boardFlow.spec.ts`, dentro dos limites de tempo atuais.
- F6: `curl` no cron com e sem `CRON_SECRET`, com servidor de pé.
- Que o `after()` de fato roda depois da resposta no `next dev`, sem atrasar o runner.

## Lacunas e pendências

- `after()` na Vercel, consumo no painel do Firebase e cota esgotada só dá para observar em produção.
- Infraestrutura: nada novo a publicar. A reserva diária depende do `CRON_SECRET` já descrito em
  `docs/PRE-PRODUCTION.md`.
- Sem bloqueios nem decisões de produto além das registradas na seção 12 do plano.
