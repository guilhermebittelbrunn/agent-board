---
id: pr-merge-without-checks
title: Merge pelo board em repositório sem CI
status: in-progress
value: médio
effort: P
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["packages/kanban-contract/src/pullRequest.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx"]
feature: pr-merge-without-checks
updated: 2026-12-09
---

# Merge pelo board em repositório sem CI

> **Resumo**
> - **O quê:** a opção `requireChecks` no bloco `pullRequest` da etapa que abre a PR. Com `false`, uma PR sem nenhum
>   check pode ser mergeada pelo botão "Fazer merge"; check que falha ou ainda roda continua bloqueando.
> - **Por quê:** num repositório sem CI, o board lê "nenhum check" como "checks pendentes" e o botão nunca libera. A
>   etapa de PR não termina pelo board, e o card que passa por ela para registrar um descarte não chega a Descartados.
> - **Status:** `in-progress` · valor médio · esforço P · time
> - **Próximo passo:** `/develop` (plano em `docs/features/pr-merge-without-checks/analyze/plan.md`)

## Problema

O board só libera o merge quando todos os checks do commit da cabeça passaram. Se o repositório não tem CI, a lista de
checks fica vazia para sempre, o resumo fica em "pendente" e "Fazer merge" continua desabilitado. O jeito de sair é
mergear direto no GitHub, e para isso a pessoa precisa saber que pode, e sair do board. Em 2026-12-08, no idea-lab, a
PR #9, aberta pela Graduação para registrar um descarte, parou assim. O repositório ganhou um workflow de check só
para destravar o botão.

## O que já existe no repo

- `packages/kanban-contract/src/pullRequest.ts:494`: `summarizeChecks` só devolve `success` com pelo menos um check e
  todos verdes. Lista vazia dá `pending`.
- `packages/kanban-contract/src/pullRequest.ts:659`: `mergeRefusal` recusa com `PULL_REQUEST_CHECKS_NOT_PASSING`
  quando o resumo não é `success`. Antes disso, PR em rascunho ou com `mergeability` `conflict`, `unknown` ou `blocked`
  já recusa com `PULL_REQUEST_NOT_MERGEABLE`.
- `pullRequestActionRefusal` (`pullRequest.ts:682`) tem três chamadores, e nenhum passa a configuração da etapa além
  do `onConflict`: a rota da ação (`apps/api/(shared)/lib/pull-request/pull-request-actions.ts:295`), o botão no
  detalhe do card (`CardPullRequest.tsx:341`) e `readyToMerge` (`packages/kanban-contract/src/run.ts:311`), que decide
  quando o card mostra "Sua vez: faça o merge".
- `apps/api/(shared)/lib/github/github-rest-client.ts:552`: `listCheckSuites` descarta as suítes sem check run. Um app
  que registra suíte e não roda nada também não conta.
- `packages/kanban-contract/src/boardConfig.ts`: `stagePullRequestSchema` tem `draft`, `mergeMethod` e
  `autoResolveConflicts`, e só uma etapa pode ter o bloco (`pull_request_stage_duplicated`). No idea-lab, a PR de
  registro do descarte sai dessa mesma etapa (`discard.via: graduate`).
- `docs/board/IMPORT.md:46` documenta as opções do bloco; `kit/.kanban/board.yml` traz o modelo comentado.
- **Lacuna:** não há como dizer ao board que o repositório não tem CI, e "nenhum check" e "checks que ainda não
  começaram" dão o mesmo resumo.

## Referências

- [A62](../reference/AUDIT.md#achados-e-pendências): o achado, com o caso do idea-lab.
- [`card-discard`](../../docs/features/card-discard/spec.md): a etapa de registro do descarte (`discard.via`).
- GitHub REST, suítes de check de um commit:
  <https://docs.github.com/en/rest/checks/suites#list-check-suites-for-a-git-reference>

## Proposta — corte de MVP

- [ ] `stages[].pullRequest.requireChecks` no contrato, com padrão `true`. Com `true` ou sem a opção, nada muda.
- [ ] Com `false`, uma PR aberta, fora de rascunho, mergeável e sem nenhum check no commit da cabeça pode ser mergeada
  pelo board. Check com falha ou em andamento continua recusando com `PULL_REQUEST_CHECKS_NOT_PASSING`.
- [ ] A mesma regra vale nos três lugares que decidem o merge: a rota, o botão e o "Sua vez" do card.
- [ ] Com a opção desligada e a lista vazia, o bloco Checks do detalhe do card diz "Sem checks", não "Checks pendentes".
- [ ] `docs/board/IMPORT.md` e `kit/.kanban/board.yml` documentam a opção.

### Fora do corte

- Ligar e desligar pela Configuração do board, como o `autoResolveConflicts`. Fica para quando alguém precisar trocar
  sem commit no repositório.
- Descobrir sozinho que o repositório não tem CI, lendo `.github/workflows` na base ou liberando depois de alguns
  minutos sem suíte. Os dois erram: workflow com filtro de caminho não roda em toda PR, e um prazo fixo libera o merge
  antes de um CI lento registrar a suíte.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | campo novo em `stagePullRequestSchema`; `pullRequestActionRefusal` e `cardTurn` passam a receber a opção |
| `packages/sdk` | nenhum: o `board.config` já chega inteiro ao app |
| `apps/api` | a rota da ação passa a opção da etapa; `boardConfigDiff` mostra a troca na importação |
| `apps/app` | botão "Fazer merge", selo "Sua vez" e o texto "Sem checks" |
| `packages/internationalization` | um texto novo no bloco Checks |
| Infra/env | nenhum |
| `kit` | a opção comentada no modelo do `board.yml` |

## Riscos e trade-offs

- Logo depois de um push, uma PR pode ficar alguns segundos sem suíte mesmo num repositório com CI. Quem desligar a
  opção nesse repositório pode mergear antes de o CI começar. Por isso o padrão é `true` e a opção é explícita.
- As regras de proteção da branch no GitHub continuam valendo: se o repositório exige checks, o GitHub informa a PR
  como `blocked` e o board recusa como hoje.

## Sinais de pronto

- No idea-lab sem o workflow `check` e com `requireChecks: false`, "Fazer merge" libera numa PR da Graduação, e o
  merge leva o card a Concluído, ou a Descartados quando é um registro de descarte.
- Sem a opção, o teste do contrato mostra o mesmo resultado de hoje para lista vazia.

## Perguntas em aberto

- A opção fica no bloco `pullRequest` da etapa ou no topo do `board.yml`? — **recomendação:** no bloco da etapa, junto
  de `mergeMethod`, porque só uma etapa abre PR e as outras opções de merge já moram ali.
