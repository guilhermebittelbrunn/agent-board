# Revisão: o board segue andando sem ninguém com ele aberto

Escopo: `git diff origin/main...HEAD` (34 arquivos), lido junto com os chamadores de cada símbolo alterado. Nenhum
achado bloqueia a entrega. Um defeito de ritmo do relógio e seis trechos de texto foram corrigidos aqui.

## Branch

`feat/unattended-board-clock`, reutilizada, criada a partir de `main` com o nome dado pelo board. O nome passa no regex
de validação (`<type>/<title>`, sem projeto porque a mudança cobre API, contrato e documentação).

## Achados

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🟡 | `apps/api/(shared)/lib/orchestrator/board-clock.ts:45` | A memória de 60 s contava a partir da chamada, e a trava grava um horário lido depois de duas consultas. Com heartbeat a cada 30 s, a olhada dos 60 s chegava uns milissegundos cedo demais, não achava nada vencido e rearmava a memória. O board andava a cada 120 s ou mais, fora dos 60 a 90 s do plano. Com vários boards, os últimos da fila atrasavam sempre. Conclusão tirada da leitura do código, sem medição. | Corrigido |
| 🟡 | `docs/board/CONTRACT.md:260`, `docs/PRE-PRODUCTION.md:457` | Os dois diziam que o poll ocioso custa 2 leituras; agora são 3. | Corrigido |
| 🟡 | `docs/board/ARCHITECTURE.md:83`, `docs/board/CONTRACT.md:241` | "No máximo uma vez por minuto" não citava a exceção: o `finish` por prazo dentro de ciclo move na hora, fora da trava (decisão D6 do plano). | Corrigido |
| 🟢 | `docs/SETUP.md:548` | `fake-executor expire` num card com runner local pode levar cerca de um minuto para aparecer, e o texto prometia a próxima leitura. | Corrigido |
| 🟢 | `apps/api/(shared)/lib/pull-request/pull-request-sync.ts:368` | O comentário dizia que a conferência só roda na leitura do board. | Corrigido |

## Correções aplicadas

- `board-clock.ts`: a memória é regravada quando o movimento termina. Assim a próxima olhada só acontece com pelo menos
  60 s contados da última trava gravada. Não há leitura a mais. Com um runner de uma vaga, o intervalo esperado é de
  cerca de 90 s.
- `pull-request-sync.ts`: só o comentário.
- `docs/board/ARCHITECTURE.md`, `docs/board/CONTRACT.md`, `docs/PRE-PRODUCTION.md`, `docs/SETUP.md`: os trechos da
  tabela, mais duas quebras de linha. As leituras por dia que entraram no `PRE-PRODUCTION.md` vêm da seção 5 do plano e
  o texto diz que são conta, não medição.

## O que foi conferido por leitura

- **Trava.** `claimInterval` relê o board dentro da transação, então entre duas instâncias só uma grava. Dois movimentos
  que se cruzem (por exemplo `finish` e heartbeat) não duplicam efeito: `endRun` exige `active === true` e `promote`
  passa pelo documento do board.
- **Conferência de PRs.** O campo `pullRequestCheckedAt` e o comportamento de `claimPullRequestCheck` são os mesmos de
  antes; mudou só o corpo, agora compartilhado.
- **Erros.** `moveClocksOf` roda dentro de `after()` com `try/catch` próprio. Erro comum num board é tratado no
  `tickSafely` e o laço segue. Cota esgotada encerra o laço e vira log no runner, ou `503` no cron. O log leva só o nome
  do erro.
- **`activeRunCount` nulo.** A consulta `> 0` não traz o board; o cron parte das execuções e regrava a contagem.
- **Consultas.** Não há `in`: `listByIds` usa `getAll`. As três consultas novas usam um campo ou só igualdades, e o
  `firestore.indexes.json` não desliga índice automático de `board`, `run` nem `boardMember`. Nada a publicar.
- **Duração.** `maxDuration = 300` nas três rotas, o mesmo valor de `boards/setup`. O cron é sequencial; se faltar tempo,
  o que sobrar fica para o dia seguinte.
- **Corte da spec.** Os seis itens têm código. "Uma vez por minuto" tem uma exceção registrada, o `finish` por prazo.

## Raio de impacto

- `tickSafely` com contadores: as seis rotas `GET` de tela passam a respeitar o minuto. Só `boards/[id]/cards` usa o
  retorno, que mantém a forma (`meta.liveActivity`).
- `tickSafely` sem contadores: só o `finish`, sem mudança.
- `ClaimResult`: a rota de `claim` é o único consumidor de produção, já adaptada.
- `BoardSyncState` ganhou `clockMovedAt`, que não sai no `BoardDTO`.
- `BOARD_CLOCK_INTERVAL_MS` só é usado na API. SDK, app, runner e i18n não mudam.

## Segurança

Revisão por leitura das rotas do runner, do cron e do relógio. Não encontrei violação de fronteira.

- Token inválido, runner revogado, corpo inválido e execução de outro runner não agendam nada.
- Só entram boards em que a pessoa é membro ativo com papel efetivo. O papel vem do documento, sem consulta ao GitHub, e
  o movimento não devolve dado do board a quem o provocou.
- Nada é disparado em nome de quem move: o executor sai do `triggeredBy` de cada execução, e os comandos de PR usam
  `dispatchAs`.
- O cron confere o segredo antes de ler qualquer board e responde só contagens.

## Verificar no `/test`

1. **Ritmo do relógio depois da correção.** Um runner com uma vaga ocupada por mais de 5 minutos, sem tela aberta.
   Anotar cada mudança de `clockMovedAt`: o esperado é entre 60 e 95 s. Repetir com dois boards ativos.
2. **F1, runner morto com o app fechado.** Dois runners da mesma pessoa, `kill -9` depois do primeiro heartbeat, nenhum
   `GET /boards/*`. A execução deve terminar com `runner_lost` e o outro runner deve pegar a tentativa. Comparar os
   tempos com a seção 4 do plano.
3. **F2 com processos reais.** Coluna com limite 1, uma execução vencida e outra na fila; só o `claim` do runner.
4. **F3, tela e runner juntos por 5 minutos.** `clockMovedAt` nunca avança menos de 60 s.
5. **`after()` não atrasa a resposta.** Medir o tempo de `POST /runner/claim` com e sem board vencido.
6. **F5, `pnpm e2e`**, com atenção ao `boardFlow.spec.ts` e aos limites de tempo atuais.
7. **F6, cron.** `curl` sem segredo (`401`) e com segredo (`{ boards, fired, moved }`), com um board de contagem nula.
8. **Leituras por dia.** Rodar `runnerClockBudget.test.ts` e registrar 3 leituras por consulta ociosa, 2.160 por dia.

Os números de testes do handoff (2790 na `api`, 224 no emulador) são anteriores à correção em `board-clock.ts`. O `/test`
precisa rodar a suíte de novo. Depois da correção rodaram só `boardClock`, `runnerClockBudget`,
`tickSafely` e `runnerRoutes`: 70 testes, todos verdes.

## Lacunas de teste

| Lacuna | Situação |
|---|---|
| Memória regravada no fim do movimento: rodar a tarefa avançando o relógio e conferir que a chamada feita 60 s depois do início não agenda e a feita 60 s depois do fim agenda (`boardClock.test.ts`) | aberta, criada por esta correção |
| Falha comum num board durante a varredura do cron com o `tickSafely` real (hoje ele é mockado na rota) | aberta |
| Etapa de PR dentro do movimento do runner, contando leituras (o handoff já dizia que não mediu) | aberta |
| `after()` na Vercel, consumo no painel do Firebase e cota esgotada real | fora de escopo, só em produção |

## Decisões tomadas

| Decisão | Regra | De produto? |
|---|---|---|
| Regravar a memória no fim do movimento, em vez de passar um horário único a todos os boards. O horário único gravaria uma trava mais velha que o movimento real nos últimos boards | `least_impact` | não |
| Documentar a exceção do `finish` por prazo e manter o comportamento | `least_impact`, como a D6 do plano | não |
| Corrigir os trechos de documentação que a entrega deixou falsos | `policy` (seção 4, "nenhum gate lê prosa") | não |

Não ficou decisão em aberto.

## Fora do escopo

- `apps/api/(shared)/lib/orchestrator/cycle.ts:445`: `reconcileCycle` só roda quando alguém abre a tela do ciclo. Se a
  função morre entre o fim da última execução e o avanço do ciclo, `activeRunCount` fica em 0 e nem o runner nem o cron
  enxergam o board. O ciclo espera uma visita. O problema já existia.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm --filter api typecheck` | exit 0 |
| `pnpm --filter @repo/kanban-contract typecheck` | exit 0 |
| `pnpm check` | `Checked 1731 files in 1044ms. No fixes applied.` |

`apiErrorCodes` não foi rodado: não há `error.code` novo.

## Plano de commits

1. `fix(api): count the board clock look from the end of the last move`
   - `apps/api/(shared)/lib/orchestrator/board-clock.ts`
   - `apps/api/(shared)/lib/pull-request/pull-request-sync.ts`
2. `docs: correct runner poll reads and the board clock exception`
   - `docs/PRE-PRODUCTION.md`
   - `docs/SETUP.md`
   - `docs/board/ARCHITECTURE.md`
   - `docs/board/CONTRACT.md`
3. `docs(features): unattended-board-clock review`
   - `docs/features/unattended-board-clock/STATE.md`
   - `docs/features/unattended-board-clock/review/review.md`

Título sugerido para a PR: `feat: keep boards moving with nobody watching`.

## Commits realizados

- `c7101dea` fix(api): count the board clock look from the end of the last move
- `74fe4239` docs: correct runner poll reads and the board clock exception
- `docs(features): unattended-board-clock review`, o commit que traz este arquivo

Os três vão para `origin/feat/unattended-board-clock` no fim da etapa.
