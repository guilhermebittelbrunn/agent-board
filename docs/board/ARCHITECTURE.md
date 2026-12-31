# Arquitetura

O board decide, os agentes executam e tudo volta para o card. Só uma peça é nova — o agent-board (UI + API + orquestrador); quem executa são os mecanismos que o Claude Code já oferece, atrás de adapters.

```
                ┌──────────────────────────── agent-board ───────────────────────────┐
  você ──drag──▶│ apps/app (board)  ──SDK──▶  apps/api                               │
                │                               ├─ orquestrador (estados + fila)      │◀── webhooks do GitHub
                │                               ├─ contrato dos agentes (HTTP + MCP)  │     (PR, review, checks, merge)
                │                               └─ Firestore                          │
                └───────────────┬─────────────────────────────▲──────────────────────┘
                     dispara etapa (card, slug, etapa, branch)  │ relata (post_update, ask, complete_stage)
                                ▼                               │
                ┌────────────── executores (adapters) ─────────┴──────┐
                │ runner local (claude -p) │ nuvem (tarefa agendada) │ GitHub Actions (depois)
                └──────────────────────────┬───────────────────────────┘
                                           ▼
                         sessão Claude Code no repositório importado
                         /analyze · /develop · /review · /test  --board <card-id>
                                           │
                                           └── commit + push na branch do card
```

## Componentes

| Peça | Onde | Responsabilidade |
|------|------|------------------|
| Board | `apps/app` | Colunas, cards, linha do tempo, perguntas, membros, configuração |
| API | `apps/api` | CRUD de boards/cards/membros, guards por papel efetivo |
| Orquestrador | `apps/api` | Aplica `resolveTransition`, mantém a fila de execuções, limites WIP, retries e a fila dos ciclos |
| Contrato | `apps/api` | Endpoints HTTP e servidor MCP com as ferramentas de [CONTRACT.md](CONTRACT.md) |
| Webhooks | `apps/api` | Eventos do GitHub App: PR aberta, review, comentários, checks, merge, mudança de membros |
| Runner local | `apps/runner` (spec `local-runner`) | CLI na máquina de quem desenvolve: registra-se com um código do board, busca trabalho por polling, cria um worktree na branch do card e roda a etapa com `claude -p`. Guarda o log em `~/.agent-board-runner/logs/` |
| Domínio | `packages/kanban-contract` | `board.yml`, papéis, estados, transições, payloads |

## Ciclo do card

| Coluna | Comando | Sai quando |
|--------|---------|------------|
| Rascunhos | `/spec <slug> --board <card>` (comando do bloco `specAuthoring`) | Alguém aprova a spec; o card vai para o fim de Tarefas |
| Tarefas | — | Alguém arrasta o card, ou um ciclo o puxa (spec `cycle-runs`) |
| Análise | `/analyze <slug> --board <card>` | Plano pronto, sem perguntas abertas |
| Executando | `/develop <slug> --board <card>` | Handoff escrito e type-check verde |
| Revisando | `/review <slug> --board <card>` | Revisão escrita, commits e push na branch |
| Testando | `/test <slug> --board <card>` | Testes relacionados verdes e critérios de aceite gerados |
| Aguardando PR | o board abre a PR (etapa com `pullRequest` no `board.yml`); `/observe` ao entrar; `/mediate` a cada comentário ou review, até `limits.maxPrCommentRunsPerHour` por hora; `onConflict` quando alguém clica em "Resolver conflitos"; `onChecksFailed` sozinho, quando todos os checks da cabeça terminam e algum falha | PR mergeada, no GitHub ou pelo botão "Fazer merge" (vai para Concluído), ou fechada sem merge (volta ao fim de Tarefas) |
| Concluído | — | — |
| Descartados | — | Fica fora do fluxo até alguém reabrir (o card volta à etapa de onde saiu, parado, ou para Tarefas) |

O card tem uma **coluna** (a etapa) e um **estado** (`idle`, `queued`, `running`, `waiting_input`, `failed`). *Aguardando você* é o estado `waiting_input`: um selo no card, não uma coluna. Regras de transição (`packages/kanban-contract/src/cardState.ts`):

- `success` → próxima etapa; entra `queued`, ou `idle` se a etapa exige aprovação. Na etapa de PR (a que tem `pullRequest`), o card fica nela, `idle`, até o merge.
- `needs_input` → fica na etapa, `waiting_input`; volta a rodar quando alguém responde no card.
- `needs_rework` → volta para a etapa de `onRework` (review e teste voltam para develop) até `limits.maxReworkLoops`; depois disso, `waiting_input`.
- `failed` → o board roda a etapa de novo sozinho, até `limits.maxStageRetries` vezes (padrão 2, e a Configuração do board pode trocar): o card volta para `queued`, o contador `retries` sobe e a linha do tempo registra "Tentativa N de M", com o motivo e quando a etapa volta. A run nova espera 30 s, 2 min e 5 min (`notBefore`) antes de começar ou de ser entregue a um runner. Repetem as falhas informadas pelo agente ou pelo runner em nome dele, o despacho que não saiu, o `timeout` e o `no_runner`. Limite de turnos, `no_credential`, `runner_outdated` (o runner recusou um trabalho que a versão dele não conhece) e `sandbox_unavailable` (o board pede sandbox e a máquina do runner não roda) não repetem. O fim por limite de uso da assinatura (`usage_limited`) também não gasta tentativa: a mesma etapa volta depois do reset informado pelo CLI, com folga de 5 minutos, ou depois de 60 minutos uma vez quando a mensagem não traz hora; se a run dessa espera bater no limite sem hora de novo, o card fica `failed`. No limite de uso e no `timeout`, a run nova continua a sessão e a pasta da anterior no mesmo runner (`continuation`), com espera de 15 minutos por ele; o `timeout` retoma uma vez por etapa (`timeoutResumes`). O disparo `continue`, do botão "Continuar", segue preso ao runner e sem repetição. Esgotadas as tentativas, o card fica na etapa, `failed`, com o motivo, e "Rodar de novo" zera o contador.

Quando é a pessoa que leva o card, vale a ordem do `board.yml` (`flow.order`, padrão `sequential`; regra `stageOrderRefusal` em `packages/kanban-contract/src/cardFlow.ts`). De Tarefas o card entra só na primeira etapa ou vai para Concluído; numa etapa ele roda a mesma de novo, volta para qualquer etapa anterior ou para Tarefas, e só segue para a próxima se a última run da etapa atual terminou com `success`; Concluído, a partir de uma etapa, só vem da última. A API recusa o resto com `CARD_STAGE_OUT_OF_ORDER` (409), em `POST .../runs` e em `POST .../move`, e a tela apaga a coluna que não aceita o card, com o motivo. Ciclo, resposta a pergunta, gatilhos de PR, retentativa e o descarte com `discard.via` não passam por essa regra. `flow.order: free` volta ao arraste livre.

Numa etapa com `verify`, o `success` do agente não basta: o runner roda o comando fora da sessão e grava a medição, e a API só aceita o `success` com ela. Quem mede é o runner, quem decide é a API. Na segunda falha, o board troca o resultado por `needs_rework` (etapa com `onRework`) ou `failed` antes de `resolveTransition` decidir a coluna. Detalhe e limites em [`CONTRACT.md`](CONTRACT.md).

Descartados é a faixa `discarded`, depois de Concluído, só na tela: não vem do `board.yml`. Descarta-se um card de Tarefas ou de uma etapa, sem run ativa e sem PR aberta, por pessoa que dispara etapa (`POST .../cards/:slug/discard`, com motivo) ou pelo agente (`complete_stage` com `discarded`, se `discard.byAgent`). Com `discard.via` apontando para uma etapa, o card fica nela com `discard.pending: true` e o gatilho `discard` roda só para registrar o descarte numa PR; o merge leva o card a Descartados, e a PR fechada sem merge também, com `discard.recorded: false`. `POST .../cards/:slug/reopen` zera `retries` e `reworkLoops` e deixa o card parado. O descarte vira os eventos `discarded` e `reopened` e para o item do ciclo (`stopped`). Um rascunho dividido em partes (`POST .../cards/:slug/split`) também vai para Descartados, sem passar por `discard.via`, e não reabre.

Rascunhos é uma faixa própria (`drafts`), fixa antes de Tarefas, e a escrita roda como a etapa reservada
`spec`. Ela não passa por `resolveTransition`: `success` deixa o rascunho `idle` com a spec pronta,
`needs_input` deixa `waiting_input`, `needs_rework` deixa `failed`, e `failed` repete como nas outras etapas
e, esgotadas as tentativas, deixa `failed`. Dali o rascunho sai com "Rodar de novo". Do rascunho pronto também se pede mudança: é outra rodada da mesma etapa, com texto ou imagem (`POST .../runs` sem nenhum dos dois responde `CARD_DRAFT_FEEDBACK_REQUIRED`). O rascunho não se arrasta nem se move pelo menu; só sai de Rascunhos pela aprovação (`POST .../spec/approve`, que exige rodada
concluída sem pergunta aberta) ou pelo descarte, que apaga o card do quadro e deixa a branch no GitHub. A terceira saída é a divisão: os rascunhos das partes marcadas nascem e o original sai na mesma transação.

A etapa de PR tem transições próprias, vindas do webhook (`apps/api/(shared)/lib/pull-request/`):
ao entrar nela o board abre a PR antes de rodar o comando (`ensurePullRequest`, também em
`POST .../pull-request`); a PR mergeada leva o card a Concluído e a fechada sem merge o devolve ao fim de
Tarefas, sempre depois de a execução viva terminar (`settlePullRequest`); comentário ou review que pede algo
dispara o `onPrComment` com `trigger: pr_comment`, ou fica esperando a execução viva acabar ou o limite por
hora liberar (`unhandledCommentAt`).

### Liberação de dependentes no merge

Quando a PR de um card é mergeada na branch base, a mesma transação de `updatePullRequest` põe o slug em
`board.releaseQueue`. `processReleaseQueue` roda depois da resposta, com um lease de 2 minutos no documento do
board. Se algum card em Tarefas depende de um slug da fila, ele sincroniza o backlog, regrava os bloqueios e
avisa (`card_released`) sobre os cards que ficaram sem nenhum. Os marcados com `startOnRelease` disparam a
primeira etapa (gatilho `dependency`) com a credencial de quem marcou, na ordem de Tarefas. A recusa (papel
perdido, sem executor ou outra) tira a marca, vai para a linha do tempo e vira aviso. Card em ciclo fica de
fora.

Se o sync falhar, se um dependente continuar bloqueado pelo slug entregue, se o papel de quem marcou não puder
ser conferido ou se o disparo de um card der erro, a fila espera `retryBackoffMs` e tenta de novo, até 4 tentativas. O `tickSafely` retoma a fila
vencida a cada leitura do board. "Sincronizar backlog" e "Aprovar" passam pelo mesmo `releaseCards`.

A review também muda de quem é a vez. Com pelo menos uma pessoa pedindo mudanças e nenhuma execução ativa, o
card é da pessoa, com os checks em qualquer estado (`hasRequestedChanges`); a aprovação só muda o selo. Cada
aprovação ou pedido de mudanças em PR aberta vira uma linha na linha do tempo e o aviso `pr_reviewed`, para os
membros menos quem fez a review, e nenhum aviso quando o autor é bot. O id da review no GitHub fixa o id do
evento e do aviso, então a entrega repetida não duplica, e fica guardado na review do card para que uma entrega
atrasada ou a dispensa de uma review já superada não mude o resultado. A review atrasada que a mesma pessoa já
substituiu entra na linha do tempo, mas não gera aviso.

No merge o card guarda o sha do commit de merge (`pullRequest.mergeCommitSha`). Durante 24 horas, uma
`check_suite` concluída na branch base com esse sha e sem PR associada que falhe (`failure`, `timed_out` ou
`startup_failure`) grava `pullRequest.baseCheckFailure`, escreve um evento na linha do tempo e notifica quem
disparou a última etapa (`base_checks_failed`). A primeira falha encerra o acompanhamento; o card em Concluído
mostra o selo "CI da base falhou" e o botão "Abrir card de correção" abre o diálogo de rascunho preenchido.

O relógio do board (prazo das execuções, runner perdido, fila e resposta do executor de teste) roda no
`tickSafely`, chamado pela leitura do board, pelo `claim` e pelo heartbeat do runner (depois da resposta, nos
boards com execução ativa em que o dono do runner é membro) e pelo cron diário. Com execução ativa ele se move no
máximo uma vez por minuto por board (`clockMovedAt`, gravado em transação, sem mover a revisão); dentro do minuto a
leitura só consulta as execuções. O `finish` de uma execução de ciclo que estourou o prazo fica fora do limite: ele
move o relógio na hora, para o ciclo seguir. No emulador, execução do executor de teste ou na fila não espera.

O webhook não é o único caminho: `reconcilePullRequests` (chamada pelo mesmo `tickSafely`)
confere no GitHub os cards parados na etapa de PR, no máximo uma vez por minuto por board
(`pullRequestCheckedAt` no documento do board, lido de graça pelo guard) e até 5 cards por vez, e só escreve
no card, movendo a revisão do board, quando algo que a tela mostra mudou. O fechamento passa por
`recordPullRequestClosed`, o mesmo do webhook. "Sincronizar agora" faz a mesma leitura de um card, com piso de
5 s. Com a PR aberta, as rotas `pull-request/{ready,update-branch,merge,resolve-conflicts}` (papel
`operator`) agem sobre a leitura fresca e só com a cabeça que a pessoa viu (`expectedHeadSha`); a
resolução de conflitos dispara o `onConflict` com `trigger: pr_conflict`, sem abrir PR e sem contar no limite
do `/mediate`.

O `onChecksFailed` (gatilho `pr_checks`) roda sem clique: o board lê as suítes e os commit statuses da cabeça no
GitHub quando um `check_suite` ou um `status` chega ou o board é lido, e dispara quando todos terminaram e algum
falhou com `failure`, `timed_out` ou `startup_failure` (um status `error` conta como `failure`, e um status
`pending` há mais de 30 minutos deixa de segurar o disparo). Cada cabeça recebe uma tentativa; a PR tem teto de
`limits.maxCheckFixRunsPerPr` (padrão 2) que zera quando uma pessoa dá push (um `synchronize` sem execução
ativa no card), e um fusível de 10 disparos em 24 h. Se o agente informar que nenhuma falha é corrigível por código (`checksReport` no `complete_stage`), a run não conta no teto da PR, mas conta no fusível diário, e o card vai a `waiting_input`. Passado o teto, o card vai a `waiting_input` e a linha do
tempo diz quais checks falharam. Conflito e execução ativa têm prioridade, e card em ciclo é ignorado.

Pausa de disparos: com `board.dispatchPause` preenchido, todo gatilho continua criando a run, mas ela fica
`queued`. O `pick` da transação de `promote` lê esse mesmo documento e não promove nada (`pickPromotions` com
`paused`), então um `pumpBoard` que começou antes da pausa também não promove depois dela. `POST
/boards/:id/pause` (corpo `{ stopRuns }`) grava a pausa em transação e, com `stopRuns`, para cada run de card
`running` (inclui `waiting_runner`) com `stopRun`; `POST /boards/:id/resume` limpa a pausa e chama `pumpBoard`,
que promove a fila por ordem de entrada dentro do WIP de cada coluna. As duas são idempotentes e valem para
`operator` ou acima. Ciclos seguem `running` durante a pausa. Comentário de PR que chega com a run
`pr_comment` do card ainda na fila não marca `unhandledCommentAt`: essa run lê todos os comentários quando
começar, e a retomada dispara uma vez por card.

Um card concluído pelo merge pode ter a entrega revertida. `POST .../pull-request/revert` reserva o pedido no
card (`deliveryRevert`, em transação, com validade de 2 minutos) e abre a PR de revert com a mutation
`revertPullRequest`; depois de um pedido que falhou, o board procura antes uma PR aberta na branch
`revert-<número>-<branch>`. O webhook acha o card também pelo número dessa PR e só atualiza o estado dela: não
move o card nem dispara `onPrComment`, `onChecksFailed` ou `onConflict`. `reconcilePullRequests` confere os
reverts abertos junto dos cards da etapa de PR, o que custa uma consulta a mais por minuto por board aberto.
O merge (`.../revert/merge`) tem as exigências do merge normal e o card continua em Concluído. Com o revert
aberto ou mergeado, o sync não tira o card de Concluído; mergeado, o board para de acompanhar o CI da base no
merge da entrega, e não acompanha o do merge do revert.

O GitHub falso do emulador guarda o estado da PR em memória e recusa ou muda de estado as branches
`feat/qa-pr-permission` (403), `feat/qa-pr-rejected` (422), `feat/qa-pr-behind`, `feat/qa-pr-conflict`,
`feat/qa-pr-checks-failing`, `feat/qa-pr-no-checks` (sem suíte de checks), `feat/qa-pr-head-moved`, `feat/qa-pr-merged` e `feat/qa-pr-closed`;
`feat/qa-pr-revert-conflict` e `feat/qa-pr-revert-denied` mergeiam normalmente e recusam o revert.
`pnpm --filter api github-webhook` manda os eventos; `--target revert` manda sobre a PR de revert.

## Executores

| Executor | Quando usar | Credencial |
|----------|-------------|-----------|
| Runner local | Etapas que precisam do ambiente da máquina (emulador Firebase, browser, credenciais de dev). Padrão do MVP. | Login do Claude de quem registrou o runner |
| Nuvem (tarefas agendadas com gatilho de API) | Etapas que rodam com o notebook fechado | Tarefas agendadas da conta de quem disparou |
| GitHub Actions | Depois do MVP, se o time preferir rodar no CI | Segredo do repositório |

O board escolhe o executor por pessoa: runner local online, depois o executor de teste (só no emulador), depois a nuvem, quando existe tarefa agendada da etapa. Na nuvem, cada etapa começa num clone novo. Por isso, no modo board, a branch do card nasce na Análise e toda etapa termina com commit e push nela ([`.claude/rules/board-mode.md`](../../.claude/rules/board-mode.md)).

## Dados (Firestore)

`board`, `boardMember`, `card`, `cardEvent`, `run`, `runner`, `credential`, `cycle`, `discovery`, `backlogAudit`, `webhookDelivery`, `chatWebhook` e `chatWebhookDelivery` já existem com esses nomes, no singular. As outras coleções ainda não
foram criadas; o nome final sai da spec que as criar.

| Coleção | Campos principais |
|---------|-------------------|
| `board` | repositório (`owner/name`), instalação do GitHub App, `board.yml` validado (snapshot + sha), última sincronização do backlog (`backlogSync`, com as specs suspeitas de entregues e não arquivadas: `suspects`, até 50, e `suspectTotal`), escolhas do board por etapa (`stageSettings`: limite de cards rodando e aprovação antes da etapa seguinte), `discoverySettings` (`webSearch`: se a descoberta pode pesquisar na web; ligada quando ausente), `dispatchPause` (`pausedAt` e `pausedBy`: quem pausou os disparos do board e quando; ausente ou `null` quando o board dispara, e um valor malformado também lê como não pausado), `runsPumpedAt` (trava da fila), `releaseQueue` (slugs entregues à espera de liberar dependentes: tentativas, lease e próxima tentativa; fica fora do `BoardDTO`), `runningCycleId` (o ciclo que o board roda agora, trava da fila de ciclos; fica fora do `BoardDTO`); `revision` (sobe em toda escrita em card ou ciclo do board e em todo evento de agente, na mesma transação; a lista de cards responde "sem mudança" ou só os alterados a partir dela), `revisedAt`, `activeRunCount` (runs ativas; o `tick` só consulta a coleção `run` quando é maior que zero ou está ausente) e `clockMovedAt` (última vez que o relógio do board se moveu), os quatro fora do `BoardDTO`; depois: runner padrão, agenda de ciclos |
| `boardMember` | board, usuário (github id e login), papel no board, papel efetivo e data da última checagem, status do convite. Id `<boardId>__<login>` |
| `card` | board, slug, título, spec (caminho, sha, status, `dependsOn` e `contendsOn`, os arquivos que a spec declara em `contends_on`), versão do leitor de frontmatter que preencheu o card (`specReadVersion`, interna à API: com o sha igual e a versão atual, a sincronização não relê o arquivo), pronto, órfão, faixa (`drafts`, `tasks`, `stage`, `done`) e etapa, origem (`repository` ou `board`), onde a spec está (`spec.ref`: a branch do card enquanto ela não está na base), marca de "começar quando liberar" (`startOnRelease`: usuário, login, github id e data; o github id fica fora do DTO, e mover, descartar, reabrir ou disparar o card apaga a marca), pedido escrito no board (`request`: texto, anexos, quem pediu e, quando o rascunho nasceu de uma proposta aceita, `proposal`: descoberta, proposta e se o agente refina antes de gravar, e, numa parte de divisão, `split`), a divisão proposta pela escrita (`split`: run, partes com o destino de cada uma e quem decidiu), aprovação no board (`specApproval`), ordem em Tarefas, estado, voltas de rework, branch, perguntas pendentes (`pendingAsk`: evento, etapa e quantidade), execução viva (`activeRunId`, no máximo uma) e resumo da última (`lastRun`: etapa, status, resultado, motivo do fim, quem parou, o erro do Claude Code em `cliError`, o executor e quem disparou), o último comentário com imagem (`attachmentEventId`, só no servidor, para a retenção), ciclo atual (`cycleId`, `null` fora de ciclo; um disparo feito por pessoa tira o card do ciclo); depois: PR e revert da entrega (`deliveryRevert`: número da PR desfeita, quem pediu e quando, motivo, a PR de revert e a última falha). Id `<boardId>__<slug>` |
| `run` | board, tipo (`kind`: `card`, ou `discovery` para a execução que não tem card, com `cardId` e `slug` vazios e `discoveryId` preenchido, ou `audit` para a auditoria do backlog, também sem card e com `auditId` preenchido; ausente vale `card`), card e slug, etapa, comando, agente, modelo e esforço da etapa no disparo, ou os que quem disparou escolheu para aquela execução (`modelOverride`, `null` quando a run usa os da etapa; `retry`, `usage_limit` e `answer` da mesma pessoa herdam a troca), limite de turnos copiado da etapa no disparo, branch, tipo de disparo (`drag`, `rerun`, `approve`, `answer`, `transition`, `pr_comment`, `pr_conflict`, `cycle`, `retry`, `discovery`, `usage_limit`, `backlog_audit`, `continue`, `dependency`), quem disparou (id e login), ciclo (`cycleId`, copiado do card no disparo), executor (`fake` só no emulador, `local` quando quem disparou tinha um runner online), status (`queued`, `running`, `finished`, `stopped`), `active` (verdadeiro enquanto na fila ou rodando), resultado, motivo do fim (`agent`, `timeout`, `dispatch_failed`, `stopped`, `no_runner`, `no_credential`, `turn_limit`, `runner_outdated`, `cloud_unauthorized`, `cloud_rate_limited`, `runner_lost`, `usage_limited`, `sandbox_unavailable`), `cliError` (erro que o Claude Code informou quando a sessão quebrou, só quando houver), quem parou, entrada na fila, início, prazo, fim, URL da sessão (vazia), turnos (o runner local informa no heartbeat e no fim), `permissionDenials` (negações de permissão contadas pelo runner, `0` nos documentos antigos), último heartbeat (`lastHeartbeatAt`, gravado na mesma escrita dos turnos), o runner que pegou o `run` (`runnerId`, `runnerName` e `claimedAt`) e quando ele avisou o fim (`runnerFinishedAt`, que torna o aviso idempotente), a sessão e a pasta guardadas (`sessionId` e `worktreeId`), o vínculo de quem continua uma sessão (`continuation`, com o motivo e o runner; `previousRunId` aponta para a execução cujo resultado criou esta), quantas retomadas por prazo a etapa já usou (`timeoutResumes`), por que uma retomada recomeçou do zero (`resumeFailure`, `null` quando não recomeçou), se a sessão rodou no sandbox do Claude Code (`sandboxed`, `null` quando o runner não informou), e o token do agente: `tokenHash` (SHA-256 do segredo, nunca o token) e `tokenExpiresAt` (igual ao prazo). Id automático. Só o orquestrador escreve, sempre em transação no documento do card; o token é gravado na transação do `claim` do runner (ou por `issueRunToken`, no emulador), e nunca sai em `RunDTO`; depois: credencial usada |
| `runSession` | o resumo da sessão do agente numa execução local. Id = `runId`. Board, card, slug e etapa copiados do `run`, `events` (chamadas de ferramenta, negações de permissão e texto do agente principal, já mascarados, no máximo 600 eventos e 700 KB), `lastSeq` (torna o reenvio idempotente), `droppedCount` e `truncated`, `closedAt` (gravado no `finish` do runner; depois dele nada entra) e `expiresAt` (30 dias depois da criação, campo da política de TTL). Escrito só pelas transações de heartbeat e `finish` do runner, sem mexer na revisão do board; lido pela rota `GET .../runs/<runId>/session`. O campo `events` não é indexado |
| `cardEvent` | board, card, etapa e faixa do card no momento, autor (agente pelo nome, ou pessoa pelo id e login), tipo (`update`, `question`, `answer`, `artifact`, `report`, `comment`), corpo em markdown e os campos de cada tipo (perguntas, respostas com o rótulo copiado, artefato com caminho e sha, resultado da etapa); `runId` aponta o `run` que gerou o evento de agente, e `cycleId` o ciclo daquele `run`; comentários e respostas de pessoa ficam sem os dois. Um comentário enviado à sessão que roda guarda `delivery` (`runId`, `status`: `pending`, `delivered` ou `undelivered`, e `deliveredAt`); o `run` guarda `acceptsMessages`, que o `claim` grava, e os ids que esperam em `pendingMessages`. Um `report` guarda também as `decisions` que o agente informou no `complete_stage` (vazias fora de ciclo) e `unpushedWork`, o que o runner viu fora da branch do remoto quando a etapa fechou (`null` quando não havia nada ou quando ninguém conferiu, como nas etapas na nuvem). Id automático. Só o autor edita ou apaga (soft delete) um comentário; eventos de agente não mudam. Um comentário com imagem guarda `attachments` (id, nome, tipo, tamanho), `attachmentIds` (para a busca por `array-contains`) e `attachmentsExpiredAt`; o caminho no bucket é derivado do autor, do id e do tipo, e apagar o comentário apaga os objetos |
| `pendingUpload` | um documento por arquivo enviado e ainda não ligado a rascunho, comentário ou pedido (id = UUID do objeto): caminho, dono, board, `removeAfter` (24 h depois do upload) e `removing`. Quem liga o arquivo apaga o documento na mesma transação; a rotina diária apaga o objeto dos vencidos, depois de conferir que nada o cita |
| `runner` | dono (`userId`), nome da máquina, `tokenHash` (SHA-256 do segredo do token `kbl_`), os quatro últimos caracteres do segredo para a tela, último contato (`lastSeenAt`, gravado no máximo a cada 30 s), trava de limite de uso (`usageLimitedUntil`), quando a última vaga abriu (`slotFreedAt`), `run` em andamento (`currentRunId`, um por vez), revogação como soft delete. Id automático |
| `runnerRegistration` | quem gerou o código, validade (10 minutos), uso (`usedAt`) e o runner que nasceu dele. O id do documento é o SHA-256 do código, que nunca fica no banco em claro |
| `credential` | tarefa agendada de uma pessoa para uma etapa: dono (`userId`), board, etapa (`stageKey`), tipo (`scheduled_task`; a API key do board entra aqui depois), `sealed` (Fire URL e token cifrados juntos com AES-256-GCM, IV novo a cada gravação e o id do documento como dado autenticado), os quatro últimos caracteres do id `trig_…` e do token para a tela, última verificação (`lastCheckedAt`, `lastCheckStatus`: `ok` quando o disparo responde 2xx, `rejected` em 401, 403 e 404), remoção como soft delete que também apaga o `sealed`. Id `<boardId>__<userId>__<stageKey>`. A chave fica em `CREDENTIALS_ENCRYPTION_KEY`, no ambiente da API, e `sealed` nunca sai do repositório. O runner local não mora aqui: guarda só o hash do token, na coleção `runner` |
| `cycle` | board, status (`queued`, `running`, `paused`, `finished`, `stopped`), motivo do fim (`completed`, `stopped`, `item_failed`), opções (`until`: `testing` ou `pull_request`; `concurrency`: 1 ou 2; `onFailure`: `skip` ou `stop`), itens na ordem de execução (1 a 10: slug, id do card, título copiado, status (o `removed` marca a tarefa tirada por uma pessoa, que vai para o fim da lista e libera a slug), quem tirou (`removedBy`), `code` do disparo recusado, início e fim, `contendsOn` copiado do card na criação; com `concurrency` 2, uma vaga só recebe item cujos arquivos não cruzam com os de um item `running`), quem iniciou (as etapas rodam com a credencial dessa pessoa), quem parou, início e fim. Id automático. Criar, avançar e parar são transações que leem o documento do board (`runningCycleId`), então só um ciclo roda por board e o próximo da fila começa uma vez só. Editar a fila de um ciclo `running` ou `paused` (mover ou tirar uma pendente) é uma transação no mesmo documento, que roda o avanço junto e grava a mudança em `queueChanges` (as 20 mais recentes, com quem e quando). As decisões ficam nos eventos `report` dos cards, achados por `cycleId` |
| `discovery` | board, quem pediu, parâmetros (fontes, foco, contexto, quantidade), status (`queued`, `running`, `done`, `failed`) e motivo do fim, o `run` que a executa (`runId`, `activeRunId`), e as propostas embutidas no documento (até 8: título, resumo, spec em markdown, valor, esforço, dependências, evidências, status `pending`/`accepted`/`discarded`, motivo do descarte, quem decidiu e o rascunho criado no aceite). Id automático. Uma por vez por board: criar lê as descobertas do board na mesma transação, então só uma fica na fila ou rodando. O `propose_spec` e as decisões são transações no documento, e a recusa de repetição lê as outras descobertas do board nessa transação |
| `backlogAudit` | board, quem pediu, status (`queued`, `running`, `pr_open`, `finished`, `failed`) e motivo do fim, a branch própria (`specs/backlog-audit-<data>-<8 do id>`), o `run` que a executa (`runId`, `activeRunId`), o relatório (`summary`), a PR aberta ou adotada (`pullRequest`: número, link, estado e se foi o board que abriu), o código do erro quando a PR não abriu (`pullRequestError`) e quando o estado da PR foi lido pela última vez. Id automático. Uma por vez por board, contando `queued`, `running` e `pr_open`: criar lê as auditorias do board na mesma transação. O estado da PR é relido sob demanda, no máximo uma vez por minuto, e libera a trava quando ela é mergeada ou fechada |
| `webhookDelivery` | entregas de evento de PR do webhook do GitHub que mudaram algum card: evento e `expiresAt` (7 dias; quem apaga é a política de TTL do Firestore). O id do documento é o `X-GitHub-Delivery`; uma entrega com id já gravado responde 200 `{ handled: false, repeated: true }` sem reprocessar. A gravação acontece depois do processamento, então uma entrega que falhou continua reenviável. Só a rota do webhook lê e escreve |
| `chatWebhook` | o webhook do Discord de um board, um por board (id = `boardId`): `sealed` (URL cifrada com AES-256-GCM, chave `CREDENTIALS_ENCRYPTION_KEY`, o board como dado autenticado), `events` (tipos de aviso marcados), `lastError` (`at`, `reason`, `status` HTTP) e remoção como soft delete que também apaga o `sealed`. Fica fora do documento do board, que vai inteiro na resposta, e `sealed` nunca sai da API |
| `chatWebhookDelivery` | o que já foi ao canal: `boardId`, tipo e `expiresAt` (90 dias, política de TTL). Id `<boardId>_<tipo>_<dedupeKey>`, gravado com `create()` antes do envio, então cada aviso vai no máximo uma vez, mesmo quando o envio falha |
