---
id: melhorar-os-elementos-visuais-no
title: Ícone de quem age no selo de status e selo de ciclo nos cards pendentes
status: done
value: médio
effort: M
audience: time
phase: 2
area: [apps/app, packages/internationalization, apps/api]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTurnBadge.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/draftCardStatus.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx"]
feature: melhorar-os-elementos-visuais-no
updated: 2026-12-09
---

# Ícone de quem age no selo de status e selo de ciclo nos cards pendentes

> **Resumo**
> - **O quê:** o selo de status de cada card ganha um ícone de robô quando a vez é da IA ("Escrevendo", "Rodando em…", "Na fila") e um ícone de pessoa quando a vez é sua ("Sua vez", "Aguardando você", "Spec pronta"). Cards de um ciclo ativo que ainda não começaram mostram o selo "Ciclo · na fila", e disparar um deles à mão pede confirmação.
> - **Por quê:** hoje a pessoa separa "o que eu preciso fazer" de "o que eu estou esperando" lendo o texto e a cor de cada selo. E o card que está na fila de um ciclo parece um card solto em Tarefas, então dá para dispará-lo à mão e derrubar o item no ciclo.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** nenhum. Entregue pela PR #39, mergeada em `main` em 2026-12-03; a conferência está na seção "Entrega".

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
- `packages/kanban-contract/src/cycle.ts:8` — o ciclo está ativo em `queued` ou `running`; cada item tem estado
  próprio, e `pending` é o item que ainda não começou.
- `apps/app/.../boards/(components)/useStageRunDialogs.tsx:26` — todo disparo de etapa, pelo board ou pelo detalhe
  do card, já passa por uma confirmação (`TriggerStageDialog`). O aviso de ciclo entra nesse diálogo.
- **Lacuna:** nenhum selo diz de quem é a vez por forma, só por cor e texto. O card pendente de um ciclo não tem
  marca nenhuma (achado A16 do [`AUDIT.md`](../../../specs/reference/AUDIT.md#achados-e-pendências) e tarefa direta 3 do
  [`BACKLOG.md`](../../../specs/BACKLOG.md#tarefas-diretas)). Esta spec absorve os dois.

## Referências

- Achado A16 do `/test` da `cycle-runs`, em [`specs/reference/AUDIT.md`](../../../specs/reference/AUDIT.md#achados-e-pendências).
- Estados e transições do card: [`docs/board/README.md`](../../board/README.md) e `packages/kanban-contract/src/run.ts`.
- Referência visual do board: [`docs/design/README.md`](../../design/README.md).
- WCAG 2.2, critério 1.4.1 (uso da cor): https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html, consultado
  em 2026-12-02. A cor não pode ser o único meio de passar uma informação; o ícone resolve isso para o selo.

## Proposta — corte de MVP

- [x] O selo de status mostra um ícone de robô quando a vez é da IA: "Rodando" / "Rodando em <runner>" no board e
  "Escrevendo" nos Rascunhos. Os estados de espera da IA ("Na fila", "Esperando runner", "Nova tentativa em…")
  trocam o relógio pelo robô: é a IA que vai agir, e você só espera.
- [x] O selo de status mostra um ícone de pessoa quando a vez é sua: "Sua vez" e "Falhou" no board, "Aguardando
  você", "Spec pronta" e "Falhou" nos Rascunhos.
- [x] "Parado" (ninguém tem a vez) e os selos de Concluído continuam sem ícone.
- [x] O ícone aparece em todo lugar que desenha o selo de status: colunas, modo lista, detalhe do card, detalhe do
  rascunho e tabela de progresso do ciclo. Cor, ponto e texto atuais ficam como estão.
- [x] O ícone é decorativo para leitor de tela (`aria-hidden`); o texto do selo já diz o estado.
- [x] Todo card cujo item está `pending` num ciclo ativo (`queued` ou `running`) mostra o selo "Ciclo · na fila",
  inclusive quando o ciclo inteiro está na fila atrás de outro. O card que o ciclo já está rodando continua com o
  selo "Ciclo" de hoje.
- [x] O selo de ciclo leva à página do ciclo (`/boards/<id>/cycles/<cycleId>`), nos dois textos.
- [x] O selo "Ciclo · na fila" some quando o item deixa de estar pendente: começou, foi pulado ou o ciclo parou ou
  terminou.
- [x] Disparar à mão um card que está na fila de um ciclo mostra, no diálogo de confirmação do disparo, um aviso de
  que a spec está na fila daquele ciclo e que rodar agora a tira do fluxo dele. A pessoa pode confirmar mesmo
  assim; a API não bloqueia o disparo.
- [x] Textos novos no dicionário pt-br.

### Fora do corte

- Filtro "só o que é minha vez" no board. O ícone resolve a leitura visual; filtrar é outra funcionalidade.
- Mudar as cores dos selos ou a faixa lateral amarela/vermelha dos cards. Já existem e continuam iguais.
- Reordenar a fila de um ciclo ou tirar uma spec dele pelo card. Nenhuma spec cobre ainda; a [`cycle-controls`](../../features/cycle-controls/spec.md) registra o pedido fora do corte.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhuma regra nova de vez: `cardTurn` continua sendo a fonte. Se a API passar a marcar o card pendente, o tipo do card ganha o campo. |
| `packages/sdk` | Só se o card ganhar o campo de ciclo pendente. |
| `apps/api` | Depende da forma de levar "spec pendente num ciclo ativo" ao card: ou a página do board lê os ciclos ativos (sem mudança na API), ou a API marca o card ao criar o ciclo e desmarca quando o item sai de `pending`. O `/analyze` escolhe. Nenhum `error.code` novo: o disparo manual não é bloqueado. |
| `apps/app` | `CardTurnBadge`, `CardStateBadge`, `draftStatusBadge` e os três pontos que desenham selo de rascunho; `CycleBadge` no `BoardCardItem` e no modo lista; aviso no `TriggerStageDialog`. |
| Infra/env | Nenhuma. |

## Riscos e trade-offs

- Mais um elemento num selo que já tem ponto e texto. Em card estreito, "Rodando em <runner longo>" já trunca; o
  ícone tira mais alguns pixels do nome do runner.
- Se a página do board ler os ciclos para descobrir os pendentes, é uma consulta a mais por carregamento do board.
  Marcar o card na API evita isso, mas cria um estado que precisa ser limpo quando o ciclo para, termina ou pula o item.
- O disparo manual não é bloqueado, só avisado. Se a pessoa confirmar, o item ainda pode falhar no ciclo
  (`CARD_RUN_ACTIVE`) ou rodar a primeira etapa de novo. A escolha foi deixar a decisão com quem dispara; tirar a
  spec do ciclo pelo card fica para depois (ver "Fora do corte" da [`cycle-controls`](../../features/cycle-controls/spec.md)).

## Sinais de pronto

- Numa coluna com cards rodando e cards esperando resposta, dá para separar os dois grupos olhando só os ícones, em
  tema claro e escuro.
- Nos Rascunhos, "Escrevendo" tem robô e "Aguardando você" e "Spec pronta" têm pessoa.
- Nos estados de espera da IA ("Na fila", "Esperando runner", "Nova tentativa em…"), o relógio deu lugar ao robô.
- Com um ciclo de três specs e `concurrency: 1`, a primeira mostra "Ciclo" e as outras duas "Ciclo · na fila" desde a
  criação do ciclo. Cada uma troca para "Ciclo" quando começa, e o selo de pendente some se o item for pulado ou o
  ciclo parar.
- Um segundo ciclo criado enquanto o primeiro roda também marca as specs dele com "Ciclo · na fila".
- Disparar à mão uma spec pendente de ciclo mostra o aviso no diálogo de confirmação, e confirmar dispara a etapa
  normalmente. Coberto por teste.

## Decisões

Respondidas no card em 2026-12-02:

1. **Ícone nos estados de espera da IA:** robô no lugar do relógio.
2. **Alcance do selo de ciclo:** todo card pendente de um ciclo ativo, inclusive de ciclo que está na fila atrás de
   outro.
3. **Texto do selo:** "Ciclo · na fila" para o que ainda não começou e "Ciclo" para o que já roda.
4. **Disparo manual de card pendente de ciclo:** o diálogo de disparo avisa e pede confirmação; a API não bloqueia.

## Perguntas em aberto

Nenhuma.

## Entrega

Entregue pela PR #39 (`feat/melhorar-os-elementos-visuais-no`), mergeada em `main` em 2026-12-03 sem o fechamento na
branch. A auditoria de 2026-12-09 conferiu os dez itens do corte no código de `main` (`498c2332`); a evidência está na
seção "Entregues" do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). O `/test` passou com 1167 testes do
app e conferiu os selos no navegador em claro, escuro e 375 px. Ficaram sem medição o papel `viewer`, a falha do
`GET /cycles`, o selo de limite de uso e o selo do rascunho no navegador.

O que mudou depois, por features posteriores, sem desfazer o corte:

- "Board pausado" usa um ícone de pausa (`board-dispatch-pause`), e "PR aberta" usa o ícone de PR.
- O selo de ciclo ganhou o estado "Ciclo pausado" (`cycle-controls`).
- A célula "Concluído" da tabela de progresso do ciclo mostra um ícone de visto, que não indica de quem é a vez.
