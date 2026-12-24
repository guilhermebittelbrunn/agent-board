---
id: pr-review-turn
title: Revisão da PR aparece no card e muda de quem é a vez
status: in-progress
value: médio
effort: P
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [packages/kanban-contract/src/run.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardTurnStatus.ts", packages/sdk/src/types/notification/notification.ts]
feature: pr-review-turn
updated: 2026-12-24
---

# Revisão da PR aparece no card e muda de quem é a vez

> **Resumo**
> - **O quê:** o card em Aguardando PR mostra "Mudanças pedidas" ou "Aprovada" no quadro, ajusta o próximo passo e avisa quando a revisão chega.
> - **Por quê:** o board recebe a revisão, mas o selo do card a ignora e pode convidar para o merge com mudanças pedidas.
> - **Status:** `in-progress` · valor médio (alto em board com mais de uma pessoa) · esforço P · time
> - **Próximo passo:** `/develop`

## Problema

Um colega revisa a PR e pede mudanças. Se os checks estão verdes, o card continua dizendo "Sua vez: a pull
request está pronta. Revise e faça o merge", porque a conta olha rascunho, conflito e checks. A pessoa só
descobre a revisão se abrir o card e rolar até a lista de reviews, ou pelo e-mail do GitHub. Na aprovação
acontece o mesmo: o quadro não diz nada. Quem trabalha sozinho num board sente menos, e por isso o valor é médio.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:332`: `readyToMerge` decide se o merge espera a pessoa e não olha as
  reviews. `cardTurn`, no mesmo arquivo, também alimenta o filtro "Sua vez" (`cardFilter.ts`).
- `packages/kanban-contract/src/pullRequest.ts:756`: `summarizeReviews` já reduz as reviews a aprovada, mudanças
  pedidas ou comentada. Basta uma pessoa pedindo mudanças para o resumo ser esse, mesmo com outra aprovação.
- `packages/kanban-contract/src/pullRequest.ts:265`: `withReview` guarda uma review por pessoa, e um comentário
  posterior não desfaz a aprovação nem o pedido de mudanças.
- `packages/kanban-contract/src/pullRequest.ts:469`: um pedido de mudanças já dispara o `onPrComment`
  (`/mediate`); a aprovação sem texto não dispara nada.
- `packages/sdk/src/types/board/card.ts:89`: `reviewsSummary` já chega ao app, que não o usa em nenhuma tela.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx:348`: a lista de
  reviews só aparece dentro do painel da PR. A confirmação do merge, no mesmo arquivo, não fala delas.
- `packages/sdk/src/types/notification/notification.ts:3`: não há tipo de aviso para review.
- `apps/api/(shared)/lib/pull-request/pull-request-events.ts:17`: textos que o board grava na linha do tempo da
  PR; nenhum trata de review.
- **Lacuna:** o dado existe no card, mas não chega ao quadro, ao próximo passo, à linha do tempo nem aos avisos.

## Referências

- [Reviews de pull request no GitHub](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews)
  (consultado em 2026-12-23): quem revisa comenta, aprova ou pede mudanças.
- [`pr-flow`](../../docs/features/pr-flow/spec.md): o `/mediate` já roda quando chega comentário na PR.

## Proposta — corte de MVP

- [ ] No quadro e na Lista, o card com PR aberta mostra "Mudanças pedidas" ou "Aprovada", conforme o resumo que
  a API já calcula. Review só com comentário não ganha selo.
- [ ] "Aprovada" aparece mesmo com checks rodando ou vermelhos, ao lado do ponto de checks.
- [ ] Com mudanças pedidas e nenhuma execução ativa, é a vez da pessoa, com qualquer estado dos checks, e o
  próximo passo aponta para a revisão em vez do merge. Pergunta aberta, falha e aprovação de etapa continuam com
  prioridade sobre esse texto. Enquanto o `/mediate` roda, a vez é do agente.
- [ ] O filtro "Sua vez" do quadro segue a mesma regra.
- [ ] A confirmação do merge avisa quando há mudanças pedidas e nomeia quem pediu. O merge continua possível,
  salvo recusa do GitHub.
- [ ] Chega um aviso quando alguém aprova ou pede mudanças, com link para o card, e ele pode ser desligado nas
  preferências.
- [ ] Quem fez a review não recebe o aviso dela, e review de bot não avisa ninguém.
- [ ] A linha do tempo registra a aprovação e o pedido de mudanças, com autor e resultado.

### Fora do corte

- Escolher revisor ou pedir review pelo board.
- Mostrar conversas não resolvidas da PR: exige outra leitura no GitHub.
- Bloquear o merge no board por falta de aprovação: a proteção da branch no GitHub já faz isso.
- Push no celular para esse aviso: fica com a escolha por tipo, se ela existir.
- Ler as reviews na atualização manual da PR: exige mais uma chamada ao GitHub por atualização.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | A regra de quem é a vez passa a considerar o resumo das reviews |
| `packages/sdk` | Tipo novo de aviso e a preferência dele |
| `apps/api` | Emitir o aviso e o evento quando a review chega pelo webhook, que hoje não informa se o autor é bot |
| `apps/app` | Selo no quadro e na Lista, próximo passo, texto na confirmação do merge, preferência de aviso |
| `packages/internationalization` | Textos do selo, do próximo passo, da confirmação, do aviso e da preferência |
| Infra/env | Evento `Pull request review` assinado no GitHub App (tarefa direta T4 do backlog) |

## Riscos e trade-offs

- A review só entra pelo webhook. A atualização manual da PR não lê reviews (`pull-request-sync.ts`), e a PR
  adotada pelo board começa com a lista vazia. Sem o evento assinado, nada muda na tela, e a review que chegou
  antes da adoção não aparece.
- Depois de um push, o pedido de mudanças continua no GitHub até uma nova review ou a dispensa da antiga. O selo
  segue o GitHub, mesmo com a correção já enviada. O texto do próximo passo precisa servir também a quem já
  corrigiu e só falta pedir nova revisão.
- É mais um selo no card fechado: ele precisa caber ao lado do resultado da etapa e do estado dos checks a 390 px.
- O board costuma abrir a PR com a conta do GitHub App, então "quem abriu a PR" não identifica a pessoa dona do
  card. Por isso a regra do aviso exclui quem fez a review.

## Sinais de pronto

- Um pedido de mudanças feito no GitHub troca o selo do card, e o quadro deixa de sugerir o merge.
- A aprovação seguinte da mesma pessoa troca o selo para "Aprovada", e o próximo passo volta ao merge quando os
  checks permitem.
- A dispensa da review no GitHub tira o selo.
- A mesma entrega do webhook repetida não gera segundo aviso nem segunda linha na linha do tempo.

## Perguntas em aberto

Nenhuma.
