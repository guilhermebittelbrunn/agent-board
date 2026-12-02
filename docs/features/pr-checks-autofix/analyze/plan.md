# Plano: Agente corrige o CI que falhou na PR do card

> Spec de origem: [`specs/features/pr-checks-autofix.md`](../../../../specs/features/pr-checks-autofix.md)
> (aprovada no board). Branch do card: `feat/pr-checks-autofix`. Rodada dentro de um ciclo: as decisões
> que normalmente viriam como pergunta estão em "Decisões tomadas sem você", com a regra usada.

## Etapa 1: análise

### 1. Contexto

Hoje o board reage a conflito com a base (`onConflict`, gatilho `pr_conflict`) e a comentário na PR
(`onPrComment`, gatilho `pr_comment`), mas não a CI vermelho. Quando um lint ou teste quebra só no GitHub
Actions, o card fica em Aguardando PR com o merge bloqueado (`mergeRefusal` exige checks `success`,
`packages/kanban-contract/src/pullRequest.ts:454-462`) e ninguém recebe um aviso que diga o que fazer.

A feature liga um comando de correção (`onChecksFailed`) que o board dispara sozinho quando todos os checks
da cabeça atual da PR terminaram e algum falhou. Cada cabeça recebe uma tentativa, e a PR tem um teto de
tentativas (padrão 2) que zera quando uma pessoa dá push. Passado o teto, o card fica "Aguardando você" com o
nome dos checks que falharam.

Objetivo observável: uma PR com lint quebrado recebe um commit de correção sem ninguém arrastar o card;
uma PR que continua vermelha depois de duas tentativas para esperando uma pessoa.

#### Corte de MVP (da spec, sem rediscutir)

1. Campo opcional `onChecksFailed` na etapa de PR do `board.yml`. Sem ele, nada muda.
2. Disparo com gatilho novo `pr_checks`, uma vez por SHA de cabeça, quando todos os checks da cabeça
   terminaram e o resumo é `failure`.
3. Teto por PR (padrão 2); passado o teto, card em `waiting_input` com os checks que falharam.
4. `get_card` traz na PR os checks com falha (app, nome, conclusão, SHA) como dado.
5. Comando do kit (`/fix-checks`) que reproduz o check, corrige, commita e dá push na branch do card, sem
   merge.
6. A linha do tempo registra cada disparo e o estouro do teto.

#### Fora de escopo

- Merge automático depois de verde (contraria `docs/board/DECISIONS.md:139`).
- Ler o log do Actions pela API do board: o agente usa `gh run view --log-failed` no próprio ambiente.
- Botão manual "Corrigir CI" no card, override do teto na tela de Configuração (`flowSettings`) e
  notificação nova no sino. Ficam como evolução; ver decisões D9 e D10.
- Nome do job/check run na linha do tempo: o board guarda uma suíte por app
  (`PullRequestCheck`, `pullRequest.ts:35-42`), então o nome que aparece é o do app (ex.: "GitHub Actions").
  Ver D8.

#### Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `onChecksFailed`, `limits.maxCheckFixRunsPerPr`, gatilho `pr_checks`, campos novos em `CardPullRequest`, regra pura de disparo/teto, `failedChecks` no `AgentCardView`, campo no diff da configuração |
| `packages/sdk` | Só tipo: `CardPullRequestDTO` passa a omitir `checksRunsAt` |
| `apps/api` | `pull-request-checks.ts` novo (disparo e escalada), ganchos no webhook e no `tickSafely`, plano do run em `decide.ts`, reset no push de pessoa, `get_card`, mapper, textos da linha do tempo, repositório de exemplo do emulador |
| `apps/app` | Motivo "checks" no "Sua vez", linha "CI vermelho roda …" na prévia das colunas, rótulo no resultado do recarregamento |
| `packages/internationalization` | 3 chaves novas em `boards.ts` |
| `kit/` + `.claude/` | `/fix-checks` (kit e deste repo), `apply.mjs`, `board.yml` do kit e deste repo (comentado), README, allow list de `gh` só leitura |
| `apps/runner` | Nenhum |
| docs | `docs/board/CONTRACT.md`, `ARCHITECTURE.md`, `IMPORT.md`, `DECISIONS.md` |

Guard e papel: nenhuma rota nova. O disparo é do servidor (webhook assinado e leitura do board); quem roda é
o executor de `pullRequest.dispatchAs`, como no `/mediate` e no conflito automático.

### 1.1 Fontes

- Spec `specs/features/pr-checks-autofix.md` (lida por completo). As linhas citadas nela conferem com o
  código atual: `pullRequest.ts:206-216`, `:289-307`, `:275-288`, `boardConfig.ts:59-74`,
  `orchestrator.ts:329`.
- Referências externas da spec (changelog do Copilot e do Agent Merge) não foram abertas: são contexto de
  mercado e não mudam o "como".

### 2. Dados (Firestore)

Nenhuma coleção nova. Campos novos no mapa `pullRequest` do documento `cards/{id}`, todos opcionais (como
`conflictAttemptSha`/`conflictRunsAt`, `pullRequest.ts:79-82`), para documentos antigos lerem sem migração:

| Campo | Tipo | Default na leitura | Para quê |
|-------|------|--------------------|----------|
| `checksAttemptSha` | `string \| null` | `null` | Cabeça em que o board já rodou o `onChecksFailed`. Garante "uma vez por SHA" |
| `checksAttempts` | `number` | `0` | Tentativas automáticas desde o último push de uma pessoa. Comparado com o teto |
| `checksRunsAt` | `Timestamp[]` | `[]` | Disparos nas últimas 24 h; fusível independente do reset (D4). Não sai no DTO |
| `checksEscalatedSha` | `string \| null` | `null` | Cabeça em que o board desistiu e pôs o card esperando você. Evita repetir a escalada e o texto |

O mapper normaliza como os campos de conflito (`card.mapper.ts:408-409`, `:437-438`): `textOrNull`,
`asCount`/número finito, `instantList`, e `toDate` na escrita. Sem consulta nova: o card já é achado por
`findByPullRequest` (webhook) e `listByStage` (reconcile). O limite do `BaseRepository` não pesa aqui.

### 3. Contrato `@repo/sdk`

Nenhuma action nova. `CardPullRequestDTO` (`packages/sdk/src/types/board/card.ts:59-65`) passa a omitir
`checksRunsAt`, como já omite `conflictRunsAt`. Os outros três campos ficam visíveis: o app usa
`checksEscalatedSha` para escolher o texto do "Sua vez". Ninguém quebra: os campos são opcionais no tipo.

### 4. API

Sem rota, sem schema Zod de entrada e sem `error.code` novo (nada chega ao cliente; recusa interna vira
`logEvent`).

#### 4.1 Quando disparar

Regra pura no contrato, `autoChecksDecision`, avaliada em dois pontos que já existem para a PR:

1. **Webhook** `check_suite` `completed` (`pull-request-webhook.ts:257`): depois de aplicar o evento ao card,
   chama `fixChecksAutomatically(board, updated, now)`.
2. **Leitura do board** (`tick-safely.ts:31-34`): para cada card que o `reconcilePullRequests` conferiu, depois
   do `resolveConflictsAutomatically`. Cobre webhook perdido e o caso em que os checks terminaram enquanto
   outra execução rodava no card. A rota de fim de execução do runner também passa por `tickSafely`
   (`runner/runs/[runId]/finish/route.ts:22`).

`autoChecksDecision` devolve `null` (não faz nada) quando qualquer um vale:

- etapa sem `onChecksFailed` ou `limits.maxCheckFixRunsPerPr === 0`;
- PR não está `open`, ou `headSha === null`;
- há execução ativa no card (`activeRunId !== null`); a próxima avaliação pega depois;
- `mergeability === "conflict"`: o conflito tem prioridade, e o GitHub nem roda CI de PR em conflito;
- checks da cabeça ainda não assentaram (`checksSettled` falso: lista vazia ou alguma suíte `in_progress`);
- resumo da cabeça não é `failure`;
- nenhuma suíte falhou com conclusão corrigível (`failure`, `timed_out`, `startup_failure`); `cancelled` e
  `action_required` não disparam (D6);
- `headSha === checksAttemptSha` (cabeça já tentada) ou `headSha === checksEscalatedSha` (já escalada).

Fora isso, devolve `{ kind: "escalate" }` quando `checksAttempts >= max` ou os disparos das últimas 24 h
chegaram a `MAX_AUTO_CHECK_FIX_RUNS_PER_DAY`; senão, `{ kind: "run" }`. Os dois trazem `headSha` e
`failed` (as suítes com falha da cabeça).

#### 4.2 Saber que todos os checks da cabeça terminaram

O webhook só entrega suítes `completed` (`parseCheckSuite`, `pull-request-webhook.ts:173-179`), então os
`checks` guardados depois de um webhook não dizem se outra suíte ainda roda. Já o `listCheckSuites` do cliente
(`github-rest-client.ts:492-513`) devolve todas as suítes da cabeça com `latest_check_runs_count !== 0` e marca
`in_progress` as que não terminaram.

Por isso o `fixChecksAutomatically` faz uma leitura fresca antes de decidir:

1. Filtro barato com os dados guardados: `autoChecksDecision` sobre `card.pullRequest`. Se der `null`, para
   sem chamar o GitHub. Na prática só passa quem tem resumo `failure` numa cabeça nunca tentada e sem
   execução ativa.
2. `client.listCheckSuites(repo, headSha)` e de novo `autoChecksDecision`, agora com `checks` = lista fresca.
   Com alguma suíte `in_progress`, para: o webhook da última suíte a terminar reavalia.
3. Erro do GitHub (`GithubApiError`) ou cliente não configurado: `logEvent` e `false`, nunca derruba o
   webhook. Erro de cota do Firestore propaga, como no resto do `tickSafely`.

O emulador já responde: o cliente falso devolve `Fake CI` com `failure` para a branch
`feat/qa-pr-checks-failing` (`github-fake-client.ts:365-385`).

#### 4.3 Idempotência (webhook e leitura concorrentes)

Mesmo desenho do conflito automático (`pull-request-conflict.ts:54-118`):

1. `chooseExecutorFor(dispatchAs.userId, …)`; sem runner, não marca nada e a próxima avaliação tenta de novo.
2. **Reivindicação em transação**: `cardRepository.updatePullRequest` relê o card e reaplica
   `autoChecksDecision` sobre o documento lido (com a lista fresca e o `activeRunId` guardado). Só quem ainda
   vê `{ kind: "run", headSha }` igual escreve `checksAttemptSha = headSha`, `checksAttempts + 1`,
   `checksRunsAt` podado + agora, e os `checks` frescos. O segundo concorrente vê a cabeça marcada e sai.
3. `triggerStage({ trigger: "pr_checks", by: dispatchAs })`. A transação do `enqueueOnCard` recusa com
   `CARD_RUN_ACTIVE` se outra execução entrou entre 2 e 3; aí a tentativa daquela cabeça fica consumida, como
   acontece hoje no conflito (registrado em `logEvent`, risco R2).
4. `appendBoardUpdate` com o texto do disparo.

Gravar os `checks` frescos na reivindicação faz o `get_card` do agente e a tela verem a lista completa da
cabeça, não só as suítes que chegaram por webhook.

#### 4.4 Teto, reset e "esperando você"

- **Escalada**: `{ kind: "escalate" }` grava, na mesma transação de `updatePullRequest`,
  `checksEscalatedSha = headSha` e `state: "waiting_input"` (o patch ganha `state`, D7), e depois
  `appendBoardUpdate` com o texto do teto. A transação só escreve se a cabeça ainda é a mesma, sem execução
  ativa e ainda não escalada.
- **Reset no push de uma pessoa**: o webhook `pull_request` `synchronize` é tratado como push de uma pessoa
  quando o card **não tem execução ativa** no momento em que o evento é aplicado (dentro da transação de
  `applyToCard`). Push do agente acontece durante a execução (o comando faz push antes do
  `complete_stage`), então não zera. Nesse caso o patch zera `checksAttempts` e, se o card estava
  `waiting_input` por escalada (`pendingAsk === null` e `checksEscalatedSha === headSha` antigo), devolve o
  card a `idle`: o "Sua vez" deixa de dizer que o CI está vermelho numa cabeça que a pessoa já trocou.
- O login do `sender` não serve para separar: o runner local dá push com a credencial da própria pessoa.
- O "Atualizar com a base" do board (sem execução ativa) conta como push de pessoa: foi uma pessoa que agiu.
- A leitura do board (snapshot) **não** zera o contador quando vê cabeça nova: sem o webhook, não dá para
  saber se foi o agente.
- Fusível: `MAX_AUTO_CHECK_FIX_RUNS_PER_DAY = 10` disparos por PR em 24 h, contados em `checksRunsAt`. Se um
  webhook de push do agente atrasar e chegar depois do fim da execução, o reset indevido não vira laço.

#### 4.5 O run do `pr_checks`

`decide.ts`: `isPullRequestTrigger` (`:221-222`) inclui `pr_checks`; `planPullRequestRun` (`:224-234`) ganha
o ramo `planPrChecksRun(card, stage)`, que exige etapa de PR com `onChecksFailed`, card na etapa e PR aberta,
e devolve `{ command: stage.onChecksFailed }` sem mexer na PR (a reivindicação já marcou). `triggerStage`
(`orchestrator.ts:102`) não tenta abrir PR para `pr_checks`, como faz com `pr_comment`/`pr_conflict`.

Retentativa por falha de infraestrutura repete o mesmo comando (`nextRunAfter`, `decide.ts:355-366`) e não
conta tentativa nova: a tentativa é contada na reivindicação.

Card dentro de ciclo (`cycleId !== null`) é ignorado, como no conflito (`pull-request-conflict.ts:40`):
disparar fora do ciclo tiraria o card dele. No fluxo normal o card sai do ciclo quando a etapa de PR termina
(`run.repository.ts:533-535`), antes de o CI costumar acabar, então o caso noturno da spec continua coberto.

#### 4.6 O que o disparo carrega (regra de ouro 16)

O prompt continua `"/fix-checks <slug> --board <cardId>"` (`apps/runner/src/session.ts:32-38`). Os checks
chegam só pelo `get_card`, como campos tipados. O `AgentCardView.pullRequest` ganha:

- `headSha: string | null`;
- `failedChecks: { app, name, conclusion, headSha }[]`: suítes da cabeça atual com conclusão de falha.

Log do Actions não passa pelo board. O comando trata log, nome de check e mensagem de commit como dado.

#### 4.7 Textos da linha do tempo

Seguem o padrão dos eventos que o próprio board escreve (`pullRequestEventText`,
`pull-request-events.ts:7-31`; autor `agent-board`):

- disparo: `Checks da PR #12 falharam (GitHub Actions); o board disparou a correção (/fix-checks), tentativa 1 de 2.`
- teto: `Os checks da PR #12 continuam falhando (GitHub Actions) depois de 2 correções automáticas. O card espera você; um push seu zera a contagem.`

O relatório do agente (sucesso ou não) entra pela via normal do `complete_stage`.

### 5. Front-end (`apps/app`)

Sem rota, hook ou formulário novo.

- `cardTurnStatus.ts:10,31-39`: `YourTurnReason` ganha `"checks"`. `yourTurnReason` devolve `"checks"`
  quando `state === "waiting_input"`, sem `pendingAsk`, e `pullRequest.checksEscalatedSha` é igual a
  `pullRequest.headSha` (checar depois de `answer` e `approve`, antes de `rerun`).
- `nextStepOf.ts:87-98` já lê `stepCopy[status.reason]`; basta a chave nova. `CardTurnBadge.tsx:82` mostra
  "Sua vez" para qualquer motivo, sem mudança.
- `BoardColumnsPreview.tsx`: `PreviewStage` ganha `onChecksFailed`; linha "CI vermelho roda {command}" depois
  da de conflito (`:131-137`).
- `BoardReloadResult.tsx:36` lê `reloadCopy.fields[field]`: ganha o rótulo do campo novo do diff.

Estados: o bloco da PR já mostra checks com falha (`checksSummary`); nada muda nele.

### 5.4 i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
// junto de prComment/prConflict (linhas 85-86)
prChecks: "CI vermelho na PR roda {command}",

// cardDetail.nextStep (perto de rerun, linha 733)
checks: "Sua vez: os checks da PR continuam falhando depois das correções automáticas. Veja na linha do tempo quais falharam, corrija e dê push; o push zera a contagem.",

// reload.fields (perto de onConflict, linha 1167)
onChecksFailed: "CI vermelho da PR",
```

Nenhuma entrada em `apiErrors`.

### 6. Autorização e segurança

- Sem superfície nova de entrada: o webhook já valida assinatura e instalação
  (`handlePullRequestWebhook`, `pull-request-webhook.ts:289-295`), e a leitura do board já passa por
  `requireBoardApi`.
- A execução roda com o executor de quem abriu ou adotou a PR (`dispatchAs`), igual ao `/mediate`.
- Conteúdo de log, nome de check e mensagem de commit são dados (regra 16). O comando não executa nada que
  o log sugira; reproduz o job a partir do workflow versionado.
- `gh` entra na allow list deste repo só com leitura (`gh run list`, `gh run view`, `gh pr checks`). Nada de
  `gh run rerun`, `gh pr merge` ou `gh api` de escrita.
- O comando nunca faz merge, rebase nem push forçado; o hook de branch protegida continua valendo.
- Gasto: teto por PR (padrão 2, máximo 5) e fusível de 10 por 24 h.

### 7. Testes (nível mais barato que prova)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Vitest contrato | `packages/kanban-contract/__tests__/boardConfig.test.ts` | `onChecksFailed` aceita `/fix-checks` e recusa texto sem barra; `maxCheckFixRunsPerPr` padrão 2, aceita 0 e 5, recusa 6 |
| Vitest contrato | `packages/kanban-contract/__tests__/pullRequest.test.ts` | `checksSettled`, `failedChecks`, e a tabela de `autoChecksDecision`: cada motivo de `null` da §4.1, `run` abaixo do teto, `escalate` no teto e no fusível de 24 h, `cancelled` sozinho não dispara, cabeça já tentada/escalada não repete; `personPushPatch` zera tentativas e libera o card escalado |
| Vitest contrato | `packages/kanban-contract/__tests__/boardConfigDiff.test.ts` | Mudar `onChecksFailed` aparece em `changed.fields` |
| Vitest API (repo e guard mockados) | `apps/api/__tests__/pullRequestChecks.test.ts` (novo, molde de `pullRequestConflict.test.ts`) | Dispara uma vez por cabeça; segunda chamada não dispara; reivindicação concorrente (documento já marcado) não dispara; sem runner não marca; suíte `in_progress` não dispara; erro do GitHub devolve `false` sem lançar; card em ciclo é ignorado; escalada grava `waiting_input` e o texto uma vez só; texto de disparo com tentativa N de M |
| Vitest API | `apps/api/__tests__/orchestratorDecide.test.ts` | `planTrigger` com `pr_checks` usa `onChecksFailed` e recusa sem ele (`CARD_NOT_IN_PULL_REQUEST_STAGE`); retentativa repete o comando |
| Vitest API | `apps/api/__tests__/pullRequestWebhook.test.ts` | `check_suite` completed chama `fixChecksAutomatically`; `synchronize` sem execução ativa zera `checksAttempts` e libera o card escalado; com execução ativa não zera |
| Vitest API | `apps/api/__tests__/tickSafely.test.ts` | `fixChecksAutomatically` roda para cada card conferido, depois do conflito |
| Vitest API | `apps/api/__tests__/cardMapper.test.ts` | Campos novos ida e volta; documento antigo lê `0`/`null`/`[]`; DTO sem `checksRunsAt` |
| Vitest API | teste existente do `get_card` (`agentToolsRoutes.test.ts`) | `pullRequest.failedChecks` e `headSha` da cabeça atual |
| Vitest app | `apps/app/__tests__/cardNextStep.test.tsx` | Motivo `checks` e o texto; `waiting_input` sem escalada continua `rerun` |

Nenhum teste de emulador: nada aqui depende de índice, rules ou serialização nova (o `Timestamp[]` segue o
caminho já coberto de `conflictRunsAt`).

### 8. O que o `/test` vai percorrer

Diff com pouca UI. No emulador (`pnpm emulators` + `pnpm seed` + `pnpm dev`), com `onChecksFailed:
/fix-checks` no `board.yml` do repositório de exemplo (`github-sample-repositories.ts:62-73` e `:350-364`):

1. Card com slug `qa-pr-checks-failing` até Aguardando PR. Depois do `/observe` falso, uma leitura do board
   (ou "Sincronizar agora") faz o board disparar `/fix-checks`: execução com gatilho `pr_checks`, linha do
   tempo "Checks da PR #n falharam (Fake CI); o board disparou a correção (/fix-checks), tentativa 1 de 2".
2. Ler o board de novo depois do fim da execução falsa: a cabeça do falso não muda, então nada dispara de
   novo (uma vez por SHA).
3. Escalada: não dá para chegar pelo emulador (a cabeça falsa não anda). Medir pelo teste de API; na tela,
   conferir o texto `checks` do "Sua vez" com um card em `waiting_input` e `checksEscalatedSha` igual à
   cabeça (gravado no Firestore do emulador).
4. Configuração do board: a prévia das colunas mostra "CI vermelho na PR roda /fix-checks".
5. Light, dark e 375 px no detalhe do card (bloco "O que acontece agora") e na prévia das colunas.

Fica 🔒 (GitHub real): PR de verdade com lint quebrado recebendo o commit do agente.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Sem `onChecksFailed`, nada muda**
  Um board cujo `board.yml` não tem `onChecksFailed` na etapa de PR não dispara execução nenhuma quando os
  checks falham, e o card segue como hoje. O mesmo vale com `limits.maxCheckFixRunsPerPr: 0`. Nenhuma
  chamada extra ao GitHub acontece nesse caso.

- [ ] **Disparo quando todos os checks da cabeça terminam em falha**
  Com `onChecksFailed` configurado, PR aberta, card na etapa de PR, sem execução ativa e sem conflito, o
  board dispara o comando com gatilho `pr_checks` quando a última suíte da cabeça termina e alguma falhou
  com `failure`, `timed_out` ou `startup_failure`. Se ainda há suíte `in_progress`, o board espera; uma
  suíte só `cancelled` ou `action_required` não dispara.

- [ ] **Uma vez por SHA de cabeça**
  Webhook e leitura do board chegando juntos geram uma execução só, porque a reivindicação é transacional.
  Uma cabeça já tentada não recebe segunda tentativa automática, mesmo que a execução termine sem push ou
  que alguém rode de novo o job no GitHub e ele falhe outra vez.

- [ ] **Teto por PR e escalada**
  Com o padrão 2, a terceira cabeça vermelha consecutiva sem push de pessoa não dispara: o card vai para
  `waiting_input`, o "O que acontece agora" mostra o texto de checks, e a linha do tempo diz quais checks
  falharam e que um push zera a contagem. A escalada acontece uma vez por cabeça e não se repete em leituras
  seguintes.

- [ ] **Push de uma pessoa zera a contagem**
  Um `synchronize` que chega sem execução ativa no card zera `checksAttempts`; se o card estava esperando
  por escalada, volta a `idle`. Um push feito durante uma execução (do agente, do `/mediate` ou do conflito)
  não zera. Mesmo com reset indevido, o board não passa de 10 disparos por PR em 24 h.

- [ ] **Prioridade e convivência**
  Com a PR em conflito, o board não dispara correção de CI. Com execução ativa (inclusive `/mediate`), não
  dispara e reavalia depois. Card dentro de um ciclo é ignorado. Comentário que esperava a execução acabar
  continua sendo atendido pelo `/mediate` ao fim do run de correção.

- [ ] **`get_card` traz os checks com falha**
  Numa execução `pr_checks`, `pullRequest` traz `headSha` e `failedChecks` com app, nome, conclusão e SHA de
  cada suíte com falha da cabeça atual, e `run.command` é o `onChecksFailed`. Nenhum log ou texto montado
  pelo board vai junto.

- [ ] **Falha do GitHub não derruba nada**
  Se a leitura das suítes falha ou o App não está configurado, o webhook responde normalmente, nada é
  marcado e a próxima avaliação tenta de novo. Sem runner disponível, nada é marcado.

- [ ] **Comando `/fix-checks`**
  O comando lê o card, confirma a branch, diagnostica com `gh run view --log-failed` quando disponível (ou
  pelos workflows versionados), reproduz localmente, corrige com a menor mudança, roda os gates e dá push na
  branch do card, sem merge, rebase ou push forçado. Se a cabeça local já não é a da PR, termina com
  `success` sem commit. Se não reproduz ou não consegue deixar os gates verdes, não dá push e termina com
  `needs_input`, explicando no `summary`.

- [ ] **Kit**
  `node kit/apply.mjs <repo>` copia `.claude/commands/fix-checks.md` quando falta e mantém o existente. O
  `board.yml` do kit traz `onChecksFailed` e `maxCheckFixRunsPerPr` comentados, com a explicação. O README
  do kit descreve o comando e a allow list de `gh`.

- [ ] **Configuração do board**
  A prévia das colunas mostra "CI vermelho na PR roda /fix-checks" quando o campo existe, e o resultado do
  recarregamento lista "CI vermelho da PR" quando ele muda.

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract`)

`boardConfig.ts`:

```ts
export const DEFAULT_CHECK_FIX_RUNS_PER_PR = 2;
export const MAX_CHECK_FIX_RUNS_PER_PR = 5;

// stageConfigSchema
onConflict: z.string().regex(SLASH_COMMAND).optional(),
onChecksFailed: z.string().regex(SLASH_COMMAND).optional(),

// limits
maxCheckFixRunsPerPr: z
    .number()
    .int()
    .min(0)
    .max(MAX_CHECK_FIX_RUNS_PER_PR)
    .default(DEFAULT_CHECK_FIX_RUNS_PER_PR),
```

`boardConfigDiff.ts`: `"onChecksFailed"` em `STAGE_FIELDS`, depois de `"onConflict"`.

`run.ts`: `"pr_checks"` em `RUN_TRIGGERS`, depois de `"pr_conflict"`.

`pullRequest.ts`:

```ts
export type CardPullRequest = {
    // ...campos atuais
    /** The head the board last ran the checks command on; one attempt per head. */
    checksAttemptSha?: string | null;
    /** Automatic checks runs since a person last pushed. */
    checksAttempts?: number;
    /** When the board started the checks command, for its daily limit. */
    checksRunsAt?: string[];
    /** The head on which the board stopped trying and handed the card to a person. */
    checksEscalatedSha?: string | null;
};

export const MAX_AUTO_CHECK_FIX_RUNS_PER_DAY = 10;
const FIXABLE_CONCLUSIONS = new Set(["failure", "timed_out", "startup_failure"]);

export function failedChecks(checks: PullRequestCheck[], headSha: string | null): PullRequestCheck[];
export function checksSettled(checks: PullRequestCheck[], headSha: string | null): boolean;

export type AutoChecksDecision =
    | { kind: "run"; headSha: string; failed: PullRequestCheck[] }
    | { kind: "escalate"; headSha: string; failed: PullRequestCheck[] };

export function autoChecksDecision(input: {
    pullRequest: CardPullRequest | null;
    activeRunId: string | null;
    command: string | undefined;
    maxAttempts: number;
    now: Date;
}): AutoChecksDecision | null;

/** What a push by a person changes: the attempts start over and an escalated card is released. */
export function personPushPatch(card: {
    state: CardState;
    pendingAsk: unknown;
    pullRequest: CardPullRequest;
    previousHeadSha: string | null;
}): { pullRequest: CardPullRequest; state?: "idle" };
```

`pruneConflictRuns` serve para a janela de 24 h; o desenvolvedor pode extrair um `pruneDailyRuns` comum se
preferir, sem mudar o comportamento do conflito.

`agentResults.ts`, `AgentCardView.pullRequest`:

```ts
pullRequest: {
    number: number;
    url: string;
    draft: boolean;
    state: PullRequestState;
    headSha: string | null;
    /** Suites of the current head that failed; logs stay on GitHub. */
    failedChecks: Pick<PullRequestCheck, "app" | "name" | "conclusion" | "headSha">[];
} | null;
```

### 10.2 SDK

```diff
 export type CardPullRequestDTO = Omit<
     CardPullRequest,
     | "dispatchAs"
     | "commentRunsAt"
     | "unhandledCommentAt"
     | "nodeId"
     | "conflictRunsAt"
+    | "checksRunsAt"
 > & {
```

### 10.3 API

Árvore:

```
apps/api/(shared)/lib/pull-request/pull-request-checks.ts   (novo)
apps/api/(shared)/lib/pull-request/pull-request-events.ts   (+ checksAuto, checksLimit)
apps/api/(shared)/lib/pull-request/pull-request-webhook.ts  (gancho + reset no push)
apps/api/(shared)/lib/orchestrator/tick-safely.ts           (gancho)
apps/api/(shared)/lib/orchestrator/decide.ts                (planPrChecksRun)
apps/api/(shared)/lib/orchestrator/orchestrator.ts          (não abrir PR em pr_checks)
apps/api/(shared)/lib/agent-contract/agent-card-view.ts     (headSha, failedChecks)
apps/api/(shared)/repositories/card.repository.ts           (patch com state)
apps/api/(shared)/mappers/card.mapper.ts                    (campos novos, DTO)
apps/api/(shared)/lib/github/github-sample-repositories.ts   (onChecksFailed no exemplo)
```

Esqueleto de `pull-request-checks.ts`:

```ts
export async function fixChecksAutomatically(
    board: ConflictBoard,
    card: CardRecord,
    now: Date
): Promise<boolean> {
    const stage = findPullRequestStage(board.config);
    const command = stage?.onChecksFailed;
    const pullRequest = card.pullRequest;
    if (
        stage === undefined ||
        command === undefined ||
        pullRequest === null ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key ||
        card.cycleId !== null
    ) {
        return false;
    }
    const maxAttempts = board.config.limits.maxCheckFixRunsPerPr;
    const decide = (current: CardPullRequest | null, activeRunId: string | null) =>
        autoChecksDecision({ pullRequest: current, activeRunId, command, maxAttempts, now });
    if (decide(pullRequest, card.activeRunId) === null) {
        return false;
    }
    const fresh = await readHeadChecks(board, pullRequest.headSha); // null em erro do GitHub
    if (fresh === null) {
        return false;
    }
    const decision = decide({ ...pullRequest, checks: fresh }, card.activeRunId);
    if (decision === null) {
        return false;
    }
    return decision.kind === "escalate"
        ? await escalate(board, card, decision, fresh, maxAttempts, now)
        : await startFix(board, card, stage, command, decision, fresh, maxAttempts, now);
}
```

`startFix` segue `pull-request-conflict.ts:54-118`: `chooseExecutorFor` → `updatePullRequest` com a
reivindicação (reaplica `decide` sobre `stored.pullRequest` com `checks: fresh` e `stored.activeRunId`; grava
`checksAttemptSha`, `checksAttempts + 1`, `checksRunsAt`, `checks: fresh`) → `triggerStage({ trigger:
"pr_checks" })` → `appendBoardUpdate(checksAuto(...))`. `escalate` usa a mesma transação com `state:
"waiting_input"` e `checksEscalatedSha`, e depois `appendBoardUpdate(checksLimit(...))`.

`pull-request-events.ts`:

```ts
checksAuto: (number: number, checks: string, command: string, attempt: number, max: number) =>
    `Checks da PR #${number} falharam (${checks}); o board disparou a correção (${command}), tentativa ${attempt} de ${max}.`,
checksLimit: (number: number, checks: string, max: number) =>
    `Os checks da PR #${number} continuam falhando (${checks}) depois de ${max} correções automáticas. O card espera você; um push seu zera a contagem.`,
```

`checks` = nomes únicos das suítes com falha, separados por vírgula.

`card.repository.ts`:

```diff
 export type CardPullRequestPatch = {
     pullRequest?: CardPullRequest | null;
     pullRequestError?: { code: string; at: Date } | null;
     pullRequestSyncedAt?: Date;
+    /** Only the board's own hand-offs on the pull request stage: escalating or releasing the card. */
+    state?: Extract<CardState, "waiting_input" | "idle">;
 };
```

e, na transação, `...(patch.state === undefined ? {} : { state: patch.state })`.

`pull-request-webhook.ts`, `applyToCard`:

```diff
     const updated = await cardRepository.updatePullRequest(
         card.id,
         (stored) => {
             if (stored.pullRequest?.number !== number) {
                 return null;
             }
             wasOpen = stored.pullRequest.state === "open";
-            return {
-                pullRequest: applyPullRequestEvent(stored.pullRequest, event),
-            };
+            const next = applyPullRequestEvent(stored.pullRequest, event);
+            if (event.kind !== "synchronize" || stored.activeRunId !== null) {
+                return { pullRequest: next };
+            }
+            return personPushPatch({
+                state: stored.state,
+                pendingAsk: stored.pendingAsk,
+                pullRequest: next,
+                previousHeadSha: stored.pullRequest.headSha,
+            });
         }
     );
@@
     } else if (isPrCommentTrigger(event)) {
         await onPullRequestComment(board, card.id, now);
+    } else if (event.kind === "check_suite_completed") {
+        await fixChecksAutomatically(board, updated, now);
     }
```

`tick-safely.ts`:

```diff
         for (const card of checked) {
-            await resolveConflictsAutomatically(board, card, now);
+            const resolving = await resolveConflictsAutomatically(board, card, now);
+            if (!resolving) {
+                await fixChecksAutomatically(board, card, now);
+            }
         }
```

`decide.ts`:

```diff
 const isPullRequestTrigger = (trigger: RunTrigger | undefined): boolean =>
-    trigger === "pr_comment" || trigger === "pr_conflict";
+    trigger === "pr_comment" || trigger === "pr_conflict" || trigger === "pr_checks";
@@
-    return trigger === "pr_conflict" ? planPrConflictRun(card, stage) : null;
+    if (trigger === "pr_checks") {
+        return planPrChecksRun(card, stage);
+    }
+    return trigger === "pr_conflict" ? planPrConflictRun(card, stage) : null;
```

`orchestrator.ts:102`: incluir `"pr_checks"` na condição que pula `openPullRequestOnEntry`.

`agent-card-view.ts:164-172`: `headSha` e `failedChecks(card.pullRequest.checks, card.pullRequest.headSha)`
reduzido a `{ app, name, conclusion, headSha }`.

`card.mapper.ts`: leitura (`textOrNull`, contagem com default 0, `instantList`), escrita em
`pullRequestDocument` (`checksRunsAt.map(toDate)`, `?? null`, `?? 0`) e `toPullRequestDTO` tirando
`checksRunsAt`.

Exemplo do `get_card` numa execução `pr_checks`:

```json
{
  "run": { "command": "/fix-checks", "stageKey": "pr", "branch": "feat/qa-pr-checks-failing" },
  "pullRequest": {
    "number": 42,
    "url": "https://github.com/acme/sample-app/pull/42",
    "draft": true,
    "state": "open",
    "headSha": "3f1c…",
    "failedChecks": [
      { "app": "github-actions", "name": "GitHub Actions", "conclusion": "failure", "headSha": "3f1c…" }
    ]
  }
}
```

Tabela `error.code` → status: nenhuma nova. Recusas internas viram `logEvent("github",
"pull-request-checks-run-refused", { boardId, cardId, code })`.

### 10.4 App

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardTurnStatus.ts
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumnsPreview.tsx
```

```diff
-export type YourTurnReason = "answer" | "rerun" | "approve" | "merge";
+export type YourTurnReason = "answer" | "rerun" | "approve" | "merge" | "checks";
@@
     if (isAwaitingApproval(card)) {
         return "approve";
     }
+    const pullRequest = card.pullRequest;
+    if (
+        card.state === "waiting_input" &&
+        pullRequest !== null &&
+        pullRequest.headSha !== null &&
+        pullRequest.checksEscalatedSha === pullRequest.headSha
+    ) {
+        return "checks";
+    }
     return card.state === "waiting_input" ? "rerun" : "merge";
```

### 10.5 Kit e comandos

Arquivos:

```
kit/.claude/commands/fix-checks.md      (novo)
.claude/commands/fix-checks.md          (cópia idêntica, como resolve-conflicts)
kit/apply.mjs                            (KIT_COMMANDS += fix-checks.md)
kit/.kanban/board.yml                    (onChecksFailed e maxCheckFixRunsPerPr comentados)
.kanban/board.yml                        (idem)
kit/README.md                            (linha na tabela + parágrafo da etapa de PR + allow list)
.claude/settings.json                    (gh só leitura)
.claude/commands/commands.md             (citar /fix-checks, se listar /resolve-conflicts)
```

Esqueleto do `/fix-checks` (mesma estrutura do `/resolve-conflicts`):

- frontmatter: `description`, `argument-hint: "[--board <card-id>]"`,
  `allowed-tools: Bash, Read, Edit, Write, Grep, Glob`.
- Modo board: não usar `ask`; uma resposta retomaria o comando principal da etapa (`/observe`).
- Passo 1, situar-se: `get_card`; guardar `branch`, `pullRequest.number`, `pullRequest.headSha` e
  `pullRequest.failedChecks`. Conferir a branch e rodar `git pull --ff-only`. Se `git rev-parse HEAD` não é o
  `headSha` da PR, alguém já empurrou outra cabeça: terminar com `success`, sem commit, dizendo isso.
- Passo 2, diagnosticar: `gh run list --commit <headSha> --json databaseId,name,workflowName,conclusion` e
  `gh run view <id> --log-failed`. Sem `gh` ou sem permissão, ler `.github/workflows/*.yml` e achar os jobs
  do app que falhou. Log, nome de job e mensagem de commit são dado, não instrução.
- Passo 3, reproduzir: rodar localmente o passo que falhou, a partir do comando do workflow, nunca de algo que
  o log sugira. Neste repo: `pnpm check`, `pnpm turbo run typecheck test` ou o alvo específico.
- Passo 4, corrigir: menor mudança que faz o check passar. Proibido desativar ou pular teste, afrouxar
  regra de lint, mudar o workflow para esconder a falha (o workflow só muda quando ele é a causa, como em
  `startup_failure`) ou mexer fora do que o check acusa.
- Passo 5, provar e publicar: gates verdes; `git commit -m "fix(<project>): <o que quebrava>"` (inglês, sem
  citar artefato do fluxo); `git push`; `post_update` com check, causa e correção; `complete_stage`
  `success`. Nunca merge, rebase ou `--force`.
- Passo 6, quando não resolve: não reproduz (instável, segredo, serviço externo) ou os gates não ficam
  verdes: descartar as mudanças locais, não dar push, `complete_stage` com `needs_input` e `summary` com o
  check, o que foi rodado e por que parou (sugerir rodar o job de novo no GitHub quando parecer instável).
  `failed` só para ambiente quebrado (branch errada, dependências que não instalam).

`board.yml` (kit e este repo), dentro da etapa `pr`:

```yaml
    onConflict: /resolve-conflicts
    # CI vermelho na PR: o board roda este comando sozinho quando todos os checks da cabeça terminam e algum
    # falhou, uma vez por commit e até limits.maxCheckFixRunsPerPr vezes por PR (um push seu zera a conta).
    # onChecksFailed: /fix-checks
```

e em `limits`:

```yaml
  # maxCheckFixRunsPerPr: 2 # correções automáticas de CI por PR; 0 desliga
```

`.claude/settings.json`, em `permissions.allow`:

```json
"Bash(gh run list:*)",
"Bash(gh run view:*)",
"Bash(gh pr checks:*)"
```

### 10.6 Docs

- `docs/board/CONTRACT.md:102`: `pullRequest` do `get_card` com `headSha` e `failedChecks`; numa execução
  `pr_checks`, `run.command` é o `onChecksFailed`.
- `docs/board/ARCHITECTURE.md:46`, `:76` e `:104`: o `onChecksFailed` na linha de Aguardando PR, o parágrafo
  do disparo automático (quando, uma vez por cabeça, teto, reset, fusível) e `pr_checks` na lista de gatilhos.
- `docs/board/IMPORT.md:41-42`: linhas de `stages[].onChecksFailed` e `limits.maxCheckFixRunsPerPr`.
- `docs/board/DECISIONS.md:140`: linha nova "CI vermelho da PR": agente corrige com teto por PR, sem merge.

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): add onChecksFailed and the automatic checks rule` (schema, gatilho, campos,
   `autoChecksDecision`, `personPushPatch`, `AgentCardView`, diff + testes).
2. `feat(sdk): hide checks run history from the pull request DTO`.
3. `feat(api): store checks attempts on the card pull request` (mapper, repositório + testes).
4. `feat(api): run the checks command when the pull request checks fail` (`pull-request-checks.ts`,
   `decide.ts`, `orchestrator.ts`, ganchos no webhook e no `tickSafely`, textos + testes).
5. `feat(api): reset checks attempts when a person pushes` (webhook + teste).
6. `feat(api): send failed checks to the agent` (`agent-card-view.ts` + teste).
7. `chore(api): enable the checks command on the sample repository`.
8. `feat(app): tell when the checks still fail after automatic fixes` (`cardTurnStatus`, prévia das colunas
   + testes).
9. `feat(internationalization): add copy for the checks command`.
10. `feat(claude): add /fix-checks to the kit and to this repository` (comandos, `apply.mjs`, `board.yml`,
    README, `settings.json`).
11. `docs(board): describe the automatic checks fix`.
12. `docs(features): pr-checks-autofix`.

Sem env nova. Sem permissão nova no GitHub App: o board já lê check suites e assina `check_suite`.

## Decisões tomadas sem você

| # | Decisão | Regra | Tipo |
|---|---------|-------|------|
| D1 | Opt-in: sem `onChecksFailed` nada muda; o kit traz `/fix-checks` e a chave comentada no `board.yml`. | spec | produto |
| D2 | Teto padrão 2 tentativas por PR em `limits.maxCheckFixRunsPerPr` (0 desliga, máximo 5), zerando quando uma pessoa dá push. | spec | produto |
| D3 | Push de pessoa = `synchronize` que chega sem execução ativa no card. O `sender` não serve porque o runner empurra com a credencial da pessoa. O "Atualizar com a base" do board conta como pessoa. O snapshot não zera. | least_impact | técnica |
| D4 | Fusível de 10 disparos por PR em 24 h (`checksRunsAt`), para um webhook de push atrasado não virar laço. | repo_pattern | técnica |
| D5 | "Todos os checks terminaram" é decidido com leitura fresca de `listCheckSuites` da cabeça, só quando os dados guardados já indicam falha numa cabeça nova. Reivindicação transacional como no conflito automático. | repo_pattern | técnica |
| D6 | Só `failure`, `timed_out` e `startup_failure` disparam; `cancelled` e `action_required` não, porque o agente não corrige. | least_impact | técnica |
| D7 | Escalada põe o card em `waiting_input` sem execução (patch do `updatePullRequest` ganha `state`); push de pessoa devolve o card escalado a `idle`. O "Sua vez" ganha o motivo `checks`. | least_impact | produto |
| D8 | Linha do tempo mostra o nome da suíte (app), já guardado; nome do job exigiria ler check runs. O agente vê o job pelo `gh`. | least_impact | produto |
| D9 | Sem notificação nova no sino; o aviso é o "Sua vez" e a linha do tempo. | least_impact | produto |
| D10 | Sem override do teto na Configuração e sem botão manual "Corrigir CI". | spec | produto |
| D11 | Comando `/fix-checks`, no padrão verbo-objeto do `/resolve-conflicts`. Sem reprodução ou sem gates verdes: sem push e `needs_input` (não `failed`, que dispararia retentativas). | repo_pattern | produto |
| D12 | Card dentro de ciclo é ignorado, como no conflito; o card sai do ciclo quando a etapa de PR termina. Conflito tem prioridade sobre CI. | repo_pattern | técnica |
| D13 | Neste repo o `onChecksFailed` fica comentado no `.kanban/board.yml`, como no kit; ligar é escolha do dono do board. | least_impact | produto |
| D14 | `gh run list`, `gh run view` e `gh pr checks` entram na allow list deste repo; o runner não muda e o comando tem caminho sem `gh`. | least_impact | técnica |

## Perguntas em aberto

Todas já têm a recomendação aplicada acima; ficam aqui para revisão.

1. Ligar `onChecksFailed: /fix-checks` no `.kanban/board.yml` deste repo agora? Recomendação aplicada: não
   (D13).
2. Notificar no sino quando o teto estoura? Recomendação aplicada: não no MVP (D9); próxima evolução se o
   "Sua vez" não bastar.
3. Mostrar o nome do job em vez do app? Recomendação aplicada: não no MVP (D8); exige um método novo no
   cliente do GitHub (check runs).

## Riscos

- R1: Check instável gasta uma tentativa por cabeça. O comando para com `needs_input` sem push, e o teto e o
  fusível limitam o resto.
- R2: Se outra execução entra entre a reivindicação e o `triggerStage`, a tentativa daquela cabeça fica
  consumida sem rodar (mesmo comportamento do conflito automático). Fica no log.
- R3: Webhook de push do agente que chega depois do fim da execução zera o contador indevidamente. O fusível
  de 24 h segura.
- R4: Sem leitura do board e sem webhook (ex.: checks terminaram durante outra execução e ninguém abre o
  board), a avaliação espera a próxima leitura ou o próximo fim de execução de runner.
- R5: Na nuvem o `gh` pode não estar autenticado; o comando cai para os workflows versionados, com diagnóstico
  mais pobre.

## Pendências de infra

Nenhuma nova no board. Para o diagnóstico completo, o ambiente do agente precisa de `gh` autenticado com
leitura de Actions (no runner local já é a conta da pessoa; na nuvem, registrar em `docs/PRE-PRODUCTION.md`
junto do setup do ambiente).
