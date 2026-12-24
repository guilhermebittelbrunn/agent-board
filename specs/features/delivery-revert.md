---
id: delivery-revert
title: Reverter uma entrega direto do card concluído
status: in-progress
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/github/github-client.ts", "apps/api/(shared)/lib/github/github-rest-client.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx"]
feature: delivery-revert
updated: 2026-12-24
---

# Reverter uma entrega direto do card concluído

> **Resumo**
> - **O quê:** no card concluído, "Reverter entrega" abre a PR de revert no GitHub, mostra o estado dela no card e marca a entrega como revertida depois do merge.
> - **Por quê:** quando a base quebra, desfazer é mais rápido que corrigir, e hoje isso só se faz fora do board, sem registro no card.
> - **Status:** `in-progress` · valor médio · esforço M · time
> - **Próximo passo:** `/develop`

## Problema

A PR foi mergeada, e o CI da base quebrou ou um defeito apareceu em produção. O board avisa e oferece abrir uma tarefa de correção, que passa por spec, análise, implementação, revisão e teste. Enquanto isso, a base continua quebrada para os outros cards. Quem quer desfazer procura a PR no GitHub, clica em Revert e cuida da PR nova por lá. O card original segue em Concluído, como se a entrega ainda valesse. O uso é raro, mas acontece na hora em que a pessoa tem menos tempo.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardBaseChecksFailure.tsx:79`: a única ação é abrir um rascunho de correção.
- `apps/api/(shared)/lib/github/github-client.ts:191`: o cliente cria, atualiza e mergeia PR, sem revert.
- `apps/api/(shared)/lib/github/github-rest-client.ts:914`: já há chamada GraphQL, usada para tirar a PR do rascunho.
- `apps/api/(shared)/lib/pull-request/pull-request-open.ts:160`: o card guarda o `nodeId` da PR.
- `apps/api/(shared)/lib/pull-request/pull-request-actions.ts:265`: as ações da PR, inclusive o merge, só rodam com o card na etapa de PR. Num card concluído, a API recusa.
- `apps/api/(shared)/repositories/card.repository.ts:344`: o webhook acha o card pelo número da única PR que ele guarda, então os eventos de uma PR de revert não chegariam a card nenhum.
- `packages/kanban-contract/src/boardLanes.ts:80`: o sync só tira um card de Concluído quando foi ele que o pôs lá. O card concluído pelo merge da PR fica onde está.
- `packages/kanban-contract/src/flowMetrics.ts:201`: a lista de entregas do período, sem marca de revertida.
- [`base-ci-after-merge`](../../docs/features/base-ci-after-merge/spec.md): o aviso de base quebrada, de onde a ação seria mais usada.
- **Lacuna:** o board não desfaz uma entrega nem sabe que ela foi desfeita.

## Referências

- [Reverter uma pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/reverting-a-pull-request) (consultado em 2026-12-23): o revert cria uma PR nova; com conflito, pode ser preciso reverter commits um a um.
- [GraphQL, pull requests](https://docs.github.com/en/graphql/reference/pulls) (consultado em 2026-12-23): mutation `revertPullRequest`. O `/analyze` confirma se a permissão atual do GitHub App basta.
- [`ACCESS.md`](../../docs/board/ACCESS.md): o App já pede escrita em Contents e em Pull requests, e o merge exige o papel `operator` ou acima.
- [`DECISIONS.md`](../../docs/board/DECISIONS.md): o board nunca faz merge sozinho.

## Proposta — corte de MVP

- [ ] Card concluído por merge mostra "Reverter entrega" no painel da PR e, quando a base quebrou, ao lado de "Abrir card de correção".
- [ ] A confirmação diz qual PR será desfeita e que o merge do revert continua manual. Ela lista os cards que declaram depender deste. A pessoa pode escrever o motivo, que vai para o corpo da PR.
- [ ] O board abre a PR de revert contra a base e mostra link, checks e estado dela no card original. A PR da entrega continua visível.
- [ ] O merge da PR de revert usa o mesmo botão e as mesmas exigências das outras PRs do board, sem tirar o card de Concluído.
- [ ] Depois do merge do revert, pelo board ou pelo GitHub, o card continua em Concluído com o selo "Revertida", e a linha do tempo registra quem pediu e quando.
- [ ] As entregas do período, em Números do fluxo, continuam contando a entrega revertida e a mostram marcada.
- [ ] Se a PR de revert for fechada sem merge, a entrega segue valendo e a ação volta a ficar disponível.
- [ ] Se o GitHub não conseguir criar o revert, por conflito ou permissão, o card mostra o motivo e o link para a PR original.
- [ ] Um segundo pedido com a PR de revert já aberta leva a ela, em vez de abrir outra. A ação exige a permissão de fazer merge, conferida na API.

### Fora do corte

- Merge automático do revert, mesmo com a base quebrada.
- Um agente resolver conflitos do revert.
- Reconhecer um revert aberto direto no GitHub, fora do board.
- Voltar o card para Tarefas e refazer na mesma branch: depois de um revert, mergear a base na branch antiga traz o revert junto e apaga a mudança. Para refazer, a pessoa cria uma tarefa nova.
- Corrigir `specs/` ou o backlog à mão: o próprio revert desfaz o arquivamento da spec.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado do revert no card, regra de quando a ação é oferecida e marca de revertida nas entregas do período |
| `packages/sdk` | Ação de reverter e dados da PR de revert no DTO |
| `apps/api` | Operação de revert no cliente do GitHub, rota com guard, merge da PR de revert com o card em Concluído e webhook ligando essa PR ao card original |
| `apps/app` | Botão, confirmação, estado do revert, selo e marca em Números do fluxo |
| `packages/internationalization` | Textos da ação, da confirmação, do selo e dos erros novos da API |
| Infra/env | Conferir as permissões do GitHub App |

## Riscos e trade-offs

- O revert traz a spec de volta para `specs/features/` na base. O card concluído pelo merge não se move, mas um card que o próprio sync pôs em Concluído voltaria para Tarefas. O `/analyze` precisa definir que o sync não mexe num card com entrega revertida.
- Tarefas entregues depois e que dependem da revertida podem quebrar. A lista da confirmação só cobre dependência declarada na spec.
- A tabela de permissões do App em `ACCESS.md` não cita Workflows. O `/analyze` confere se o GitHub recusa o revert de uma PR que mexeu em `.github/workflows/`; se recusar, o caso cai no erro de permissão.
- Num repositório com deploy automático, o merge do revert publica. A confirmação do merge já vale para isso.

## Sinais de pronto

- Reverter um card concluído num repositório de teste abre a PR no GitHub, e o link aparece no card.
- Depois do merge do revert, o card mostra "Revertida" e continua em Concluído, também depois de um sync do backlog.
- Uma pessoa com papel `viewer` não vê a ação, e a API recusa a chamada dela.

## Perguntas em aberto

Nenhuma. A entrega revertida continua na contagem do período e aparece marcada, porque o trabalho aconteceu. Essa era a recomendação da proposta aceita.
