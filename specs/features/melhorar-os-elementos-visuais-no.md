---
id: melhorar-os-elementos-visuais-no
title: Ícone de quem age no selo de status e selo de ciclo nos cards pendentes
status: proposed
value: médio
effort: M
audience: time
phase: 2
area: [apps/app, packages/internationalization, apps/api]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTurnBadge.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/draftCardStatus.ts"]
feature: null
updated: 2026-12-02
---

# Ícone de quem age no selo de status e selo de ciclo nos cards pendentes

> **Resumo**
> - **O quê:** o selo de status de cada card ganha um ícone de robô quando a vez é da IA ("Escrevendo", "Rodando em…", "Na fila") e um ícone de pessoa quando a vez é sua ("Sua vez", "Aguardando você", "Spec pronta"). Cards que um ciclo ainda vai rodar passam a mostrar o selo de ciclo antes de a etapa disparar.
> - **Por quê:** hoje a pessoa separa "o que eu preciso fazer" de "o que eu estou esperando" lendo o texto e a cor de cada selo. E o card que está na fila de um ciclo parece um card solto em Tarefas, então dá para dispará-lo à mão e derrubar o item no ciclo.
> - **Status:** `proposed` · valor médio · esforço M · time
> - **Próximo passo:** aguardando as respostas em "Perguntas em aberto"

## Problema

O board já sabe de quem é a vez em cada card: `cardTurn` devolve `runner`, `waiting_runner`, `you` ou `none`, e o
selo muda de texto e de cor conforme isso. Mas o sinal é só a cor e a palavra. Numa coluna com vinte cards,
"Rodando em mac-mini" (azul) e "Aguardando você" (amarelo) têm o mesmo formato, e nos Rascunhos "Escrevendo" e
"Spec pronta" também. Quem abre o board para saber o que tem de fazer precisa ler selo por selo.

O segundo problema é o ciclo. Com `concurrency: 1`, só a primeira spec do ciclo recebe o `cycleId` quando a etapa
dispara; as outras ficam em Tarefas sem nenhuma marca, iguais a qualquer card parado. Se a pessoa arrasta uma delas
para a primeira etapa, a etapa roda fora do ciclo. Quando o ciclo chega naquele slug, o orquestrador dispara a
primeira etapa de novo. Se a execução manual ainda estiver de pé, o disparo é recusado (`CARD_RUN_ACTIVE`) e o item
conta como falha; com `onFailure: stop`, o ciclo inteiro para. Se ela já terminou, o ciclo roda outra vez a primeira
etapa num card que já tinha passado dela.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:258` — `cardTurn` decide de quem é a vez: `runner` (rodando), `waiting_runner`
  (na fila, esperando runner ou nova tentativa), `you` (pergunta, falha, aprovação, merge) ou `none`.
- `apps/app/.../boards/(components)/cardTurnStatus.ts:40` — `cardTurnStatus` traduz isso nos estados que a tela
  mostra (`running`, `retry`, `queued`, `waiting_runner`, `your_turn`, `failed`, `none`).
- `apps/app/.../boards/(components)/CardTurnBadge.tsx:43` — o selo de status dos cards do board. Usa ponto colorido
  e, nos estados de espera, um `ClockIcon`. É o selo das colunas (`BoardCardItem.tsx:113`, `CardRunControls.tsx:75`),
  do modo lista (`BoardListView.tsx:86`) e do detalhe do card (`CardDetailClient.tsx:120`).
- `apps/app/.../boards/(components)/CardStateBadge.tsx:19` — selo de estado puro, usado pelo `CardTurnBadge` em
  "Falhou" e "Parado" e pela tabela de progresso do ciclo (`CycleProgressTable.tsx:64`).
- `apps/app/.../boards/(components)/draftCardStatus.ts:18` — `draftStatusBadge` dá texto e cor aos Rascunhos
  (`writing`, `waiting`, `ready`, `failed`, `idle`). Desenhado em `DraftCardControls.tsx:37`, `BoardListView.tsx:65`
  e `SpecDraftDetail.tsx:201`.
- `apps/app/.../boards/(components)/BoardCardItem.tsx:81` — `CycleBadge` mostra o selo "Ciclo" só quando
  `card.cycleId` existe, e o `cycleId` entra no card quando a etapa dispara.
- `apps/api/(shared)/repositories/cycle.repository.ts:130` — a criação de um ciclo já recusa (`CYCLE_SPEC_BUSY`) slug
  que esteja em outro ciclo ativo. O dado "esta spec está num ciclo ativo" existe na API, só não chega ao card.
- `apps/api/(shared)/lib/orchestrator/cycle.ts:169` — `startItem` dispara a primeira etapa do item; recusa vira
  falha do item (`:225-232`). `planTrigger` (`apps/api/(shared)/lib/orchestrator/decide.ts`) recusa com
  `CARD_RUN_ACTIVE` quando o card já tem execução ativa e não confere se o card ainda está em Tarefas.
- `apps/app/.../boards/(hooks)/useListBoardCycles.tsx` — lista os ciclos do board; hoje só as telas de ciclo e a
  busca usam, a página do board não.
- **Lacuna:** nenhum selo diz de quem é a vez por forma, só por cor e texto. O card pendente de um ciclo não tem
  marca nenhuma (achado A16 do [`AUDIT.md`](../reference/AUDIT.md#achados-e-pendências) e tarefa direta 3 do
  [`BACKLOG.md`](../BACKLOG.md#tarefas-diretas)). Esta spec absorve os dois.

## Referências

- Achado A16 do `/test` da `cycle-runs`, em [`specs/reference/AUDIT.md`](../reference/AUDIT.md#achados-e-pendências).
- Estados e transições do card: [`docs/board/README.md`](../../docs/board/README.md) e `packages/kanban-contract/src/run.ts`.
- Referência visual do board: [`docs/design/README.md`](../../docs/design/README.md).
- WCAG 2.2, critério 1.4.1 (uso da cor): https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html, consultado
  em 2026-12-02. A cor não pode ser o único meio de passar uma informação; o ícone resolve isso para o selo.

## Proposta — corte de MVP

- [ ] O selo de status mostra um ícone de robô quando a vez é da IA: "Rodando" / "Rodando em <runner>" no board e
  "Escrevendo" nos Rascunhos. Os estados de espera da IA ("Na fila", "Esperando runner", "Nova tentativa em…")
  seguem a resposta da pergunta 1.
- [ ] O selo de status mostra um ícone de pessoa quando a vez é sua: "Sua vez" e "Falhou" no board, "Aguardando
  você", "Spec pronta" e "Falhou" nos Rascunhos.
- [ ] "Parado" (ninguém tem a vez) e os selos de Concluído continuam sem ícone.
- [ ] O ícone aparece em todo lugar que desenha o selo de status: colunas, modo lista, detalhe do card, detalhe do
  rascunho e tabela de progresso do ciclo. Cor, ponto e texto atuais ficam como estão.
- [ ] O ícone é decorativo para leitor de tela (`aria-hidden`); o texto do selo já diz o estado.
- [ ] O card que está num ciclo ativo e ainda não começou mostra o selo de ciclo, com o alcance da pergunta 2 e o
  texto da pergunta 3.
- [ ] O selo de ciclo leva à página do ciclo (`/boards/<id>/cycles/<cycleId>`).
- [ ] Disparar à mão um card que está na fila de um ciclo segue a resposta da pergunta 4.
- [ ] Textos novos no dicionário pt-br.

### Fora do corte

- Filtro "só o que é minha vez" no board. O ícone resolve a leitura visual; filtrar é outra funcionalidade.
- Mudar as cores dos selos ou a faixa lateral amarela/vermelha dos cards. Já existem e continuam iguais.
- Reordenar a fila de um ciclo ou tirar uma spec dele pelo card. É da fatia 2 da [`cycle-runs`](cycle-runs.md).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhuma regra nova de vez: `cardTurn` continua sendo a fonte. Se a API passar a marcar o card pendente, o tipo do card ganha o campo. |
| `packages/sdk` | Só se o card ganhar o campo de ciclo pendente. |
| `apps/api` | Depende da forma de levar "spec num ciclo ativo" ao card: ou a página do board lê os ciclos ativos (sem mudança na API), ou a API marca o card ao criar o ciclo e desmarca ao terminar. Com a pergunta 4 respondida como "a API recusa", entra um `error.code` novo no disparo. O `/analyze` escolhe. |
| `apps/app` | `CardTurnBadge`, `CardStateBadge`, `draftStatusBadge` e os três pontos que desenham selo de rascunho; `CycleBadge` no `BoardCardItem` e no modo lista; diálogo de disparo, se a pergunta 4 pedir aviso. |
| Infra/env | Nenhuma. |

## Riscos e trade-offs

- Mais um elemento num selo que já tem ponto e texto. Em card estreito, "Rodando em <runner longo>" já trunca; o
  ícone tira mais alguns pixels do nome do runner.
- Se a página do board ler os ciclos para descobrir os pendentes, é uma consulta a mais por carregamento do board.
  Marcar o card na API evita isso, mas cria um estado que precisa ser limpo quando o ciclo para, termina ou pula o item.
- O selo de ciclo sem bloqueio não impede o disparo manual: só avisa. O item continua podendo falhar no ciclo se a
  pessoa ignorar o selo.

## Sinais de pronto

- Numa coluna com cards rodando e cards esperando resposta, dá para separar os dois grupos olhando só os ícones, em
  tema claro e escuro.
- Nos Rascunhos, "Escrevendo" tem robô e "Aguardando você" e "Spec pronta" têm pessoa.
- Com um ciclo de três specs e `concurrency: 1`, as três mostram o selo de ciclo desde a criação do ciclo, e o selo
  some de cada uma quando o item sai do ciclo.
- Disparar à mão uma spec pendente de ciclo tem o comportamento escolhido na pergunta 4, coberto por teste.

## Perguntas em aberto

1. **Ícone nos estados de espera da IA** ("Na fila", "Esperando runner", "Nova tentativa em…"), que hoje usam relógio.
   **Recomendação:** trocar o relógio pelo robô, porque é a IA que vai agir e você só espera. Afeta o primeiro item do
   corte e os "Sinais de pronto".
2. **Alcance do selo de ciclo.** **Recomendação:** todo card de ciclo ativo que ainda não começou, inclusive os de um
   ciclo que está na fila atrás de outro. Afeta o sexto item do corte, o impacto na `apps/api` e os "Sinais de pronto".
3. **Texto do selo para quem ainda não começou.** **Recomendação:** "Ciclo · na fila" para o pendente e "Ciclo" para
   o que já roda, para diferenciar o que está programado do que está rodando. Afeta o sexto item do corte e o i18n.
4. **Disparo manual de card pendente de ciclo.** **Recomendação:** o diálogo de disparo avisa que a spec está na fila
   de um ciclo e pede confirmação; a API não bloqueia. Afeta o oitavo item do corte, o impacto na `apps/api` e os
   "Riscos".
