---
id: unblock-on-delivery
title: Tarefa bloqueada é liberada e pode começar sozinha quando a dependência é entregue
status: in-progress
value: alto
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts", "apps/api/(shared)/lib/card-sync.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx"]
feature: unblock-on-delivery
updated: 2026-12-24
---

# Tarefa bloqueada é liberada e pode começar sozinha quando a dependência é entregue

> **Resumo**
> - **O quê:** o merge da PR de uma tarefa recalcula o backlog, avisa quais tarefas ficaram livres e dispara a primeira etapa das que a pessoa marcou com "Começar quando liberar".
> - **Por quê:** hoje a tarefa seguinte fica em "Não prontas" até alguém sincronizar o backlog e arrastar o card.
> - **Status:** `in-progress` · valor alto · esforço M · time · plano em [`docs/features/unblock-on-delivery/analyze/plan.md`](../../docs/features/unblock-on-delivery/analyze/plan.md)
> - **Próximo passo:** `/develop unblock-on-delivery`

## Problema

A tarefa B depende da A. A pessoa mergeia a PR da A, e o card da A vai para Concluído. A B continua em "Não prontas", com o bloqueio antigo, porque o board só recalcula dependências quando alguém clica em Sincronizar. Depois ainda é preciso lembrar da B e arrastá-la. Numa cadeia de três ou quatro tarefas, cada elo espera uma visita ao board. O gate G4 pede uma semana em que o backlog anda sem ninguém arrastar card.

## O que já existe no repo

- `packages/kanban-contract/src/backlogApproval.ts:59`: dependência não entregue vira `dependency_pending`.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:546`: o fechamento da PR move só o próprio card.
- `apps/api/(shared)/lib/pull-request/pull-request-closure.ts:13`: webhook, atualização da PR e botão de merge passam por `recordPullRequestClosed`, que já ignora a entrega repetida do GitHub na linha do tempo.
- `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts:16`: única rota que lê o backlog da base e regrava os bloqueios.
- `apps/api/(shared)/lib/card-sync.ts:610`: `planBacklogSync` já calcula o resultado sem gravar.
- `apps/api/(shared)/lib/orchestrator/decide.ts:111`: o disparo recusa com `CARD_NOT_READY` o card que ainda não está pronto.
- **Lacuna:** nada liga o merge ao recálculo, nem o card liberado ao disparo.

## Referências

- [Cline Kanban, README](https://raw.githubusercontent.com/cline/kanban/main/README.md) (consultado em 2026-12-23): ao concluir um card, os cards ligados a ele começam sozinhos.
- [`cycle-controls`](../../docs/features/cycle-controls/spec.md): dentro do ciclo, o board avisa sobre a spec dependente. Esta spec trata os cards fora de ciclo.

## Proposta — corte de MVP

- [ ] Quando a PR de um card é mergeada na base, o board relê o backlog e regrava os bloqueios, pela mesma regra do botão Sincronizar.
- [ ] Cada tarefa que ficou sem bloqueio por causa desse merge gera um aviso com link para o card.
- [ ] Um card bloqueado só por dependência oferece "Começar quando liberar". A opção mostra quem marcou, e pode ser desfeita.
- [ ] Ao ser liberado, o card marcado entra na primeira etapa com a credencial de quem marcou e respeita fila, limite da coluna e pausa do board.
- [ ] Se a dependência foi entregue mas a spec do card ainda está `proposed`, o card sai do bloqueio e espera a aprovação. A marca continua valendo, e o disparo vem depois do "Aprovar".
- [ ] Se o disparo for recusado (sem executor, papel perdido), o card fica em Tarefas, e o aviso diz o motivo.
- [ ] A linha do tempo registra que o card começou por causa da entrega da dependência.
- [ ] A liberação roda uma vez por entrega, mesmo que o GitHub repita o webhook.
- [ ] Marcar e desmarcar exigem a permissão de disparo, conferida na API.

### Fora do corte

- Começar a tarefa sobre a branch da dependência antes do merge (PRs empilhadas).
- Ligar a opção por padrão no board inteiro.
- Editar `depends_on` pelo board: a fonte continua sendo a spec.
- Cards de um ciclo em andamento: o ciclo já decide a ordem.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Marca "começar quando liberar" no card e a regra que escolhe quais cards começam depois de uma entrega |
| `packages/sdk` | Campo no DTO do card, ação de marcar e tipo novo de aviso |
| `apps/api` | Recalcular o backlog no merge, disparar os marcados (no merge ou na aprovação), rota da marca com guard |
| `apps/app` | Opção em "Não prontas" e no card, aviso de tarefa liberada |
| Infra/env | Evento `Pull request` do GitHub App assinado (tarefa direta T4 do backlog) |

## Riscos e trade-offs

- Sem o evento `Pull request` assinado, o merge feito no GitHub só chega ao board quando alguém atualiza a PR. Os merges pelo botão do board não dependem disso.
- Um Sincronizar manual pode liberar o card antes de o board saber do merge. O `/analyze` precisa definir o que acontece com a marca nesse caminho, para ela não ficar presa num card já livre.
- Cada merge passa a ler o backlog inteiro no GitHub. Só vale fazer a leitura quando algum card do board depende do que foi entregue.
- Um disparo sem ninguém olhando gasta a assinatura de quem marcou. Por isso a marca é por card, e a pausa do board segura a fila.

## Sinais de pronto

- Com B dependente de A e marcada, mergear a PR da A põe a B em Análise sem nenhum clique.
- Com B marcada e ainda `proposed`, mergear a PR da A tira o bloqueio, e a B entra em Análise ao ser aprovada.
- Sem a marca, a B sai de "Não prontas" e o aviso chega.

## Perguntas em aberto

Nenhuma. A dúvida da proposta (dependência entregue com a spec ainda `proposed`) ficou resolvida pela recomendação que veio com ela: o card sai do bloqueio, espera a aprovação e começa depois do "Aprovar". Está no corte acima.
