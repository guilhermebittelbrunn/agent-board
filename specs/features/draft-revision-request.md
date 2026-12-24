---
id: draft-revision-request
title: Pedir mudança num rascunho de spec já pronto
status: in-progress
value: alto
effort: P
audience: time
phase: 2
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: [packages/kanban-contract/src/run.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx"]
feature: draft-revision-request
updated: 2026-12-24
---

# Pedir mudança num rascunho de spec já pronto

> **Resumo**
> - **O quê:** no rascunho pronto, um botão "Pedir mudança" abre o campo "O que mudar" e dispara mais uma rodada do agente na mesma spec.
> - **Por quê:** quando a spec sai quase certa, a pessoa só pode aprovar com o defeito ou descartar e recomeçar.
> - **Status:** `in-progress` · valor alto · esforço P · time
> - **Próximo passo:** `/develop`

## Problema

O agente termina o rascunho sem perguntas abertas. A pessoa lê e quer cortar um item do MVP ou corrigir uma
regra. A tela oferece aprovar e descartar. Um comentário fica gravado, mas não inicia rodada nenhuma. Resta
editar o arquivo no GitHub, na branch do card, ou aprovar assim mesmo e corrigir depois da análise, quando a
mudança já custa uma etapa refeita.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:391`: `canRunAgain` só libera refazer um card `idle` quando não houve
  execução ou a última foi interrompida. Depois de uma rodada com sucesso, o botão não aparece.
- `packages/kanban-contract/src/specAuthoring.ts:88` e `:108`: `draftStatus` já distingue o rascunho pronto
  (`ready`) dos outros, e `canApproveSpec` já bloqueia a aprovação durante uma rodada e depois de uma falha.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx:263`: a ação
  do painel da spec é só `ApproveSpecButton`.
- `apps/api/(shared)/lib/orchestrator/decide.ts:128`: a API já trata a etapa `spec` num card em Rascunhos como
  `rerun`, e a rota de disparo exige a permissão `trigger`.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/stageFeedback.ts:5`: o diálogo de
  refazer já aceita o pedido em texto, e ele chega ao agente em `feedback.request`.
- `apps/api/(shared)/validation/run.schema.ts:28`: o texto do pedido é opcional em qualquer disparo.
- `kit/commands/spec.md:61`: num rascunho vindo de proposta com `refine: false`, o `/spec` manda gravar a spec
  da proposta. O `get_card` devolve essa proposta em todas as rodadas, e o trecho não diz o que fazer quando a
  spec já existe e há um pedido.
- **Lacuna:** a tela não oferece a nova rodada quando a anterior terminou bem, e o `/spec` não diz como aplicar
  um pedido a uma spec já escrita.

## Referências

- [Copilot: criar e atualizar issues](https://docs.github.com/en/copilot/how-tos/copilot-on-github/copilot-for-github-tasks/use-copilot-to-create-or-update-issues)
  (consultado em 2026-12-23, na descoberta): antes de criar a issue, a pessoa pede mudanças no rascunho com um
  novo prompt.
- [`spec-authoring`](../../docs/features/spec-authoring/spec.md) e
  [`stage-rerun-feedback`](../../docs/features/stage-rerun-feedback/spec.md): a escrita em rodadas e o pedido ao
  refazer.

## Proposta — corte de MVP

- [ ] Rascunho pronto, sem pergunta aberta e sem execução ativa, mostra "Pedir mudança" ao lado de "Aprovar spec".
- [ ] O botão abre o diálogo de disparo que já existe, com o texto obrigatório. Modelo, esforço e executor
      continuam opcionais.
- [ ] A API recusa, com código de erro próprio, a nova rodada de um rascunho pronto que chega sem texto. Refazer
      depois de falha ou interrupção continua aceitando o texto vazio.
- [ ] A rodada lê a spec atual da branch e aplica o pedido, sem reescrever do zero. O relatório diz o que mudou e o
      que foi recusado.
- [ ] O agente pode abrir novas perguntas a partir do pedido. Elas seguem o fluxo de perguntas do rascunho, e a spec
      só volta a ser aprovável quando a rodada seguinte termina sem pergunta.
- [ ] "Aprovar spec" fica indisponível durante a rodada e volta quando ela termina bem.
- [ ] Se a rodada falhar, a spec anterior continua na branch, e o card oferece refazer como hoje.
- [ ] O trecho do modo board do `/spec` diz como tratar o pedido numa spec já escrita. O pedido vale mais que o
      texto original de `request`, inclusive no rascunho que veio de proposta com `refine: false`.
- [ ] Só quem pode disparar etapas vê o botão, e a API confere o papel.

### Fora do corte

- Editar a spec à mão no board: a decisão registrada na `spec-authoring` é editar no GitHub.
- Spec já aprovada: `decideTrigger` só roda a etapa `spec` em Rascunhos, e reabrir a aprovação é outra regra.
- Mostrar a diferença entre as versões da spec: o histórico da branch no GitHub já traz.
- Aprovar a versão anterior depois de uma rodada que falhou: a regra atual exige que a última rodada tenha
  terminado bem.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | A regra das ações do card passa a prever a nova rodada num rascunho pronto; app e API usam a mesma regra para exigir o texto |
| `packages/sdk` | Nenhum: a rota de disparo já leva o pedido |
| `apps/api` | Recusa do disparo sem texto num rascunho pronto |
| `apps/app` | Botão no rascunho e texto obrigatório no diálogo |
| `packages/internationalization` | Textos do botão, do diálogo e do novo código de erro |
| `kit/` e `.claude/commands/` | Trecho do modo board do `/spec` |
| Infra/env | Nenhum |

## Riscos e trade-offs

- Cada pedido gasta uma execução inteira da etapa `spec`. O diálogo de disparo já mostra modelo e esforço antes da
  confirmação.
- Repositórios importados com o kit antigo não têm o trecho novo do `/spec`. A regra do modo board já manda levar
  `feedback` em conta, mas num rascunho vindo de proposta o trecho antigo ainda manda gravar a proposta, e o agente
  pode desfazer mudanças de rodadas anteriores. Atualizar o kit resolve.

## Sinais de pronto

- Num rascunho pronto, pedir "tire o item 3 do corte" gera um commit novo na branch do card, e a spec aberta no
  board aparece sem o item.
- Dois pedidos seguidos num rascunho vindo de proposta: a spec final tem as duas mudanças.
- Depois da rodada, "Aprovar spec" volta a funcionar.
- Um disparo sem texto num rascunho pronto é recusado pela API.

## Perguntas em aberto

Nenhuma. A proposta perguntava se o pedido pode abrir novas perguntas do agente; vale a recomendação dela: sim, pelo
fluxo de perguntas do rascunho.
