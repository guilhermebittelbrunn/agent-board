---
id: fluxo-de-criacao-de-pr
title: PR do card sincronizada com o GitHub e com ações (atualizar, conflitos, merge)
status: proposed
value: alto
effort: G
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: [pr-flow]
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts", packages/kanban-contract/src/pullRequest.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx"]
feature: null
updated: 2026-11-29
---

# PR do card sincronizada com o GitHub e com ações (atualizar, conflitos, merge)

> **Resumo**
> - **O quê:** o card em Aguardando PR passa a conferir o estado da PR direto no GitHub, sem depender só do webhook, e ganha ações sobre a PR aberta: marcar como pronta, atualizar com a base, resolver conflitos e fazer o merge.
> - **Por quê:** a abertura automática da PR rascunho já funciona, mas o card fica parado em Aguardando PR quando o webhook de fechamento não chega, e atualizar a branch, resolver conflito e mergear ainda obrigam a sair do board.
> - **Status:** `proposed` · valor alto · esforço G (fatia 1: M) · time
> - **Próximo passo:** aguardando as decisões em "Perguntas em aberto" (forma da sincronização, como atualizar e resolver conflitos, regras do merge e fatiamento); depois, `/analyze fluxo-de-criacao-de-pr`.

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
- Decisões: [`docs/board/DECISIONS.md`](../../docs/board/DECISIONS.md) (nunca merge automático; "PR aberta
  automaticamente como draft" ainda listada em "Em aberto", respondida na prática pela `pr-flow`) e
  [`docs/board/ACCESS.md`](../../docs/board/ACCESS.md#github-app-do-board).
- Spec entregue que esta estende: [`docs/features/pr-flow/spec.md`](../../docs/features/pr-flow/spec.md).

## Proposta — corte de MVP

A abertura automática (pedido 1) não entra no corte porque já funciona. O corte é a fatia 1; a fatia 2 está
em "Fora do corte". A divisão depende da pergunta 4.

### Fatia 1: sincronização e ações pela API do GitHub

Sincronização:

- [ ] Card na etapa de PR com a PR aberta confere o estado no GitHub sozinho, sem depender do webhook: uma
      PR mergeada leva o card a Concluído e uma fechada sem merge o devolve a Tarefas, com a mesma entrada
      na linha do tempo que o webhook escreve hoje. A frequência depende da pergunta 1.
- [ ] Card na etapa de PR sem PR gravada, cuja branch tem PR mergeada ou fechada no GitHub (aberta fora do
      board, ou fechada antes de o card chegar), é reconhecido e fechado da mesma forma, em vez de ficar com
      erro de abertura.
- [ ] O bloco da PR mostra quando o estado foi conferido pela última vez e tem a ação "Sincronizar agora"
      (papel `viewer` basta: só lê o GitHub).
- [ ] O bloco mostra se a PR está atrás da base ou em conflito, além de checks e reviews.

Ações (papel mínimo `operator`, sempre conferido na API pelo papel efetivo):

- [ ] "Marcar como pronta para review" numa PR rascunho.
- [ ] "Atualizar com `<base>`" numa PR atrás da base e sem conflito: a branch recebe o merge da base e o
      card mostra o novo commit. O executor depende da pergunta 2.
- [ ] "Fazer merge" numa PR pronta, sem conflito e com checks passando: a PR é mergeada com o método do
      board e o card vai para Concluído. Regras, método e papel dependem da pergunta 3.
- [ ] Toda ação recusa com código traduzível quando há execução ativa no card, quando a PR mudou desde a
      última leitura, ou quando falta permissão ao App, e registra na linha do tempo quem fez o quê.

### Fora do corte

- **Fatia 2, resolver conflitos com um agente:** uma ação "Resolver conflitos" que dispara uma execução na
  etapa de PR, no runner, com a credencial de quem clicou: merge da base na branch, resolução, gates do
  repositório e push, no mesmo molde do `onPrComment`. Exige comando novo no `kit/`, chave nova na etapa de
  PR do `board.yml` e um gatilho novo no contrato. Fica para a fatia 2 porque é a única ação que gasta tokens
  e mexe no contrato com os repositórios importados. Até lá, o card só mostra "em conflito" e o link.
- Merge automático quando os checks passam: continua proibido (`DECISIONS.md:114`).
- Merge por fila (merge queue) e PR empilhada (`merge-async`): uso pessoal, um repositório por board.
- Rebase da branch: o `board-mode` proíbe reescrever histórico; atualizar é sempre por merge da base.
- Apagar a branch depois do merge: o GitHub já oferece isso nas configurações do repositório.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado de atualização da PR (atrás da base, em conflito, última conferência), método de merge configurável na etapa de PR do `board.yml`, regras de quando cada ação é permitida e o papel mínimo de cada uma. Fatia 2: gatilho e comando de conflito. |
| `packages/sdk` | Ações novas sobre a PR do card (sincronizar, marcar pronta, atualizar, mergear). |
| `apps/api` | Leitura da PR por número e por branch em qualquer estado, reconciliação que reaproveita o fechamento do webhook, rotas das ações com guard de papel efetivo, novos `error.code` (PR mudou, não mergeável, permissão do App). |
| `apps/app` | Bloco da PR com estado de atualização, horário da conferência e os botões, com confirmação no merge. |
| `packages/internationalization` | Textos dos botões, estados, confirmações e `apiErrors` novos. |
| `kit/` | Fatia 2: comando de resolução de conflitos e trecho do `board.yml`. |
| Infra/env | GitHub App com **Contents: read & write** se as perguntas 2 e 3 ficarem com a API do GitHub; cada instalação precisa aceitar a permissão nova. Assinar os eventos do item 5 do `docs/PRE-PRODUCTION.md` continua recomendado, porque a reconciliação é a rede, não o caminho principal. Sem variável nova. |

## Riscos e trade-offs

- **Permissão do App maior.** Merge e update-branch pela API exigem Contents: write. Com isso, quem tiver a
  chave privada do App (variável da `apps/api` na Vercel) pode escrever em qualquer branch não protegida dos
  repositórios instalados. Hoje ela só abre PR. Mitigação: instalação repositório a repositório (já é o
  caso, `PRE-PRODUCTION.md:125`), regra de proteção na base e, se o risco não valer, a opção da pergunta 3
  que deixa o merge no GitHub.
- **Autoria.** Merge e atualização pela API aparecem no GitHub como `<app>[bot]`, não como a pessoa. O board
  não guarda token de usuário do GitHub (o único token que a `apps/api` obtém é o de instalação do App,
  `github-rest-client.ts:247`), então agir em nome da pessoa exigiria outra spec. A linha do tempo do card registra quem clicou.
- **Custo de API.** A reconciliação gasta uma leitura por card em Aguardando PR a cada conferência. Com o
  limite de 5.000 por hora por instalação, 10 cards na coluna conferidos uma vez por minuto somam 600 leituras por
  hora e cabem no limite, mas a conferência precisa de intervalo mínimo por card para não crescer com cada refresh
  da tela. Número exato do intervalo é do `/analyze`.
- **`mergeable` nulo.** O GitHub calcula a mergeabilidade em segundo plano; logo depois de um push o estado
  vem desconhecido. O card precisa mostrar "calculando" em vez de liberar ou bloquear o merge com dado velho.
- **Corrida com o agente.** Atualizar ou mergear enquanto o `/observe` ou o `/mediate` estão rodando muda a
  branch por baixo deles. As ações recusam com execução ativa, e o merge e a atualização mandam o `sha`
  esperado para o GitHub recusar se a cabeça mudou.
- **Fatia 2 gasta tokens.** Resolver conflito é uma execução de agente; o custo depende do modelo da etapa
  de PR e não foi medido.

## Sinais de pronto

- Uma PR mergeada no GitHub com o webhook desligado no App leva o card a Concluído na próxima conferência,
  e "Sincronizar agora" faz isso na hora.
- Um card que chega em Aguardando PR com a PR da branch já mergeada vai para Concluído em vez de mostrar
  "Não foi possível abrir a PR".
- Um card com PR atrás de `main` mostra "atrás da base"; "Atualizar com main" cria o commit de merge na
  branch e o CI roda de novo.
- Um card com PR rascunho, checks verdes e sem conflito vai de "Marcar como pronta" a "Fazer merge" e termina
  em Concluído sem abrir o GitHub.
- Um `viewer` não vê os botões de ação, e a API responde 403 se ele chamar a rota.

## Perguntas em aberto

1. **Como o card confere a PR no GitHub?** Afeta os itens de sincronização da fatia 1 e o risco "Custo de
   API".
   - Ao ler o board ou o card, com intervalo mínimo por card, mais o botão "Sincronizar agora".
     **Recomendação:** esta. Reaproveita o `tick`, que já roda a cada leitura, e não exige agendador.
   - Só pelo botão "Sincronizar agora".
   - Agendamento periódico no servidor (cron), independente de alguém abrir o board. Exige infra que o
     plano atual não tem (`orchestrator.ts:486-490`).
2. **Como "Atualizar com a base" roda?** Afeta o item "Atualizar com `<base>`", a linha Infra/env e a fatia 2.
   - Pela API do GitHub (`update-branch`), instantâneo e sem tokens; conflito vira a fatia 2 com agente.
     **Recomendação:** esta, desde que a pergunta 3 fique com o merge pelo board, que já exige a mesma
     permissão.
   - Sempre por um agente no runner, que faz o merge da base, resolve conflito se houver, roda os gates e dá
     push com a credencial de quem clicou. Não muda a permissão do App, mas toda atualização gasta uma
     execução e precisa de runner online.
   - Pela API do GitHub, e conflito fica manual (sem fatia 2).
3. **Merge pelo board: com quais regras?** Afeta o item "Fazer merge", o papel mínimo e o risco "Permissão do
   App maior".
   - Botão pela API do GitHub, só com PR pronta, sem conflito e checks passando; método configurável no
     `board.yml` com padrão `merge` (o que este repositório usa hoje); papel `operator`, que já exige `write`
     no GitHub. **Recomendação:** esta.
   - Igual à anterior, mas só `maintainer` ou acima pode mergear.
   - Sem merge no board: o botão abre a PR no GitHub e o App fica sem Contents: write.
   - Botão pela API, liberado mesmo com checks pendentes ou falhando; quem barra é a proteção de branch do
     GitHub.
4. **Fatiamento.** Afeta o corte inteiro e o `effort`.
   - Fatia 1 com sincronização, marcar pronta, atualizar e merge pela API do GitHub (M); fatia 2 com o agente
     de conflitos (M), que mexe no `kit/` e no contrato. **Recomendação:** esta. A sincronização é o defeito
     que trava cards hoje e não deve esperar o agente.
   - Tudo num corte só (G).
   - Fatia 1 só com a sincronização (P a M); todas as ações na fatia 2.
