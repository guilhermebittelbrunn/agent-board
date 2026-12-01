---
id: fluxo-de-criacao-de-pr
title: PR do card sincronizada com o GitHub e com ações (atualizar, conflitos, merge)
status: done
value: alto
effort: G
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: [pr-flow]
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts", packages/kanban-contract/src/pullRequest.ts, packages/kanban-contract/src/boardConfig.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx"]
feature: fluxo-de-criacao-de-pr
updated: 2026-12-01
---

# PR do card sincronizada com o GitHub e com ações (atualizar, conflitos, merge)

> **Resumo**
> - **O quê:** o card em Aguardando PR passa a conferir o estado da PR direto no GitHub, sem depender só do webhook, e ganha ações sobre a PR aberta: marcar como pronta, atualizar com a base, resolver conflitos e fazer o merge.
> - **Por quê:** a abertura automática da PR rascunho já funciona, mas o card fica parado em Aguardando PR quando o webhook de fechamento não chega, e atualizar a branch, resolver conflito e mergear ainda obrigam a sair do board.
> - **Status:** `done` · valor alto · esforço G (corte único) · time · feature [`fluxo-de-criacao-de-pr`](STATE.md) · entregue pela PR #25 (merge em 2026-11-30), arquivada pela auditoria de 2026-12-01
> - **Próximo passo:** nenhum; spec arquivada junto da feature

## Nota de entrega

Conferida no código em 2026-12-01 pela auditoria completa. A PR #25 entrou em `main` em 2026-11-30 e o fechamento na branch não rodou.

- Sincronização com intervalo mínimo por card (`apps/api/(shared)/lib/pull-request/pull-request-sync.ts:376`) e adoção da PR encontrada na branch quando a abertura falhou (`pull-request-sync.ts:209-220`).
- "Sincronizar agora" e "Ainda não conferido no GitHub" no bloco da PR (`translations/apps/app/pages/common/boards.ts:790-791`), com a rota `cards/[slug]/pull-request/sync`.
- Atraso em relação à base e mergeabilidade no contrato (`packages/kanban-contract/src/pullRequest.ts:20`, `:72`).
- Ações pela API do GitHub nas rotas `pull-request/ready`, `update-branch` e `merge`, com a lógica em `pull-request-actions.ts:246`; método de merge no `board.yml` (`boardConfig.ts:58`, padrão `merge`).
- Resolver conflitos: gatilho `pr_conflict` (`run.ts:41`), chave `onConflict` (`boardConfig.ts:74`), rota `pull-request/resolve-conflicts`, comando em `kit/.claude/commands/resolve-conflicts.md` e `.claude/commands/resolve-conflicts.md`, chave declarada em `.kanban/board.yml:57`.

O `/test` passou com app 847, api 1429 e contrato 319. Ficaram 🔒 o GitHub App real, o webhook `closed` depois do merge, o "Resolver conflitos" de ponta a ponta e o caso de duas abas. A PR #28 acrescentou depois a resolução automática de conflito (`boardConfig.ts:59`), fora deste corte. Sem deriva no corte. Pendência de infra: GitHub App com Contents read & write (`docs/PRE-PRODUCTION.md`).

## Problema

O pedido tem três partes. A primeira (toda spec que termina revisão e testes abre uma PR rascunho para a
base do board) já está no código e rodou duas vezes hoje neste repositório, nas PRs #17 e #18. As outras duas
não existem.

Quando a PR é mergeada ou fechada no GitHub, o card só sai de Aguardando PR se o webhook `pull_request`
chegar à API. Não há outro caminho: nenhuma leitura do GitHub reconcilia o estado. Se o evento não está
assinado no App, se a entrega falhou ou se a PR foi fechada antes de o board a conhecer, o card continua
mostrando a PR como aberta, e a saída hoje é arrastá-lo à mão para Concluído.

E com a PR aberta, o card só mostra estado (checks, reviews, link). Atualizar a branch com a base, resolver
conflito e mergear exigem abrir o GitHub ou o terminal. O histórico deste repositório mostra que atualizar
com `main` é rotina: `cbb2697 Merge branch 'main' into feat/melhorar-a-organizacao-de-status` e
`dc84857 Merge branch 'main' into feat/backlog-approval` antecedem os merges das PRs #17 e #18.

## O que já existe no repo

### Abertura da PR (pedido 1, entregue pela `pr-flow`)

- `packages/kanban-contract/src/cardState.ts:88-91` e `:101-107`: depois do `success` do `/test`, o card vai
  para a próxima etapa já `queued`. A aprovação só segura se a etapa de teste tiver `approval`, e a de teste
  deste board não tem (`.kanban/board.yml:42-48`). A etapa de PR não termina com o comando: o card fica nela,
  `idle`, até o merge.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:141-149` (`completeRun`) e `:87-95` (`triggerStage`)
  chamam `openPullRequestOnEntry` (`:167-191`) quando a próxima etapa é a que tem `pullRequest`. Não é
  preciso arrastar o card. O disparo por comentário (`pr_comment`) não reabre.
- `apps/api/(shared)/lib/pull-request/pull-request-open.ts:256` usa `board.config.baseBranch` como base, que
  vem do `.kanban/board.yml` (padrão `main` em `packages/kanban-contract/src/boardConfig.ts:103`) e aparece
  na tela em `BoardRulesSummary.tsx:15`. Rascunho por padrão: `boardConfig.ts:46-48` e
  `pull-request-open.ts:264`; este board declara `draft: true` em `.kanban/board.yml:58-59`.
- `pull-request-open.ts:96-125`: num 422, o board adota a PR que já está aberta para a branch; se não há,
  e o pedido era rascunho, tenta de novo pronta para review (repositório privado em conta Free não aceita
  rascunho). Falha fica no card como `pullRequestError` (`:162-175`), com o botão "Tentar de novo"
  (`CardPullRequest.tsx:197-200`, rota `POST .../cards/[slug]/pull-request`, papel `operator`).
- Ciclo: `packages/kanban-contract/src/cycle.ts:96-116`. Com `until: pull_request`, que é o padrão do
  diálogo (`newCycleSchema.ts:24`), o card entra na etapa de PR e a PR abre igual. Com `until: testing`, o
  card para em Testando e a PR só abre quando alguém o leva adiante, o que é a escolha explícita dessa opção.
- Evidência no GitHub, coletada em 2026-11-29 com `gh`: as PRs #17 e #18 têm autor
  `app/agent-board-guilhermebittelbrunn`, foram abertas como rascunho, receberam `ready_for_review` do dono
  e foram mergeadas segundos depois. O CI roda em rascunho: `.github/workflows/ci.yml:3-4` dispara em
  `pull_request` sem filtrar `draft`.
- **Lacuna:** nenhuma para a abertura. O caso que sobra é a PR da branch já mergeada ou fechada quando o
  card chega à etapa: o GitHub recusa uma PR nova sem commits, o board grava erro e o card fica parado. Isso
  entra na frente de sincronização.

### Sincronização do estado da PR (pedido 2)

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:71-77` traduz `pull_request.closed`;
  `:227-268` acha o card por `cardRepository.findByPullRequest` (`card.repository.ts:111-119`, só cards que
  já têm `pullRequest` gravado) e chama `settlePullRequest` (`orchestrator.ts:197-221`), que leva a
  Concluído (merge) ou ao fim de Tarefas (fechada sem merge) via `resolvePullRequestClosure`
  (`packages/kanban-contract/src/pullRequest.ts:208`).
- O cliente GitHub só sabe criar PR e achar a PR **aberta** da branch
  (`apps/api/(shared)/lib/github/github-rest-client.ts:366-397`). Nenhuma chamada lê uma PR pelo número.
- `tick` (`orchestrator.ts:491`) roda a cada leitura do board e do card (`boards/[id]/cards/route.ts:8`,
  `cards/[slug]/route.ts:12`) e cuida de prazo e fila. Não olha PR.
- O sync do backlog ignora card em etapa: `packages/kanban-contract/src/boardLanes.ts:74-91` só reposiciona
  card em Tarefas ou em Concluído.
- `docs/PRE-PRODUCTION.md:113-121` (item 5): a assinatura dos eventos `Pull request`, `Pull request review`,
  `Issue comment` e `Check suite` no App continua desmarcada, e a conferência de ponta a ponta do merge
  levando o card a Concluído não foi feita. Não confirmado se os eventos estão assinados: a configuração do
  App não é legível pelo `gh` com token de usuário.
- Saída manual que já existe: `POST .../cards/[slug]/move` (`move/route.ts:20-23`, papel `operator`) leva o
  card para Concluído ou Tarefas.
- **Lacuna:** uma reconciliação que leia a PR no GitHub e aplique o mesmo fechamento que o webhook aplica,
  inclusive para card na etapa de PR sem `pullRequest` gravado cuja branch tem PR mergeada ou fechada.

### Ações na PR aberta (pedido 3)

- `CardPullRequest.tsx:180-247` mostra estado, checks, reviews, link para o GitHub e o aviso "O merge é
  sempre seu" (`mergeNote`, `packages/internationalization/translations/apps/app/pages/common/boards.ts:591`).
  A única ação é "Tentar de novo" na falha de abertura.
- `CardPullRequest` (`pullRequest.ts:37-60`) guarda `draft`, `headSha`, checks e reviews, mas não guarda
  se a PR está atrás da base ou em conflito.
- O mecanismo de disparar outro comando na etapa de PR já existe: `onPrComment` (`boardConfig.ts:60`) roda
  `/mediate` por comentário com limite por hora (`orchestrator.ts:228-279`, `prCommentFollowUp` em `decide.ts:254`).
  Não há comando de kit nem gatilho para conflito (`grep` por "conflit", "rebase", "mergeable" em `kit/`,
  `.claude/` e `apps/runner/src` não acha nada).
- Permissões do App hoje (`docs/board/ACCESS.md:15-21`): Contents **read**, Pull requests read & write.
  Merge e update-branch pela API exigem mais (ver Referências).
- Papéis (`packages/kanban-contract/src/roles.ts:20-25`): `operator` exige `write` no GitHub, `maintainer`
  exige `maintain`. Disparar etapa e mover card são `operator` (`roles.ts:47-54`).
- `docs/board/DECISIONS.md:114` lista "nunca merge automático" como mitigação, e a `pr-flow` pôs "Merge
  automático (nunca)" fora do corte. Um botão que a pessoa clica não é merge automático: o board não decide
  quando mergear.
- **Lacuna:** marcar pronta, atualizar com a base, resolver conflito e mergear a partir do card, com o estado
  de "atrás da base" e "em conflito" visível.

## Referências

Coletadas em 2026-11-29.

- [REST: Pull requests](https://docs.github.com/en/rest/pulls/pulls): "Merge a pull request" (`PUT
  /repos/{o}/{r}/pulls/{n}/merge`, `merge_method` em `merge`, `squash`, `rebase`; `sha` opcional, que faz o
  GitHub responder 409 se a cabeça mudou; 405 quando o merge não pode ser feito). "Update a pull request
  branch" (`PUT .../pulls/{n}/update-branch`): faz merge da base na branch da PR, aceita
  `expected_head_sha` (422 se não bater) e responde 202; a página avisa que um GitHub App precisa também
  escrever no conteúdo do repositório da cabeça. "Get a pull request": `mergeable` pode vir `null` enquanto
  o GitHub calcula em segundo plano, e é preciso pedir de novo.
- [Permissões exigidas de GitHub Apps](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps):
  `PUT .../merge` e `PUT .../merge-async` estão em **Contents: write**; `PUT .../update-branch` está em
  Pull requests: write (com a nota acima sobre Contents).
- [GraphQL: Pull requests](https://docs.github.com/en/graphql/reference/pulls): `markPullRequestReadyForReview`
  tira a PR do rascunho (não existe equivalente em REST); `MergeStateStatus` tem `BEHIND`, `BLOCKED`,
  `CLEAN`, `DIRTY`, `UNKNOWN` e `UNSTABLE`.
- [Handling failed webhook deliveries](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries):
  o GitHub não reentrega sozinho uma entrega que falhou.
- [Rate limits for the REST API](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api):
  token de instalação tem no mínimo 5.000 requisições por hora.
- Decisões: [`docs/board/DECISIONS.md`](../../board/DECISIONS.md) (nunca merge automático; "PR aberta
  automaticamente como draft" ainda listada em "Em aberto", respondida na prática pela `pr-flow`) e
  [`docs/board/ACCESS.md`](../../board/ACCESS.md#github-app-do-board).
- Spec entregue que esta estende: [`docs/features/pr-flow/spec.md`](../pr-flow/spec.md).

## Proposta — corte de MVP

A abertura automática (pedido 1) já funciona e fica fora do corte. Pela resposta no card, sincronização,
ações pela API do GitHub e o agente de conflitos entram num corte só. O `/analyze` pode ordenar a entrega por
dentro, com a sincronização primeiro porque é ela que trava cards hoje, mas a spec só fecha com tudo.

### Sincronização

- [ ] Ao ler o board ou o card, cada card na etapa de PR confere a PR no GitHub, com intervalo mínimo por
      card: uma PR mergeada leva o card a Concluído e uma fechada sem merge o devolve ao fim de Tarefas, com
      a mesma entrada na linha do tempo que o webhook escreve hoje. O webhook continua sendo o caminho
      principal; a conferência cobre a entrega que não chegou.
- [ ] Card na etapa de PR sem PR gravada, cuja branch tem PR mergeada ou fechada no GitHub (aberta fora do
      board, ou fechada antes de o card chegar), é reconhecido e fechado da mesma forma, em vez de ficar com
      erro de abertura.
- [ ] O bloco da PR mostra quando o estado foi conferido pela última vez e tem a ação "Sincronizar agora",
      que ignora o intervalo mínimo (papel `viewer` basta: só lê o GitHub).
- [ ] O bloco mostra se a PR está atrás da base, em conflito ou com a mergeabilidade ainda em cálculo, além
      de checks e reviews.

### Ações pela API do GitHub

Papel mínimo `operator`, sempre conferido na API pelo papel efetivo.

- [ ] "Marcar como pronta para review" numa PR rascunho.
- [ ] "Atualizar com `<base>`" numa PR atrás da base e sem conflito: o GitHub faz o merge da base na branch
      (`update-branch`, com a cabeça esperada) e o card mostra o novo commit. Não gasta tokens nem precisa de
      runner online.
- [ ] "Fazer merge" só numa PR fora do rascunho, sem conflito e com checks passando, depois de confirmação na
      tela. O método vem de uma chave nova na etapa de PR do `board.yml` (`merge`, `squash` ou `rebase`;
      padrão `merge`, o que este repositório usa hoje). A chamada manda o `sha` esperado e o card vai para
      Concluído.
- [ ] Toda ação recusa com código traduzível quando há execução ativa no card, quando a PR mudou desde a
      última leitura, quando a condição da ação não vale mais (PR em conflito, checks pendentes ou falhando)
      ou quando falta permissão ao App, e registra na linha do tempo quem fez o quê.

### Resolver conflitos com um agente

- [ ] Numa PR em conflito, a ação "Resolver conflitos" (papel `operator`) dispara uma execução na etapa de
      PR, no runner, no mesmo molde do `onPrComment`: o agente faz o merge da base na branch do card, resolve
      os conflitos, roda os gates do repositório e dá push. Nunca rebase.
- [ ] O comando vem de uma chave nova e opcional na etapa de PR do `board.yml`, como o `onPrComment`. Sem
      ela, o botão não aparece e o card mostra "em conflito" com o link para o GitHub.
- [ ] O contrato ganha um gatilho próprio para essa execução, para a linha do tempo distinguir de um
      disparo por comentário. O runner não olha o gatilho (`apps/runner/src/job.ts` e `run-job.ts` não o
      leem), então a execução chega a ele como uma etapa comum.
- [ ] O `kit/` ganha o comando de resolução de conflitos e o trecho do `board.yml`, e o `.kanban/board.yml`
      deste repositório passa a declarar a chave.
- [ ] Quando o agente não consegue resolver (conflito que pede decisão de produto, gate que não passa), ele
      não dá push parcial: encerra com `needs_input` ou `failed` e a PR fica como estava.

### Fora do corte

- Merge automático quando os checks passam: continua proibido (`DECISIONS.md:114`). O merge é sempre um
  clique de alguém.
- Atualizar com a base por agente quando não há conflito: o `update-branch` resolve sem tokens.
- Merge por fila (merge queue) e PR empilhada (`merge-async`): uso pessoal, um repositório por board.
- Rebase da branch: o `board-mode` proíbe reescrever histórico; atualizar é sempre por merge da base.
- Agir no GitHub em nome da pessoa (merge e atualização com token de usuário): o board não guarda token de
  usuário, e isso pede outra spec.
- Apagar a branch depois do merge: o GitHub já oferece isso nas configurações do repositório.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado de atualização da PR (atrás da base, em conflito, em cálculo, última conferência); método de merge e comando de conflitos na etapa de PR do `board.yml`; regras de quando cada ação é permitida e o papel mínimo de cada uma; gatilho da execução de conflitos. |
| `packages/sdk` | Ações novas sobre a PR do card: sincronizar, marcar pronta, atualizar, mergear e resolver conflitos. |
| `apps/api` | Leitura da PR por número e por branch em qualquer estado; reconciliação com intervalo mínimo no `tick`, reaproveitando o fechamento do webhook; rotas das ações com guard de papel efetivo; disparo da execução de conflitos pelo orquestrador; `error.code` novos (PR mudou, não mergeável, checks pendentes, permissão do App, execução ativa). Marcar pronta só existe em GraphQL. |
| `apps/app` | Bloco da PR com estado de atualização, horário da conferência e os botões, com confirmação no merge. |
| `packages/internationalization` | Textos dos botões, estados, confirmações e `apiErrors` novos. |
| `kit/` | Comando de resolução de conflitos e trecho do `board.yml`. |
| Infra/env | GitHub App com **Contents: read & write** (merge e `update-branch`); cada instalação precisa aceitar a permissão nova, e `docs/board/ACCESS.md` e `docs/PRE-PRODUCTION.md` registram isso. Assinar os eventos do item 5 do `docs/PRE-PRODUCTION.md` continua recomendado. Sem variável nova. |

## Riscos e trade-offs

- **Permissão do App maior.** Merge e update-branch pela API exigem Contents: write. Com isso, quem tiver a
  chave privada do App (variável da `apps/api` na Vercel) pode escrever em qualquer branch não protegida dos
  repositórios instalados. Hoje ela só abre PR. Mitigação: instalação repositório a repositório (já é o
  caso, `PRE-PRODUCTION.md:125`) e regra de proteção na base.
- **Autoria.** Merge e atualização pela API aparecem no GitHub como `<app>[bot]`, não como a pessoa. O único
  token que a `apps/api` obtém é o de instalação do App (`github-rest-client.ts:247`). A linha do tempo do
  card registra quem clicou.
- **Custo de API.** A reconciliação gasta uma leitura por card em Aguardando PR a cada conferência. Com o
  limite de 5.000 por hora por instalação, 10 cards na coluna conferidos uma vez por minuto somam 600
  leituras por hora e cabem no limite, mas sem intervalo mínimo por card o gasto cresce a cada refresh da
  tela. O número exato do intervalo é do `/analyze`.
- **`mergeable` nulo.** O GitHub calcula a mergeabilidade em segundo plano; logo depois de um push o estado
  vem desconhecido. O card mostra "calculando" em vez de liberar ou bloquear o merge com dado velho.
- **Corrida com o agente.** Atualizar ou mergear enquanto o `/observe`, o `/mediate` ou a resolução de
  conflitos estão rodando muda a branch por baixo deles. As ações recusam com execução ativa, e o merge e a
  atualização mandam o `sha` esperado para o GitHub recusar se a cabeça mudou.
- **Resolução errada de conflito.** O agente pode escolher o lado errado de um conflito e os gates passarem
  mesmo assim. A PR volta a mostrar o novo commit e o merge continua dependendo de alguém clicar, então a
  resolução passa por olho humano antes de chegar à base.
- **Resolver conflito gasta tokens.** É uma execução de agente; o custo depende do modelo da etapa de PR e
  não foi medido.

## Sinais de pronto

- Uma PR mergeada no GitHub com o webhook desligado no App leva o card a Concluído na próxima conferência,
  e "Sincronizar agora" faz isso na hora.
- Um card que chega em Aguardando PR com a PR da branch já mergeada vai para Concluído em vez de mostrar
  "Não foi possível abrir a PR".
- Um card com PR atrás de `main` mostra "atrás da base"; "Atualizar com main" cria o commit de merge na
  branch e o CI roda de novo.
- Um card com PR em conflito mostra "Resolver conflitos"; a execução termina com um commit de merge na
  branch, o card deixa de mostrar o conflito e o merge fica liberado quando os checks passam.
- Um card com PR rascunho, checks verdes e sem conflito vai de "Marcar como pronta" a "Fazer merge" e termina
  em Concluído sem abrir o GitHub.
- "Fazer merge" com um check falhando fica indisponível na tela, e a API recusa com código próprio se for
  chamada.
- Um `viewer` não vê os botões de ação, e a API responde 403 se ele chamar a rota.

## Decisões

Respondidas no card em 2026-11-29, todas pela opção recomendada, menos o fatiamento.

1. **Conferência da PR:** ao ler o board ou o card, com intervalo mínimo por card, mais o botão
   "Sincronizar agora". Reaproveita o `tick`, que já roda a cada leitura, e não exige agendador.
2. **Atualizar com a base:** pela API do GitHub (`update-branch`); conflito é resolvido pelo agente.
3. **Merge pelo board:** botão pela API, só com PR pronta, sem conflito e com checks passando; método no
   `board.yml` com padrão `merge`; papel `operator`.
4. **Fatiamento:** tudo num corte só (G), com o agente de conflitos dentro.

## Perguntas em aberto

Nenhuma.
