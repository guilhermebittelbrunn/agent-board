---
id: card-discard
title: Descartados, a saída do fluxo que deixa o card voltar
status: in-progress
value: alto
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["packages/kanban-contract/src/boardLanes.ts", "packages/kanban-contract/src/cardState.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx"]
feature: card-discard
updated: 2026-12-07
---

# Descartados, a saída do fluxo que deixa o card voltar

> **Resumo**
> - **O quê:** uma raia nova, Descartados, para onde vai o card que não deve seguir. O agente manda o card para lá
>   ao terminar a etapa com `outcome: "discarded"`, se o `board.yml` permitir, e a pessoa pelo menu do card, com
>   motivo. Com `discard.via`, o card passa antes por uma etapa de registro, com PR, para o descarte deixar rastro
>   na base. "Reabrir" devolve o card à etapa de onde ele saiu, com a branch e os artefatos intactos.
> - **Por quê:** hoje um card só sai do fluxo arrastado para Concluído, que mistura desistência com entrega. No
>   idea-lab, a ideia reprovada na Triagem fica parada na coluna esperando uma aprovação que ninguém vai dar.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop card-discard`

## Problema

O idea-lab, primeiro board importado de outro repositório, reprova ideias de propósito: a Triagem existe para
matar cedo. O agente grava `veredito: kill`, termina a etapa com `success` e o card fica em Triagem esperando a
aprovação da coluna. Aprovar levaria a ideia morta para Mercado, então ninguém aprova, e em um dia o board juntou
dez cards parados na mesma coluna, misturados com as ideias novas.

O descarte também precisa deixar rastro no repositório. No idea-lab, a etapa de Graduação de uma ideia reprovada
grava a lição dela em `ideas/LESSONS.md` e a linha do `ideas/PORTFOLIO.md`, e a PR dessa coluna é o único caminho de
uma ideia reprovada até a `main`, onde o `/idea` e a aba Descobertas leem as lições. Um descarte que só muda o card
de coluna perde esse registro.

A única saída que existe é arrastar o card para Concluído. Ali a ideia descartada fica igual à ideia graduada, e
num board de software a tarefa abandonada fica igual à entregue, o que também estraga a contagem que a
`flow-metrics` quer fazer. E quando a regra que matou a ideia muda (o idea-lab está recalibrando a nota da
Triagem), não há como trazer o card de volta para rodar de novo.

## O que já existe no repo

- `packages/kanban-contract/src/boardLanes.ts:4`: `CARD_LANES = ["drafts", "tasks", "stage", "done"]`. Nenhuma
  raia de saída antes do fim.
- `packages/kanban-contract/src/cardState.ts:12`: `STAGE_OUTCOMES` tem `success`, `needs_input`, `needs_rework` e
  `failed`. `resolveTransition` (`:76`) avança, espera, volta por retrabalho ou falha; não existe "não seguir".
- `apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/discard/route.ts`: descarte só de rascunho, em Rascunhos.
- `packages/kanban-contract/src/discovery.ts:61`: `DISCARD_REASON_MAX = 300`, o motivo obrigatório do descarte de
  proposta de descoberta. O mesmo limite serve aqui.
- `apps/api/(shared)/lib/card-move.ts` (`decideCardMove`) e `packages/sdk/src/types/board/card.ts:195`
  (`MoveCardRequest`): a pessoa move o card só para Tarefas ou Concluído.
- `packages/kanban-contract/src/agentContract.ts:107`: o `complete_stage` valida `outcome` contra
  `STAGE_OUTCOMES`.
- `kit/.claude/rules/board-mode.md:116`: os `outcome` que os comandos de um repositório importado conhecem.
- **Lacuna:** fora de Rascunhos, nem agente nem pessoa conseguem dizer "este card sai do fluxo, por este motivo", e
  nada traz um card de volta para uma etapa sem dispará-la.

## Referências

- `complete_stage` e os eventos do card em [`docs/board/CONTRACT.md`](../../docs/board/CONTRACT.md).
- Raias e colunas em [`docs/board/ARCHITECTURE.md`](../../docs/board/ARCHITECTURE.md).
- Primeiro consumidor: o idea-lab, cuja política manda matar a ideia com `veredito: kill` em qualquer etapa e
  gravar a lição no `lesson.md` (seções 3 e 9 da `.claude/idea-policy.md` daquele repositório). Lá, `discard.via`
  seria `graduate`.

## Proposta — corte de MVP

- [ ] Raia `discarded` e coluna **Descartados** depois de Concluído, recolhida por padrão: mostra a contagem e abre
  a lista ao clicar. Card ali não roda, não entra em ciclo, não conta como entregue e não aparece em "Não prontas".
- [ ] O agente descarta: o `complete_stage` aceita `outcome: "discarded"`, com o motivo na primeira linha do
  `summary`. Vale só com `discard.byAgent: true` no `board.yml` (padrão `false`, para que um board de software não
  perca tarefa por decisão de agente). Sem a permissão, a API responde `AGENT_DISCARD_NOT_ALLOWED` e a run fecha
  como `failed`.
- [ ] A pessoa descarta: "Descartar" no menu do card em Tarefas ou numa etapa, sem run ativa, com motivo
  obrigatório de até 300 caracteres. Exige o papel que dispara etapas.
- [ ] Descarte com registro: `discard.via: <stageKey>` no `board.yml` faz o descarte, do agente ou da pessoa,
  disparar essa etapa antes de o card ir para Descartados, com o gatilho `discard` e o motivo no `get_card`. Se a
  etapa tem `pullRequest`, o card espera o merge da PR ali, como hoje, e no merge vai para Descartados, não para
  Concluído. Sem `discard.via`, o card vai direto. Esse pulo até a etapa de registro é do board, e a regra de
  ordem da `sequential-flow` não se aplica a ele.
- [ ] Voltar: "Reabrir" no card descartado. O destino padrão é a etapa de onde ele saiu, com o card parado; a
  alternativa é Tarefas. Branch e artefatos ficam como estavam; retrabalho e tentativas voltam a zero.
- [ ] O card guarda o descarte: motivo, etapa, quem (o agente da run ou a pessoa) e quando. A linha do tempo ganha
  os eventos `discarded` e `reopened`, e o detalhe do card mostra o motivo no topo enquanto ele está descartado.
- [ ] Ciclo: descartar tira o card do ciclo, como já acontece quando uma pessoa age no card.
- [ ] Kit: o `board-mode.md` do kit documenta o `discarded`, quando usar e que depende do `board.yml`.

### Fora do corte

- Apagar a branch do card descartado. Ela é o registro do que foi feito; quem quiser apaga no GitHub.
- Descartar em lote e filtrar a coluna por motivo.
- Números de descarte por período: a `flow-metrics` lê os eventos novos quando chegar a vez dela.
- Descartar um card de Concluído.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `discarded` em `CARD_LANES` e em `STAGE_OUTCOMES`; `resolveTransition` leva o `discarded` para a raia nova ou para a etapa `discard.via`; `discard.byAgent` e `discard.via` no schema do `board.yml`, com aviso de config quando `via` não é uma etapa; gatilho `discard`; tipos dos eventos `discarded` e `reopened`; `backlogPlacement` deixa o card descartado onde está |
| `packages/sdk` | `lane: "discarded"` no `CardDTO`, o bloco `discard` (motivo, etapa, autor, data) e as ações de descartar e reabrir |
| `apps/api` | `POST .../cards/[slug]/discard` e `POST .../cards/[slug]/reopen` com guard de disparo; `complete_stage` aceita o outcome novo; com `discard.via`, o descarte dispara a etapa e o merge da PR dela leva o card a Descartados; o sync do backlog ignora card descartado; códigos `AGENT_DISCARD_NOT_ALLOWED`, `CARD_ALREADY_DISCARDED`, `CARD_NOT_DISCARDED`, `CARD_HAS_OPEN_PULL_REQUEST` |
| `apps/app` | coluna recolhida, ações no menu do card e no detalhe, diálogo com motivo, faixa com o motivo no card descartado e no card que está na etapa de registro ("descartando"), visão Lista e busca reconhecendo a raia |
| `packages/internationalization` | textos da coluna, das ações, do diálogo e dos erros novos |
| Infra/env | nenhuma; se a coluna listar por raia, um índice `card (boardId, lane, movedAt)` |

## Riscos e trade-offs

- Raia nova toca todo `switch` sobre `CardLane`: board, Lista, busca, ciclo, sync do backlog. O sync é o ponto
  delicado: um card descartado cuja spec segue `approved` no índice não pode voltar sozinho para Tarefas.
- Agente descartando por engano: por isso o opt-in no `board.yml` e o "Reabrir".
- Card com PR aberta: o MVP recusa o descarte com `CARD_HAS_OPEN_PULL_REQUEST`. Fechar a PR fica com a pessoa.
- A PR de registro pode ficar parada. O card espera na etapa de registro com a faixa de descarte; se a PR for
  fechada sem merge, o card vai para Descartados sem o registro, e a linha do tempo diz isso.
- Várias PRs de registro abertas ao mesmo tempo mexem nos mesmos índices (no idea-lab, `LESSONS.md` e
  `PORTFOLIO.md`). O conflito cai no `/resolve-conflicts` que o board já dispara, e o repositório diz como
  resolver índices.

## Sinais de pronto

- No idea-lab, com `discard.byAgent: true` e `discard.via: graduate`, uma Triagem com veredito `kill` dispara a
  Graduação sozinha; a PR leva `lesson.md`, `LESSONS.md` e `PORTFOLIO.md` para a `main` e, no merge, o card vai
  para Descartados com o motivo visível. Ninguém arrasta nada.
- "Reabrir" devolve o card à Triagem, parado, e "Rodar de novo" roda a etapa na mesma branch.
- O sync do backlog deste repositório não move um card descartado.
- Um board sem `discard.byAgent` recusa o `discarded` vindo do agente.

## Perguntas em aberto

- Coluna recolhida no fim do board ou filtro "Mostrar descartados"? — **recomendação:** coluna recolhida, com a
  contagem sempre à vista.
- `discard.byAgent` por board ou por etapa? — **recomendação:** por board no MVP; por etapa só se aparecer um caso.
- Merge automático da PR de registro? — **recomendação:** manual no MVP, como as outras PRs do board;
  `discard.autoMerge` depois, se o volume de descartes pedir.
