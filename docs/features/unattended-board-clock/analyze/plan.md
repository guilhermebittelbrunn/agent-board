# Plano: o board segue andando sem ninguém com ele aberto

Spec de origem: [`specs/features/unattended-board-clock.md`](../spec.md).
Branch: `feat/unattended-board-clock`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões estão
na seção 12, com a regra usada.

---

# Etapa 1: análise

## 1. Contexto

**Resumo.** Depois de responder a um `claim` ou a um heartbeat, a API procura os boards com execução ativa de que o
dono do runner é membro e move o relógio de cada um. Uma trava no documento do board garante no máximo um movimento
por minuto, somando runners e telas. O cron diário passa a varrer os boards com execução ativa.

**Problema.** O relógio (`tick`, `orchestrator.ts:982`) só roda dentro de leituras do board. São seis rotas `GET` de
tela mais um caso especial no `finish` (`finish/route.ts:96-102`). Com as abas fechadas, uma execução travada segura a
fila até alguém abrir o board.

**Objetivos (corte da spec, sem alteração):**

1. Consulta do runner (`claim` ou heartbeat) move o relógio dos boards em que o dono é membro e que têm execução ativa.
2. No máximo um movimento por minuto por board, somando runners e telas abertas.
3. Runner com todas as vagas ocupadas também move, pelo heartbeat.
4. A conferência de PRs entra no movimento e mantém a própria trava de um minuto.
5. O cron diário move todo board com execução ativa.
6. Falha ao mover o relógio não atrasa nem derruba a resposta ao runner.

**Fora do escopo** (da spec): cron por minuto, aviso de card parado, agendador externo, board com PR aberta e sem
execução ativa.

**Apps impactados:** `packages/kanban-contract`, `apps/api` e documentação. `apps/app`, `apps/runner`, `packages/sdk` e
`packages/internationalization` não mudam.

**Env nova:** nenhuma. **Índice composto novo:** nenhum. **`error.code` novo:** nenhum.

### 1.1 Fontes

- Spec, `docs/features/firestore-read-budget/` (spec, plano e relatório), `docs/features/run-heartbeat-lease/`,
  `docs/board/ARCHITECTURE.md`, `docs/board/CONTRACT.md` e `docs/PRE-PRODUCTION.md`.
- `after` do Next 16.4.6, na documentação que vem no pacote
  (`next/dist/docs/01-app/03-api-reference/04-functions/after.md`): roda depois da resposta, dentro da duração máxima
  da rota.
- [Vercel, duração de funções](https://vercel.com/docs/functions/configuring-functions/duration), lido em 2026-12-25:
  no Hobby, padrão e máximo de 300 s com Fluid compute; o trabalho do `after()` conta nesse limite.
- Custo de consulta vazia (1 leitura): registrado em `firestore-read-budget/spec.md`, seção "Referências". Não reli a
  página do Firebase nesta rodada.

## 2. Como o código está hoje

### 2.1 Quem chama `tickSafely`

| Chamador | Passa `sync`? | Usa o retorno? | O que muda |
|---|---|---|---|
| `boards/[id]/cards/route.ts:27` | sim | sim, `meta.liveActivity` | sem a trava, lê as execuções ativas sem mover o relógio; o retorno tem a mesma forma |
| `boards/[id]/cards/[slug]/route.ts:17` | sim | não | só a trava |
| `boards/[id]/cycles/[cycleId]/route.ts:16` | sim | não | só a trava; o `reconcileCycle` da rota continua a cada leitura |
| `boards/[id]/discoveries/route.ts:18` | sim | não | só a trava |
| `boards/[id]/discoveries/[discoveryId]/route.ts:12` | sim | não | só a trava |
| `boards/[id]/backlog-audit/route.ts:19` | sim | não | só a trava |
| `runner/runs/[runId]/finish/route.ts:27` | não (`null`) | não | nada: sem `sync`, move na hora, fora da trava |

A tela não perde a economia que já tem. Com `activeRunCount: 0` nada é lido (`orchestrator.ts:934`), e com execução
ativa a leitura continua custando uma consulta de runs. O que ela deixa de fazer a cada 15 s é soltar a fila: hoje cada
leitura com execução na fila repete `pumpBoard`, que relê as runs, os runners e abre a transação de `promote`
(`orchestrator.ts:739-775`).

### 2.2 `activeRunCount` é confiável?

| Ponto | Comportamento | Onde |
|---|---|---|
| Entra na fila (card, descoberta, auditoria) | +1 na mesma transação | `run.repository.ts:540`, `:603`, `:729` |
| Termina sem próxima etapa | -1 na mesma transação | `:664`, `:795`, `:952`, `:1058`, `:1144` |
| Termina com nova tentativa ou próxima etapa | 0: a execução seguinte nasce ativa na mesma transação | `:1058` |
| Promoção da fila | regrava a contagem real | `:1251` |
| Preparação de repositório (`setup`) | não conta: não tem board (`boardId: ""`) | `:826-860` |
| Contagem diferente das runs lidas | corrigida pela leitura seguinte | `orchestrator.ts:938-940` |

Execução na fila com horário futuro (`notBefore`) conta: o documento nasce com `active: true` e a contagem não separa
fila de execução. Isso cobre a espera do limite de uso na nuvem.

Dois casos ficam fora de `activeRunCount > 0`: o campo `null` ou ausente, em board antigo, e a contagem errada para
baixo. Um campo ausente vira número no primeiro disparo (`FieldValue.increment`), então sobra o board com execução
ativa desde antes do contador e nunca mais lido. O cron diário cobre os dois, porque parte das runs (seção 3.4).

### 2.3 Concorrência

- `endRun` é idempotente. Cada fechamento é uma transação que exige `active === true` (`run.repository.ts:636`, `:763`,
  `:931`); quem perde recebe `ignored` e sai antes de avisar, criar evento ou soltar a fila (`orchestrator.ts:284`,
  `:395`, `:441`).
- `pumpBoard` só despacha o que a transação de `promote` devolveu (`run.repository.ts:1215-1310`). Ela lê e grava o
  documento do board, então duas promoções do mesmo board rodam uma depois da outra e a segunda não recebe as mesmas
  runs.
- A agenda de ciclos e a conferência de PRs já têm trava em transação (`board.repository.ts:372`, `:91`).

Dois movimentos ao mesmo tempo (o `finish` por prazo e um heartbeat, por exemplo) não duplicam trabalho.

### 2.4 Identidade e autorização

Nenhum efeito do relógio usa a identidade de quem o move:

- `pumpBoard` escolhe o executor pelo `triggeredBy` de cada run (`executor-choice.ts:195-255`), e o runner só pega o que
  o próprio dono disparou (`runner-claim.ts:77-101`).
- `/resolve-conflicts` e `/fix-checks` usam `pullRequest.dispatchAs` (`pull-request-conflict.ts:55`, `:98`,
  `pull-request-checks.ts:142`, `:158`).
- A agenda relê o papel do dono dela no GitHub antes de criar o ciclo (`cycle-schedule.ts:80-114`).

Mover o relógio não eleva permissão nem devolve dado do board a quem moveu. Remover um membro apaga o documento
(`board-member.repository.ts:247`), então a associação removida some da consulta. O plano usa o papel efetivo guardado
no documento (`effectiveRole`, derivado sem chamar o GitHub) para também deixar de fora quem perdeu o repositório.

## 3. Solução

### 3.1 Como achar os boards

O `claim` ocioso já gasta exatamente 2 leituras: o runner e a consulta de runs, vazia
(`runnerClaimTransaction.test.ts:118`). Não há leitura sobrando para aproveitar.

| Opção | Leituras com nada ativo | Problema |
|---|---|---|
| **`board` com `activeRunCount > 0`; se algo venceu, `boardMember` por `userId`** | **1** | lê também boards ativos de que a pessoa não é membro |
| `boardMember` por `userId`, depois os boards | 2 × nº de boards da pessoa | paga sempre, mesmo sem nada ativo |
| `memberUserIds` no board com `array-contains` | 1 | exige índice composto, backfill e manter a lista em cada entrada e saída de membro |
| Aproveitar a consulta de runs do `claim` | 0 | só enxerga runs disparadas pela própria pessoa; a spec pede todos os boards em que ela é membro |
| Marcar o runner de cada membro quando um run começa | 0 | escreve em vários runners a cada disparo e disputa o documento com a transação do `claim` |
| Só cache em memória | 0 com cache quente | o runner ocioso consulta a cada 120 s, e a instância pode não ser a mesma |

A primeira opção usa o índice automático de campo único. `null` e campo ausente não casam com `> 0`.

Uma olhada por minuto por pessoa, guardada em memória com o `createTtlCache` de `guard-cache.ts:20`, evita que quatro
vagas com heartbeat de 30 s repitam a consulta. Essa memória é só economia: com duas instâncias a consulta pode
repetir, e quem garante o limite é a trava no board.

**O teto de 2 leituras do runner ocioso passa a 3**, sendo 1 depois da resposta. O `claimNext` continua em 2. É o
menor valor possível para enxergar execuções de outras pessoas sem escrever nos runners a cada disparo. A conta está
na seção 5.

### 3.2 A trava por board

O campo novo `clockMovedAt` mora no documento do board, ao lado de `pullRequestCheckedAt`. O guard e a consulta de
boards ativos já leem esse documento, então saber se o minuto passou não custa leitura. Passado o minuto, uma
transação relê o board e grava o instante, como `claimPullRequestCheck` faz (`board.repository.ts:91-113`).

A escrita não toca `revision` nem `updatedAt`. A lista de cards decide "sem mudança" só por `revision`
(`cards/route.ts:40`) e o documento do board não fica em cache no servidor (`guard-cache.ts:71-75`), então nada é
invalidado.

O que cada leitura faz dentro de `tickSafely`:

| Situação | Relógio | Execuções devolvidas |
|---|---|---|
| `sync: null` (`finish` por prazo) | move na hora, sem trava | as que o `tick` leu |
| `activeRunCount: 0` | nada a mover: sem leitura e sem escrita | `[]` |
| Ganhou a trava | move | as que o `tick` leu e não fechou |
| Minuto ainda corre ou perdeu a trava | não move | as execuções ativas, lidas sem agir |

Sem a trava, a tela mostra o estado gravado, que pode ter até um minuto. Antes, uma execução vencida virava "Falhou"
na leitura seguinte (15 s); agora leva até cerca de 75 s. O mesmo vale para o que espera um horário na fila da nuvem:
com a tela aberta, uma nova tentativa saía até 15 s depois do horário e passa a sair até cerca de 75 s depois. Disparo
e fim de etapa continuam soltando a fila na hora, porque chamam `pumpBoard` sem passar pela trava. A agenda de ciclos e a conferência de PRs continuam a cada
leitura, porque cada uma já tem a própria trava e não custa leitura fora da hora.

**Executor de teste.** Ele só relata quando o `tick` roda (`orchestrator.ts:1035-1053`). Uma etapa dura 3 s
(`fake-executor.ts:16`), o E2E lê a cada 1 s e espera até 30 s por passo (`playwright.config.ts:42`) e 90 s pela
caminhada de cinco etapas (`boardFlow.spec.ts:55`). Com a trava, a caminhada levaria minutos. No emulador, a leitura
que não tem a trava mas encontra run do executor `fake` ou run na fila move o relógio assim mesmo. Runs na fila entram
na regra porque ainda não têm executor (`run.mapper.ts:148`) e o `fake-executor.mjs due` depende disso. Uma run local
em execução no emulador respeita a trava, então o `/test` consegue observá-la. Em produção `isEmulated()` é falso.

### 3.3 Depois da resposta

O repo já usa `after` de `next/server` nas quatro rotas de `boards/setup`, com `maxDuration = 300`. As rotas de `claim`
e heartbeat seguem o mesmo padrão:

- o agendamento acontece depois da autorização. No `claim`, só quando `claimNext` não recusa o token; no heartbeat, só
  depois que `recordTurns` confirma que a run é daquele runner. 400, 401 e 403 não movem nada;
- o `claim` que entrega trabalho também agenda;
- runner sem login, com vagas cheias ou em espera de limite de uso recebe `job: null` e agenda do mesmo jeito;
- o callback do `after` roda fora do `withFirestoreQuota`, então ele tem o próprio `try/catch`. Todo erro, inclusive o
  de cota, vira o log `clock_failed`. Uma falha comum em um board já é tratada dentro de `tickSafely` e não impede os
  seguintes; a de cota encerra o laço.

O `claimNext` precisa devolver de quem é o runner quando não há trabalho. Ele já leu o documento, então a resposta
vazia passa de `null` para `{ run: null, userId }`. Quando há trabalho, o dono é `run.triggeredBy.userId`, igualdade
que `pickClaimable` exige (`runner-claim.ts:88`).

### 3.4 Cron diário

A varredura entra em `GET /cron/cycle-schedules` (01:00 UTC): é o cron do orquestrador, já itera boards com falha
isolada e usa o mesmo segredo. O `artifact-retention` cuida de arquivos. O `vercel.json` não muda.

As agendas rodam primeiro, como hoje, e a varredura vem depois. A varredura parte das runs (`active == true`), que são
a fonte da verdade, e cobre `activeRunCount` nulo ou errado. Cada board passa por `tickSafely` com um estado de
contadores vazio, o que força a leitura das runs e regrava a contagem. A agenda de um board pode ser avaliada duas
vezes no mesmo cron; a segunda não encontra horário livre, porque `claimCycleScheduleSlot` já o tomou.

Falha comum num board vira log e o laço segue. Cota esgotada responde 503, como hoje. A rota ganha
`maxDuration = 300`. Se um dia faltar tempo, o resto fica para a execução seguinte.

## 4. Runner perdido: quanto tempo leva

A execução é dada como perdida quando o último heartbeat tem mais de 180 s (`run.ts:38`, `runner-claim.ts:159`). A nova
tentativa espera 30 s, 2 min ou 5 min (`run.ts:142-161`). Quando o dono da run tem um runner online, o `endRun` já
promove a tentativa adiantada (`startsEarly`, `orchestrator.ts:758-761`), e quem a solta no horário é o próprio
`claim` (`runner-claim.ts:92`). O `pumpBoard` do relógio só é necessário para a nuvem e para a fila de coluna com
limite.

Tempo contado do último heartbeat, com outro runner da mesma pessoa ligado e com vaga:

| Ritmo do outro runner | Declarada perdida | Primeira tentativa pega |
|---|---|---|
| 30 s | 3 min a 4 min 30 s | até cerca de 5 min 30 s |
| 120 s (ocioso) | 3 min a 5 min | até cerca de 7 min |

A segunda e a terceira tentativas somam 2 min e 5 min de espera, mais até um intervalo de consulta. Um runner que
morre antes do primeiro heartbeat (clone ou instalação) não conta como perdido; ali vale o prazo da etapa, por decisão
da `run-heartbeat-lease`.

## 5. Orçamento por dia

Cota gratuita: 50 mil leituras e 20 mil escritas. Convenções: **K** boards com execução ativa na instalação inteira,
**M** boards de que o dono do runner é membro, **B** boards ativos e vencidos em que ele é membro, **A** execuções
ativas por board.

Custo de uma olhada, no máximo uma por minuto por pessoa e instância:

- nada ativo: 1 leitura;
- ativo, mas movido há menos de um minuto: K leituras;
- ativo e vencido: K + M leituras, e por board movido 1 + A leituras e 1 escrita (a trava);
- board com etapa de PR: mais 1 leitura e 1 escrita da trava de PRs, mais os cards da etapa de PR (mínimo 1 leitura) e
  uma escrita por card conferido (até 5);
- um movimento que fecha ou solta alguma coisa custa mais, na proporção do que mudou. É raro e não entra na conta.

| Cenário (24 h seguidas) | Leituras antes | Leituras depois | Escritas a mais |
|---|---|---|---|
| Runner ocioso, nada ativo | 720 × 2 = 1.440 | 720 × 3 = **2.160** | 0 |
| Runner a 30 s, nada ativo | 2.880 × 2 = 5.760 | 5.760 + 1.440 = **7.200** (8.640 sem memória compartilhada) | 0 |
| Runner ocupado, 1 vaga, 1 board (K = M = A = 1), sem etapa de PR | 2.880 × 2 = 5.760 | 5.760 + 1.440 × 4 = **11.520** | 1.440 |
| O mesmo, com etapa de PR e nenhum card nela | 5.760 | 5.760 + 1.440 × 6 = **14.400** | 2.880 |
| N boards ativos o dia inteiro (K = M = B = N, A = 1), sem PR | 5.760 | 5.760 + 1.440 × 4N; com N = 5, **34.560** | 1.440 × N; com N = 5, 7.200 |
| Tela aberta por 1 h, 1 board ativo, A = 1, sem fila | 240 × 2 = 480 | 480 + 60 = **540** | 60 |
| Cron diário | 1 consulta | mais as runs ativas, os boards delas e um movimento por board | até 3 por board |

O heartbeat custa uma leitura a mais quando leva lote do registro da sessão, antes e depois. Leituras do guard da tela
com cache frio ficam fora dos dois lados.

O acréscimo do runner ocioso é de 720 leituras por dia, 1,4% da cota. O caso caro é ter muitos boards ativos 24 horas
por dia: cinco deles chegam a 69% da cota de leituras. Num uso de 8 horas de execução por dia, o acréscimo cai a um
terço (9.600 leituras para N = 5). Tela e runner dividem a mesma trava, então abrir o board não soma movimentos.

## 6. Dados, contrato e rotas

- **Coleção `board`**: campo novo `clockMovedAt` (`Timestamp`, ausente até o primeiro movimento, lido como `null`). Nome
  alternativo descartado: `tickedAt`, que cita o nome interno da função. Fica em `BoardSyncState`, fora do `BoardDTO`.
- **Consultas novas**, todas sem índice composto:
  - `board` com `activeRunCount > 0` (campo único);
  - `boardMember` com `userId ==` e `status ==` (só igualdades, como `listActiveByGithubId`);
  - `run` com `active == true` (campo único, só no cron).
- **Backfill:** nenhum. **Regras do Firestore:** sem mudança, a API usa o Admin SDK.
- **`@repo/sdk`, app e i18n:** N/A.
- **Contrato HTTP do runner:** `claim` e heartbeat respondem os mesmos corpos e status.
- **`GET /cron/cycle-schedules`:** `{ data: { boards, fired, moved } }`, com `moved` igual ao número de boards varridos.
  Continua respondendo só contagens.

## 7. Testes

| Arquivo (`apps/api/__tests__/`) | Prova | Nível |
|---|---|---|
| `boardRevisionWrites.test.ts` | `claimClock` grava uma vez por minuto, não toca `revision` nem `updatedAt`, recusa board apagado; os casos de `claimPullRequestCheck` seguem verdes; `listWithActiveRuns` ignora `0`, `null` e board apagado | repositório com `fakeFirestore` |
| `boardMapper.test.ts` | `clockMovedAt` ausente vira `null`; `Timestamp` vira `Date` | unit |
| `tickSafely.test.ts` | as quatro linhas da tabela da seção 3.2; `sync: null` move sem pedir a trava; no emulador, run `fake` ou na fila move, run local não; duas leituras no mesmo minuto chamam `tick` uma vez; agenda e PRs rodam sem a trava; cota na trava sobe; falha comum da trava devolve `null` | unit |
| `cardReadBudget.test.ts` | board parado continua em uma leitura e sem escrita; dentro do minuto a lista responde `liveActivity` e não fecha run vencida | rota com repositórios mockados |
| `boardClock.test.ts` (novo) | só boards em que a pessoa é membro ativa com papel efetivo; board movido há menos de um minuto não gera leitura de membro; segunda chamada no mesmo minuto não agenda; erro comum e de cota não saem do callback; um board que falha não impede o seguinte | unit, com `after` mockado |
| `runnerClaimTransaction.test.ts` | os três retornos vazios trazem `userId`; continua em 2 leituras | repositório com `fakeFirestore` |
| `runnerRoutes.test.ts` | `claim` com e sem trabalho e heartbeat chamam `moveClocksAfterResponse` com o dono; 400, 401 e 403 não chamam; a resposta não muda | rota |
| `runnerClockBudget.test.ts` (novo) | rota de `claim` real com repositórios reais sobre o `fakeFirestore`: a lista `reads` é `["runner/runnerA", "run?query", "board?query"]` com nada ativo; com um board ativo, conta também membro, trava e runs; o segundo poll no mesmo minuto não relê boards | rota com `fakeFirestore` |
| `cronCycleSchedulesRoute.test.ts` | varre os boards das runs ativas, inclusive com contagem nula; conta `moved`; falha de uma agenda não impede a varredura; cota responde 503 | rota |
| `runnerLost.emulator.test.ts` | casos novos abaixo | emulador |

Casos de emulador e o que eles provam que o unitário não prova:

1. Dois `claimClock` simultâneos: só um ganha. O `fakeFirestore` não isola transações.
2. Runner A morto com heartbeat velho; o `claim` do runner B, da mesma pessoa, pela rota real, fecha a run com
   `runner_lost` e deixa uma tentativa ativa. Prova a consulta `activeRunCount > 0` e a de membro contra documentos
   reais.
3. Coluna com limite 1: uma run vencida e outra na fila. O `claim` do runner B fecha a primeira e solta a segunda.

Cuidados ao escrever:

- `after` lança erro fora de uma requisição do Next. `runnerLost.emulator.test.ts` chama a rota de heartbeat direto,
  então precisa mockar `next/server` com um `after` que guarda a tarefa, como `repoSetupRoutes.test.ts:38`.
- Os sete literais de `BoardSyncState` em `orchestratorTick.test.ts`, `pullRequestSync.test.ts` e `tickSafely.test.ts`
  ganham `clockMovedAt: null`; sem isso o `typecheck` reprova.
- A memória de 60 s vive no módulo. Use um `userId` por caso.
- `vi.mock` de `board.repository` em `cardReadBudget.test.ts` precisa de `claimClock`.

## 8. O que o `/test` vai percorrer

Não há mudança de tela, então não há passada em claro, escuro e mobile. O fluxo é de API e runner:

| # | Fluxo | Como produzir | Esperado |
|---|---|---|---|
| F1 | Runner morto com o app fechado | emulador, dois runners da mesma pessoa, etapa local; `kill -9` no que executa depois do primeiro heartbeat; nenhuma chamada `GET /boards/*` | a run termina como `runner_lost`, a tentativa é pega pelo outro runner; anotar os tempos contra a seção 4 |
| F2 | Prazo vencido com o app fechado | coluna com limite 1, uma run já pega por um runner e vencida (`fake-executor.mjs expire`; `findExpired` ignora run local que ninguém pegou) e outra na fila | a primeira fecha por `timeout`, a segunda é solta |
| F3 | Trava somando tela e runner | board aberto e runner consultando; ler `clockMovedAt` por 5 min | avanços de no mínimo 60 s |
| F4 | Leituras por dia | rodar `runnerClockBudget.test.ts` e multiplicar pelo número de consultas da seção 5 | número registrado no `report.md` |
| F5 | Regressão do executor de teste | `pnpm e2e` | `boardFlow.spec.ts` verde dentro dos limites atuais |
| F6 | Cron | `curl` com e sem `CRON_SECRET` | `{ boards, fired, moved }`; sem o header, 401 |

O fechamento por prazo ou por limpeza do próprio runner mascara F1: ele precisa morrer sem chamar `finish`.
Não dá para observar sem produção: o `after()` na Vercel, o consumo real no painel do Firebase e a cota esgotada (o
emulador não produz `RESOURCE_EXHAUSTED`).

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **A busca de trabalho move o relógio dos boards do dono do runner**
  Com o app fechado, um `POST /runner/claim` autorizado move, depois da resposta, todo board com execução ativa em que
  o dono do runner é membro, inclusive quando a execução foi disparada por outra pessoa. Vale quando a resposta traz
  trabalho e quando traz `job: null` (nada na fila, vagas cheias, runner sem login ou em espera de limite de uso).

- [ ] **O heartbeat move o relógio com todas as vagas ocupadas**
  Um runner com as vagas cheias não chama `claim`, só heartbeat. O heartbeat aceito agenda o mesmo movimento, e a
  resposta `{ active, sessionSeq? }` não muda. Um heartbeat de run já encerrada (`active: false`) também move.

- [ ] **Chamada recusada não move o relógio**
  Token inválido, runner revogado (401), corpo inválido (400) e run de outro runner (403 `RUNNER_RUN_MISMATCH`) não
  agendam nada. Nenhuma consulta de boards acontece nesses casos.

- [ ] **No máximo um movimento por minuto por board, somando runners e telas**
  Duas consultas no mesmo minuto, de dois runners, de duas telas ou de um de cada, chamam o `tick` uma vez. Duas
  tentativas simultâneas em instâncias diferentes passam pela transação do board e só uma ganha. O minuto conta a
  partir de `clockMovedAt`.

- [ ] **A tela sem a trava mostra o estado certo sem agir**
  Dentro do minuto, a lista de cards responde `meta.liveActivity` com a última ação das execuções ativas, com uma
  consulta de runs, e não fecha nem solta nada. Board com `activeRunCount: 0` continua sem consulta de runs e sem
  escrita. Mover o relógio sem fechar nada não muda `revision`, então `mode: "unchanged"` continua valendo.

- [ ] **Só membros atuais contam**
  Board em que a pessoa não é membro, em que o convite está pendente, de que ela foi removida ou cujo repositório ela
  perdeu (papel efetivo nulo) não é movido pelo runner dela. O relógio não dispara nada em nome de quem o moveu.

- [ ] **Runner perdido termina e a repetição começa com o app fechado**
  A execução cujo runner foi morto depois do primeiro heartbeat termina com `runner_lost` e a tentativa seguinte entra
  na fila enquanto outro runner da mesma pessoa está ligado. O outro runner pega a tentativa no horário dela. Com
  `maxStageRetries: 0`, a execução falha e nenhuma outra nasce.

- [ ] **Prazo vencido solta a fila com o app fechado**
  Uma execução além do prazo termina com `timeout`, e a que esperava a vaga da coluna começa no mesmo movimento. Uma
  execução com `notBefore` futuro continua esperando, e depois do horário é solta pelo movimento seguinte. Board
  pausado não solta nada.

- [ ] **A conferência de PRs entra no movimento com a própria trava**
  Num board com etapa de PR e execução ativa, o movimento do runner confere até 5 cards e pode disparar
  `/resolve-conflicts` ou `/fix-checks` como a leitura da tela já faz. Uma conferência feita há menos de um minuto não
  se repete. Board com PR aberta e nenhuma execução ativa não é movido pelo runner.

- [ ] **Falha no relógio não chega ao runner**
  Erro na consulta de boards, na trava, no `tick` ou cota esgotada depois da resposta viram log. O runner recebe a
  mesma resposta e o mesmo status, sem esperar o movimento. Um board que falha não impede os outros; cota esgotada
  encerra o laço.

- [ ] **O prazo de ciclo continua fechando na hora**
  O `finish` com `exit: "deadline"` de uma run de ciclo move o relógio imediatamente, mesmo que o board tenha sido
  movido segundos antes. Um movimento simultâneo não fecha a run duas vezes nem duplica evento ou aviso.

- [ ] **O cron diário move todo board com execução ativa**
  `GET /cron/cycle-schedules` com o segredo certo varre os boards das runs ativas, inclusive com `activeRunCount` nulo
  ou errado, e regrava a contagem. Falha em um board não para a varredura, board apagado é ignorado, cota esgotada
  responde 503 `FIRESTORE_QUOTA_EXCEEDED`. Sem o segredo, 401 `CRON_UNAUTHORIZED`, sem ler board nenhum.

- [ ] **Leituras do runner ocioso registradas**
  Com nada ativo, a consulta ociosa custa 3 leituras, 2 antes da resposta e 1 depois. O relatório de teste traz o
  número medido e o total por dia com 720 consultas (2.160).

- [ ] **O executor de teste continua respondendo a cada leitura**
  No emulador, runs `fake` em execução e runs na fila não esperam o minuto. `pnpm e2e` passa sem aumentar tempo de
  espera. Fora do emulador essa exceção não existe.

---

# Etapa 2: blueprint

## 10. Por camada

### 10.1 `packages/kanban-contract/src/run.ts`

```ts
/** The board's clock moves at most this often, adding up every runner poll and every open screen. */
export const BOARD_CLOCK_INTERVAL_MS = 60_000;
```

Já sai pelo barril (`export * from "./run"`). O nível é constante; o uso é provado nos testes da API.

### 10.2 `apps/api/(shared)/mappers/board.mapper.ts`

```ts
export type BoardSyncState = {
    revision: number | null;
    activeRunCount: number | null;
    pullRequestCheckedAt: Date | null;
    /** Last time the board's clock moved; `null` before the first one. */
    clockMovedAt: Date | null;
};

/** For a caller that did not read the counters: the runs are queried and the count is written back. */
export const UNREAD_BOARD_SYNC: BoardSyncState = {
    revision: null,
    activeRunCount: null,
    pullRequestCheckedAt: null,
    clockMovedAt: null,
};
```

`toBoardSyncState` lê os dois instantes com o mesmo helper local (`instantOrNull`).

### 10.3 Repositórios

`board.repository.ts`: o corpo de `claimPullRequestCheck` vira um método privado usado pelas duas travas.

```ts
private claimInterval(
    boardId: string,
    field: "pullRequestCheckedAt" | "clockMovedAt",
    now: Date,
    intervalMs: number
): Promise<boolean> // mesma transação de hoje, com o campo como parâmetro

claimPullRequestCheck(boardId, now, intervalMs) {
    return this.claimInterval(boardId, "pullRequestCheckedAt", now, intervalMs);
}
claimClock(boardId, now, intervalMs) {
    return this.claimInterval(boardId, "clockMovedAt", now, intervalMs);
}

/** Inequality on one field, so no composite index; a board whose count is `null` stays out. */
async listWithActiveRuns(): Promise<{ board: BoardDTO; sync: BoardSyncState }[]>
// where("activeRunCount", ">", 0), filtra deletedAt em memória
```

`board-member.repository.ts`: `listActiveByUserId(userId)`, irmão de `listActiveByGithubId`; `userId` vazio devolve
`[]`.

`run.repository.ts`: `listBoardIdsWithActiveRuns(): Promise<string[]>`, com `where("active", "==", true)`, sem repetir
id e sem o `boardId` vazio das runs de `setup`.

`runner.repository.ts`: o resultado vazio de `claimNext` traz o dono.

```ts
export type ClaimResult =
    | { run: RunRecord; token: string }
    | { run: null; userId: string }
    | { refused: ClaimRefusal };
```

Os três `return null` (`:429`, `:445`, `:458`) viram `return { run: null, userId: stored.userId }`.

### 10.4 `apps/api/(shared)/lib/orchestrator/`

`orchestrator.ts`: exporta `liveRunsOf` e atualiza o comentário de `tick`, que hoje diz que ele roda a cada leitura.

`tick-safely.ts`:

```ts
export const isClockDue = (
    sync: Pick<BoardSyncState, "clockMovedAt">,
    now: Date
): boolean =>
    sync.clockMovedAt === null ||
    now.getTime() - sync.clockMovedAt.getTime() >= BOARD_CLOCK_INTERVAL_MS;

/** The fake executor only reports when the clock moves, and a queued run does not say yet who will run it. */
const waitsForFakeExecutor = (runs: RunRecord[]): boolean =>
    isEmulated() &&
    runs.some((run) => run.executor === "fake" || run.status === "queued");

async function moveOrRead(
    board: BoardDTO,
    sync: BoardSyncState | null,
    now: Date
): Promise<RunRecord[]> {
    if (sync === null || sync.activeRunCount === 0) {
        return await tick(board, now, sync);
    }
    const moves =
        isClockDue(sync, now) &&
        (await boardRepository.claimClock(board.id, now, BOARD_CLOCK_INTERVAL_MS));
    if (moves) {
        return await tick(board, now, sync);
    }
    const runs = await liveRunsOf(board, sync);
    return waitsForFakeExecutor(runs) ? await tick(board, now, sync) : runs;
}
```

Em `tickSafely`, `liveRuns = await tick(board, now, sync)` vira `liveRuns = await moveOrRead(board, sync, now)`, dentro
do mesmo `try`. Agenda e PRs não mudam. As seis rotas de tela não mudam de código.

`board-clock.ts` (novo):

```ts
const recentLooks = createTtlCache<true>(BOARD_CLOCK_INTERVAL_MS);

/** Moves every board with live runs the person is on; nothing here acts in that person's name. */
export async function moveClocksOf(userId: string): Promise<void> {
    const now = new Date();
    const due = (await boardRepository.listWithActiveRuns()).filter(({ sync }) =>
        isClockDue(sync, now)
    );
    if (due.length === 0) {
        return;
    }
    const memberships = await boardMemberRepository.listActiveByUserId(userId);
    const visible = new Set(
        memberships
            .filter((member) => canViewBoard(member.effectiveRole))
            .map((member) => member.boardId)
    );
    for (const { board, sync } of due) {
        if (visible.has(board.id)) {
            await tickSafely(board, sync);
        }
    }
}

export function moveClocksAfterResponse(userId: string): void {
    if (recentLooks.get(userId)) {
        return;
    }
    recentLooks.set(userId, true);
    after(async () => {
        try {
            await moveClocksOf(userId);
        } catch (error) {
            logEvent("orchestrator", "clock_failed", {
                name: error instanceof Error ? error.name : "unknown",
            });
        }
    });
}
```

O log leva só o nome do erro: a mensagem do Firestore cita caminhos de documento (`firestore-quota.ts:15-18`).

### 10.5 Rotas

`runner/claim/route.ts`:

```ts
export const maxDuration = 300;
// ...
if ("refused" in claimed) {
    return refuseToken(claimed.refused);
}
moveClocksAfterResponse(
    claimed.run === null ? claimed.userId : claimed.run.triggeredBy.userId
);
if (claimed.run === null) {
    const data: RunnerClaimResult = { job: null };
    return Response.json({ data });
}
```

`runner/runs/[runId]/heartbeat/route.ts`: `maxDuration = 300` e `moveClocksAfterResponse(ctx.runner.userId)` logo
depois do bloco `!checked.ok`.

`runner/runs/[runId]/finish/route.ts`: só o comentário de `closeExpiredCycleRun`. Ele diz que o board só fecha uma run
vencida quando alguém o lê, o que deixa de valer; o motivo passa a ser que o ciclo segue sem esperar o próximo minuto.

`cron/cycle-schedules/route.ts`, depois do laço das agendas:

```ts
const active = await boardRepository.listByIds(
    await runRepository.listBoardIdsWithActiveRuns()
);
for (const board of active) {
    await tickSafely(board, UNREAD_BOARD_SYNC);
}
return Response.json({
    data: { boards: boards.length, fired, moved: active.length },
});
```

### 10.6 Documentação a atualizar no `/develop`

| Arquivo | O quê |
|---|---|
| `docs/board/ARCHITECTURE.md:80-83` e `:130` | o runner e o cron também movem o relógio; campo `clockMovedAt` |
| `docs/board/CONTRACT.md:218-219`, `:236`, `:348` | `claim` e heartbeat movem o relógio; o limite de tempo não depende mais só da leitura do quadro; a garantia de um movimento por minuto |
| `docs/PRE-PRODUCTION.md:322-349` | o item do agendador: o runner cobre quem tem máquina ligada, o cron diário cobre o resto; o texto cita leitura de 5 s, que hoje é 15 s |
| `docs/PRE-PRODUCTION.md:367-380` | resposta do cron com `moved` |
| `docs/SETUP.md:134` | `CRON_SECRET` também protege a varredura de boards com execução ativa |

## 11. Ordem de implementação e commits

1. `feat(kanban-contract): minimum interval between two moves of a board clock`
2. `feat(api): move a board clock at most once a minute` (mapper, trava, `tick-safely`, testes)
3. `feat(api): move the clocks of the owner's boards after a runner poll or heartbeat` (consultas, `claimNext`,
   `board-clock.ts`, rotas, testes)
4. `feat(api): sweep boards with live runs in the daily cron`
5. `docs: board clock moved by runners and the daily cron`
6. `docs(features): unattended-board-clock`

Rollback: reverter os commits. `clockMovedAt` fica no documento sem leitor.

## 12. Decisões tomadas

| # | Decisão | Regra | Produto? | Alternativa descartada |
|---|---|---|---|---|
| D1 | Achar boards por `activeRunCount > 0` e só então ler as associações | `least_impact` | não | `memberUserIds` com `array-contains`: índice composto, backfill e mais um campo para manter |
| D2 | Aceitar 3 leituras por consulta ociosa, com o `claimNext` ainda em 2 | `spec` (movimento a cada 2 min com runner ocioso) | não | olhar só a cada 5 min quando não havia nada ativo: economiza 432 leituras por dia e atrasa a detecção |
| D3 | Uma olhada por minuto por pessoa, em memória | `repo_pattern` (`guard-cache.ts`) | não | campo no runner, com escrita a mais no heartbeat |
| D4 | Trava em `clockMovedAt`, em transação, sem tocar `revision` nem `updatedAt` | `repo_pattern` (`claimPullRequestCheck`) | não | escrita condicional por `updateTime`, sem precedente no repo |
| D5 | Sem a trava, a tela lê as execuções ativas e não age; o prazo vencido e a tentativa agendada na nuvem podem levar até cerca de 75 s, contra 15 s hoje | `spec` (a trava soma as telas) | sim | manter o movimento a cada leitura da tela, que contraria o corte |
| D6 | O `finish` por prazo dentro de ciclo move na hora, fora da trava | `least_impact` | não | passar pela trava e atrasar o ciclo em até um minuto |
| D7 | No emulador, run `fake` ou na fila ignora o minuto | `least_impact` | não | intervalo zero no emulador inteiro: esconderia a trava do `/test` |
| D8 | Trabalho em `after()`, com `maxDuration = 300` | `repo_pattern` (`boards/setup`) | não | esperar com teto de tempo dentro da resposta |
| D9 | Varredura no cron de agendas, depois delas, partindo das runs ativas | `least_impact` | não | terceiro cron, ou partir de `activeRunCount`, que não vê `null` |
| D10 | Só conta membro ativo com papel efetivo guardado | `repo_pattern` (regra de ouro 13) | não | consultar o GitHub a cada movimento |
| D11 | `claimNext` devolve `{ run: null, userId }` no lugar de `null` | `least_impact` | não | reler o runner na rota, com uma leitura a mais |

## 13. Divergências entre a spec e o código

- **Teto de 2 leituras.** Já está todo usado pelo `claim`. Qualquer busca de boards o ultrapassa (D2).
- **"Runner perdido"** só vale depois do primeiro heartbeat. Antes dele, a execução espera o prazo da etapa.
- **Quem solta a repetição** quase nunca é o `pumpBoard` do relógio. Com um runner online, a tentativa já sai promovida
  e o `claim` respeita o horário. O relógio é necessário para fechar a run e para soltar o que espera na nuvem ou em
  coluna com limite.
- **Associação "membro".** Quem aceitou o convite e nunca abriu o board ainda não tem papel no GitHub conferido
  (`board-member.repository.ts:180-207`) e fica fora até abrir uma vez.
- **"Uma vez por minuto" é o máximo.** Com um único runner a 30 s, a variação do relógio leva o intervalo a 60 a 90 s.

## 14. Riscos

- **Muitos boards ativos o dia todo** aproximam as leituras da cota (seção 5). Gatilho para reavaliar: consumo diário
  acima de 25 mil leituras no painel do Firebase.
- **A consulta de boards ativos é global.** Numa instalação com muitas pessoas, cada runner paga pelos boards dos
  outros. Para o uso atual o custo é pequeno; `memberUserIds` com índice composto é a saída se isso mudar.
- **Função encerrada no meio do movimento.** Se ela morre entre fechar a última run de um card e avançar o ciclo, o
  ciclo só se corrige quando alguém abre a tela dele (`reconcileCycle`, `cycle.ts:445`). O risco já existia nas
  leituras; aqui fica menos visível porque ninguém está olhando.
- **Mais ações sem ninguém olhando.** `/fix-checks` e `/resolve-conflicts` podem rodar de madrugada. É o que a spec
  pede, e os tetos por PR e por dia continuam valendo.
- **Disputa pelo documento do board.** A trava soma uma transação por minuto às que já existem. O Admin SDK repete a
  transação que perde.

## 15. Pendências de infra

Nenhuma nova. Não há índice, variável nem regra a publicar. A reserva diária depende do `CRON_SECRET` já descrito em
`docs/PRE-PRODUCTION.md`; sem ele a rota responde `503 CRON_NOT_CONFIGURED` e só os runners movem o relógio.

## 16. Perguntas em aberto

Nenhuma. Tudo foi decidido na seção 12.
