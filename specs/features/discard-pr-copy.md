---
id: discard-pr-copy
title: Textos da PR de um card em descarte
status: in-progress
value: médio
effort: P
audience: time
phase: 3
area: [apps/app, packages/internationalization]
depends_on: []
contends_on: ["packages/internationalization/translations/apps/app/pages/common/boards.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/nextStepOf.ts"]
feature: discard-pr-copy
updated: 2026-12-09
---

# Textos da PR de um card em descarte

> **Resumo**
> - **O quê:** enquanto o card espera o merge da PR que registra o descarte, o selo do card, a nota do painel da PR e
>   a confirmação do merge dizem que ele vai para Descartados.
> - **Por quê:** hoje os três textos dizem Concluído. Quem vai mergear lê que vai entregar a ideia, quando na verdade
>   vai descartá-la.
> - **Status:** `in-progress` · valor médio · esforço P · time
> - **Próximo passo:** `/develop` (plano em `docs/features/discard-pr-copy/analyze/plan.md`)

## Problema

Com `discard.via`, o card descartado passa por uma etapa que abre uma PR para registrar o descarte, e só vai para
Descartados quando essa PR é mergeada. Nesse intervalo, o detalhe do card mostra o aviso "Descartando" no topo e, logo
abaixo, o painel da PR com os textos da PR comum, que prometem Concluído. A confirmação do merge repete a promessa.
Visto em 2026-12-08 nos cards Cápsula do Tempo e Racha Casa do idea-lab.

## O que já existe no repo

- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:514-522`: no merge da PR de registro, `finishDiscard` leva o card
  a Descartados. O comportamento está certo; o texto é que está errado.
- `packages/sdk/src/types/board/card.ts:103`: `CardDTO.discard`, com `pending` enquanto o registro não terminou.
  `CardDiscardBanner.tsx:53-73` já usa esse campo para mostrar "Descartando".
- Os três textos, em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:
  - `:1095`, `cardDetail.nextStep.pullRequestOpen`, usado em `nextStepOf.ts:120` (a linha "O que acontece agora" do
    detalhe do card). O selo `CardTurnBadge.tsx:123` usa outra chave, `turn.pullRequestOpen` ("PR aberta"), que não fala
    do destino;
  - `:1153`, `pullRequest.mergeNote`, usado em `CardPullRequest.tsx:542`;
  - `:1179`, `pullRequest.mergeConfirm.description`, usado em `CardPullRequest.tsx:416`.
- `apps/app/__tests__/cardPullRequest.test.tsx:123` e `:510` conferem os textos de hoje.
- **Lacuna:** nenhum dos três componentes olha `card.discard`.

## Referências

- [A63](../reference/AUDIT.md#achados-e-pendências): o achado, com os cards do idea-lab.
- [`card-discard`](../../docs/features/card-discard/spec.md): a etapa de registro e o `finishDiscard`.

## Proposta — corte de MVP

- [ ] Com `card.discard?.pending`, os três lugares usam uma versão do texto que diz Descartados:
  - selo: "A PR registra o descarte e espera os checks e o merge. O card vai para Descartados depois do merge.";
  - nota do painel: "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a
    PR for mergeada, o card vai para Descartados.";
  - confirmação: "O GitHub faz o {method} de {head} em {base}. O card vai para Descartados."
- [ ] Teste de componente do card em descarte para os três textos, ao lado dos testes de hoje.

### Fora do corte

- Mudar layout ou ações do painel da PR para o card em descarte.
- Os outros textos do painel, que não falam do destino do card.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum: `CardDTO.discard` já existe |
| `apps/api` | nenhum |
| `apps/app` | `CardTurnBadge` e `CardPullRequest` escolhem o texto pelo `card.discard` |
| `packages/internationalization` | três textos novos |
| Infra/env | nenhum |

## Riscos e trade-offs

- Card reaberto pelo "Reabrir" volta a `discard: null` e aos textos de hoje; o teste precisa cobrir esse caso também.

## Sinais de pronto

- No idea-lab, um card em "Descartando" na Graduação mostra Descartados no selo, na nota e na confirmação do merge, e
  um card comum na mesma etapa continua mostrando Concluído.

## Perguntas em aberto

- Chaves novas ou uma variável `{destination}` nos textos de hoje? — **recomendação:** chaves novas. No selo, a frase
  muda além do nome da coluna.
