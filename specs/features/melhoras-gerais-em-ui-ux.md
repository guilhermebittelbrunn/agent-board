---
id: melhoras-gerais-em-ui-ux
title: Lista de runners mais enxuta, com o board de cada um, e descarte das tarefas com status fora do fluxo
status: in-progress
value: médio
effort: P
audience: time
phase: 3
area: [apps/app, apps/api, packages/sdk, packages/internationalization]
depends_on: []
contends_on: ["apps/app/shared/components/runners/RunnersStatus.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx"]
feature: melhoras-gerais-em-ui-ux
updated: 2026-12-09
---

# Lista de runners mais enxuta, com o board de cada um, e descarte das tarefas com status fora do fluxo

> **Resumo**
> - **O quê:** a lista de runners da barra superior perde o texto explicativo (que só aparece quando não há runner cadastrado ou online) e a linha de versão, e ganha, abaixo do status, um selo por board em que o runner está rodando. No grupo "Status fora do fluxo" de Não prontas, cada tarefa pode ir para Descartados, uma a uma ou todas de uma vez, com o motivo já preenchido.
> - **Por quê:** quem já tem runners rodando lê a mesma explicação e um hash de versão com data ISO em toda abertura, sem saber em qual board cada um trabalha. E as tarefas com status `rejected`, `deferred` ou `superseded` ficam para sempre na coluna Tarefas, ocupando espaço sem nunca poderem andar.
> - **Status:** `in-progress` · valor médio · esforço P · time
> - **Próximo passo:** `/develop` (plano em `docs/features/melhoras-gerais-em-ui-ux/analyze/plan.md`)

## Problema

A lista de runners abre pelo botão da barra superior, e quem a abre quer saber duas coisas: se há runner livre e o que cada um está fazendo. Hoje o topo da lista repete sempre a mesma explicação ("Seus runners. Rodam as etapas que você dispara...") e cada runner traz uma linha como "Versão 4f2b49ec (main) · instalado em 2026-12-01T18:21:04.694Z", que não ajuda a decidir nada. A linha de atividade diz "Rodando <slug> · <etapa>", mas não diz de qual board, e a pessoa pode ter vários.

Na coluna Tarefas, o grupo "Status fora do fluxo" junta as specs cujo status não é nem o de pronta nem o de aprovável: specs rejeitadas, adiadas ou substituídas. O board não tem o que fazer com elas, mas elas aparecem em toda visita, e a única saída é editar o arquivo no repositório. O descarte de card já existe, só não é oferecido nessas linhas.

## O que já existe no repo

- `apps/app/shared/components/runners/RunnersStatus.tsx:250` — cabeçalho fixo da lista com `runnersCopy.title` e `runnersCopy.description`, mostrado sempre, mesmo com runners online.
- `apps/app/shared/components/runners/RunnersStatus.tsx:157` — linha de versão de cada runner (`version` ou `versionUnknown`). O aviso "Desatualizado" logo abaixo (linha 162) é outro elemento e vem com o comando para atualizar.
- `apps/app/shared/components/runners/RunnersStatus.tsx:143` — selo de status (Online/Offline) à direita do nome; `RunLink` (linha 51) monta "Rodando {slug} · {stage}" com link para o card.
- `packages/sdk/src/types/board/runner.ts:3` — `RunnerCurrentRunDTO` traz só o `boardId` de cada execução; o nome do board não vem junto. Um runner não pertence a um board: roda etapas de qualquer board da pessoa, e com mais de uma vaga pode estar em boards diferentes ao mesmo tempo.
- `packages/internationalization/translations/apps/app/shared/runners.ts:7` — textos `title`, `description`, `version` e `versionUnknown`.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList.tsx` — a lista de runners em Minhas credenciais é outra tela, sem linha de versão; fica fora desta spec.
- `.../boards/(components)/notReadyGroups.ts:29` — o grupo `status` reúne os cards de Tarefas com o bloqueio `status_blocked`, calculado em `packages/kanban-contract/src/backlogApproval.ts:44`.
- `.../boards/(components)/NotReadyCards.tsx:37` — cada linha de Não prontas tem título, motivo, selo de status e o botão Aprovar; não há ação de descarte. O componente aparece no kanban (`BoardColumns.tsx`) e na visão Lista (`BoardListView.tsx`).
- `packages/kanban-contract/src/cardDiscard.ts:71` — `cardDiscardRefusal` já aceita descartar um card da raia `tasks`. A rota `POST /boards/[id]/cards/[slug]/discard` (`apps/api/app/(routes)/boards/[id]/cards/[slug]/discard/route.ts:15`) exige o papel `trigger` e um motivo; com `discard.via` no `board.yml`, o card passa antes pela etapa de registro.
- `.../boards/(components)/CardMoveMenu.tsx:136` e `useCardDiscardDialogs.tsx` — o menu do card e o diálogo de descarte com motivo, já usados nos cards do kanban.
- `packages/kanban-contract/src/boardLanes.ts:80` — `backlogPlacement` só reposiciona cards novos, em Tarefas ou em Concluído pela própria sincronização. Um card descartado continua em Descartados na próxima sincronização, mesmo com a spec ainda no índice.
- **Lacuna:** a lista de runners não esconde o que só serve para quem ainda não configurou nada, nem mostra o board de cada execução; as linhas de "Status fora do fluxo" não oferecem descarte.

## Referências

- Pedido do card, de 2026-12-08.
- Spec que criou o descarte de card e a coluna Descartados: [`card-discard`](../../docs/features/card-discard/spec.md).

## Proposta — corte de MVP

**1. Lista de runners (barra superior)**

- [ ] O título "Seus runners" e a explicação abaixo dele só aparecem quando a pessoa não tem nenhum runner cadastrado ou nenhum está online. Com ao menos um runner online, a lista começa direto nos runners.
- [ ] A linha de versão sai de cada runner, nas duas formas ("Versão ..." e "Versão antiga, sem relatório de versão"). O aviso "Desatualizado" e o comando para atualizar continuam.
- [ ] Abaixo do selo de status, cada runner que está rodando mostra um selo com o nome do board da execução. Com execuções em mais de um board (runner com várias vagas), aparece um selo por board distinto, um abaixo do outro; duas execuções no mesmo board dão um selo só.
- [ ] Cada selo de board tem a mesma largura do selo de status; um nome mais longo é cortado com reticências e aparece inteiro na dica e no nome acessível.
- [ ] Runner parado (online sem execução, ou offline) não mostra selo de board.

**2. Tarefas com status fora do fluxo**

- [ ] Cada linha do grupo "Status fora do fluxo", no kanban e na visão Lista, tem uma ação Descartar.
- [ ] O título do grupo tem a ação "Descartar todas", que descarta de uma vez todas as tarefas do grupo com um único motivo.
- [ ] As duas ações só aparecem para quem pode disparar etapas no board (papel `trigger`).
- [ ] As duas abrem o diálogo de descarte que o menu do card já usa, com o motivo já preenchido e editável: "Status <status> fora do fluxo do board" na ação por linha; no lote, um texto que não cite um status só, já que o grupo pode misturar `rejected`, `deferred` e `superseded`. O motivo continua obrigatório: apagado o texto, o diálogo não confirma.
- [ ] O descarte segue as regras de hoje: `discard.via` respeitado e recusas da API traduzidas. No lote, uma recusa num card não desfaz os já descartados; o aviso final diz quantos foram para Descartados e quais ficaram, com o motivo de cada recusa.
- [ ] O card descartado sai de Não prontas, aparece em Descartados, continua lá nas sincronizações seguintes e pode ser reaberto como qualquer card descartado.

### Fora do corte

- Descartar a partir dos outros grupos de Não prontas (dependências, frontmatter inválido, fora do índice, entregues): o pedido cita só o status fora do fluxo. Card fora do índice já pode ser tratado pelo menu do card.
- Descarte automático pela sincronização, sem ação da pessoa.
- Mudar o arquivo da spec no repositório ao descartar (fora o que a etapa `discard.via` já faz quando configurada).
- A lista de runners em Minhas credenciais.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. As regras de descarte e de colocação na sincronização já cobrem o caso. |
| `packages/sdk` | A execução atual de cada runner passa a trazer o nome do board, além do id. |
| `apps/api` | A listagem de runners da pessoa preenche o nome do board de cada execução. O descarte em lote pode reusar a rota de hoje, card a card, ou ganhar uma rota própria; a escolha é do `/analyze` (ver riscos). |
| `apps/app` | Lista de runners da barra superior; ações Descartar (por linha) e "Descartar todas" (no título do grupo) em "Status fora do fluxo", no kanban e na visão Lista; diálogo de descarte com motivo inicial. |
| `packages/internationalization` | Saem `version` e `versionUnknown` da lista de runners; entram os rótulos das duas ações, os motivos preenchidos (por linha, com o status, e do lote), o aviso de resultado do lote e o nome acessível do selo de board. |
| Infra/env | Nenhuma. |

## Riscos e trade-offs

- O nome do board na execução vem pela API. Custa uma leitura de board por board distinto nas execuções em andamento, numa listagem que roda em polling; a lista é curta (uma execução por vaga), mas o `/analyze` deve confirmar que a leitura não se repete a cada poll sem necessidade.
- Esconder a explicação quando há runner online tira o texto de quem chega a um board novo já com runner rodando. A explicação continua em Minhas credenciais.
- Num board com `discard.via`, cada descarte dispara a etapa de registro, que custa uma execução de agente para uma spec que já está rejeitada no arquivo. É o comportamento atual do menu do card, mas o "Descartar todas" multiplica o custo pelo tamanho do grupo. O diálogo do lote deve dizer, nesse caso, quantas execuções vai disparar.
- Descartar o lote card a card pela rota de hoje é o caminho mais curto, mas uma falha no meio deixa o grupo dividido; uma rota própria permitiria uma resposta única. Em qualquer dos dois, o resultado parcial precisa chegar à pessoa (item 2 da proposta).
- Descartar não muda o status no arquivo: se alguém voltar a spec para `proposed` no repositório, o card continua em Descartados até ser reaberto.

## Sinais de pronto

- Com um runner online e parado, a lista abre direto no runner, sem título nem explicação, sem linha de versão e sem selo de board.
- Sem runner cadastrado, ou com todos offline, o título e a explicação aparecem como hoje.
- Com um runner rodando uma etapa, o selo abaixo de Online mostra o nome do board, do mesmo tamanho do selo de status; um nome longo aparece cortado e inteiro ao passar o ponteiro.
- Com um runner de duas vagas rodando etapas em dois boards, aparecem dois selos, um por board; rodando duas etapas no mesmo board, aparece um.
- Num board com uma spec `rejected` no índice, a linha dela em "Status fora do fluxo" tem Descartar; o diálogo abre com "Status rejected fora do fluxo do board" no motivo. Depois de confirmar, ela some de Não prontas, aparece em Descartados e continua lá depois de Sincronizar.
- Com três specs no grupo, "Descartar todas" leva as três para Descartados com o mesmo motivo, e o grupo some de Não prontas.
- Quem só lê o board não vê nenhuma das duas ações, e a API recusa o descarte se chamada direto.

## Decisões tomadas sem você

- **O aviso "Desatualizado" fica.** O pedido manda tirar a linha de versão; o aviso é outra linha e traz o comando para atualizar, o que a pessoa precisa fazer.
- **A lista de runners em Minhas credenciais não muda.** O texto e a linha de versão citados no pedido são os da lista da barra superior.
- **As ações usam o diálogo e as regras de descarte que já existem**, com o mesmo papel exigido (`trigger`), em vez de um caminho novo só para essas linhas.
- **O nome do board vem pela API, junto da execução.** O app não precisa buscar a lista de boards só para montar o selo na barra superior.

## Decisões da rodada de perguntas (2026-12-08)

1. **Descarte por linha e em lote.** Cada linha tem Descartar, e o título do grupo tem "Descartar todas", com um único motivo.
2. **Motivo preenchido e editável.** O diálogo abre com o motivo pronto; a pessoa pode mudar o texto antes de confirmar.
3. **Selo de board.** Runner parado não mostra selo; runner com execuções em mais de um board mostra um selo por board distinto.

## Perguntas em aberto

Nenhuma.
