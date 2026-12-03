---
id: board-activity-log
title: Registro de quem fez o quê no board
status: done
value: médio
effort: M
audience: confianca
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [packages/kanban-contract/src/cardEvent.ts]
feature: board-activity-log
updated: 2026-12-03
---

# Registro de quem fez o quê no board

> **Resumo**
> - **O quê:** as ações de pessoas que mudam o rumo de um card (mover, disparar, parar, rodar de novo, aprovar ou descartar spec) entram na timeline do card com autor e hora, e as que mudam o board (configuração de etapa e fluxo, membros e papéis, credenciais, recarga do `board.yml`) entram numa página de atividade do board.
> - **Por quê:** com operadores disparando com a própria credencial, o board já gasta assinatura de mais de uma pessoa, e hoje não dá para saber quem moveu um card, quem mudou o limite de WIP ou quem tirou um membro.
> - **Status:** `done` em 2026-12-03 · valor médio · esforço M · confianca. Entregue pela PR #37 (merge `72a12ba`, 2026-12-02).
> - **Próximo passo:** nenhum nesta spec. Antes de valer em produção: publicar o índice `boardActivity` e ligar o TTL das duas coleções (`docs/PRE-PRODUCTION.md`). Com ela entregue, a `flow-metrics` perde o motivo do adiamento.

## Problema

A fase 2 trouxe convites com papel `operator` e disparo pela credencial de cada membro. A partir daí, uma etapa
disparada por engano ou uma mudança de configuração custa a outra pessoa. O card guarda só o último
`movedByUserId`; a run guarda `triggeredBy` e `stoppedBy`, mas a tela não mostra; mudar configuração, membros ou
credenciais não deixa rastro nenhum. A única ação humana que aparece na timeline é o merge e o fechamento da PR.

O core tinha uma trilha de auditoria, e ela saiu no fork por ser de produto para cliente. O que falta aqui é
menor: um registro para as poucas pessoas de um board pessoal saberem o que mudou.

## O que já existe no repo

- `apps/api/app/(routes)/boards/[id]/cards/[slug]/move/route.ts:58`: grava `movedByUserId`, sobrescrito a cada
  movimento.
- `packages/kanban-contract/src/cardEvent.ts`: tipos de evento `update`, `question`, `answer`, `artifact`,
  `report` e `comment`; nenhum para ação humana sobre o card.
- `apps/api/(shared)/lib/pull-request/pull-request-events.ts:15-42`: merge e fechamento de PR viram evento com o
  login, com autor "board".
- Rotas sem rastro: `flow-settings`, `stage-settings`, `discovery-settings`, `reload`, `members/[memberId]`,
  `credentials/scheduled-tasks/[stageKey]`, `spec/approve`, `spec/discard`, `stop`.
- [`DECISIONS.md`](../../board/DECISIONS.md#decisões-tomadas): "trilha de auditoria" está entre o que saiu do
  core; o roadmap põe "auditoria com tela própria" na fase 4.
- **Lacuna:** evento de ação humana no card e registro de mudanças no board.

## Referências

- [`ROADMAP.md`](../../board/ROADMAP.md): fase 2 com convites e papel `operator`; fase 4 com auditoria
  completa. Esta spec é a parte mínima que a fase 2 já pede, não a tela de auditoria da fase 4.
- [`ACCESS.md`](../../board/ACCESS.md): papéis e capacidades.
- [About the audit log for your organization](https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/reviewing-the-audit-log-for-your-organization)
  (GitHub Docs, coletado em 2026-12-01): o registro "includes details such as who performed the action, what the action was, and when it was performed". Usado só como
  referência de quais campos uma linha precisa; o escopo aqui é menor.

## Proposta — corte de MVP

- [ ] A timeline do card mostra, com autor e hora, quem moveu, disparou, parou, rodou de novo, aprovou ou
  descartou a spec. O tipo do evento novo fica no `@repo/kanban-contract`.
- [ ] Uma página Atividade no board lista as mudanças de configuração, membros, credenciais (sem o valor do
  segredo) e recargas do `board.yml`, da mais recente para a mais antiga, paginada.
- [ ] A página é visível para `maintainer` ou acima; a timeline do card segue as regras de leitura que já
  existem.
- [ ] Os registros têm prazo de expiração, como as notificações.

### Fora do corte

- Exportação, filtros por pessoa e retenção configurável: tela de auditoria da fase 4.
- Registrar as ações dos agentes, que já aparecem na timeline por `post_update` e `complete_stage`.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo de evento de ação humana no card; tipos de mudança do board |
| `packages/sdk` | Listar a atividade de um board |
| `apps/api` | Gravação nas rotas listadas acima; rota de leitura com `requireBoardApi` (`manageMembers`) |
| `apps/app` | Eventos novos na timeline; página Atividade |
| Infra/env | Índice por board e data; política de TTL |

## Riscos e trade-offs

- Uma escrita a mais em cada ação humana. Ações humanas são poucas perto do polling, então o custo é baixo.
- Registrar o diff da configuração pode expor o que não deveria: o registro guarda quais campos mudaram e os
  valores de configuração, nunca o conteúdo de credencial.

## Sinais de pronto

- Mover um card e depois mudar o limite de WIP deixa um evento no card e uma linha na Atividade, cada um com o
  nome de quem fez.

## Perguntas em aberto

- Por quanto tempo guardar? — **recomendação:** 180 dias, o bastante para a medição dos gates da `flow-metrics`.
- Quem vê a página Atividade? — **recomendação:** `maintainer` ou acima, quem já pode mexer em membros.

## Entrega

Conferida em 2026-12-03 pelo `/spec --sync` completo, depois do merge da PR #37 (`72a12ba`). Os quatro itens do corte
estão no código:

- Ações de pessoas na linha do tempo do card: tipo `action` e `CARD_ACTIONS` em `packages/kanban-contract/src/cardEvent.ts:13`
  e `:17-26`, gravados por `apps/api/(shared)/lib/activity-log.ts:27-49` nas rotas de mover (`move/route.ts:64`), disparar,
  rodar de novo e aprovar etapa (`runs/route.ts:56-58`), parar (`stop/route.ts:22`), aprovar spec (`spec/approve/route.ts:58`)
  e descartar spec (`spec/discard/route.ts:41`). A tela mostra autor e hora em `CardEventItem.tsx:83-106`.
- Página Atividade com configuração, membros, credenciais e recarga do `board.yml`, mais nova primeiro e paginada:
  dez tipos em `boardActivity.ts:18-29`, rota `apps/api/app/(routes)/boards/[id]/activity/route.ts:8-43`, índice em
  `firestore.indexes.json:60` e página com "carregar mais" em `BoardActivityClient.tsx:95-114`. A credencial entra só com
  o `stageKey`, sem o segredo.
- Página só para `maintainer` ou acima: `requireBoardApi("manageMembers")` na rota e aba condicionada em
  `activityLinkFor.ts:9`.
- Expiração em 180 dias: `boardActivity.ts:11`, `expiresAt` gravado em `board-activity.repository.ts:47` e
  `card-event.repository.ts:216`, TTL declarado em `firestore.indexes.json:88-97`.

O `/test` passou com 1155 testes no app, 1790 na API, 419 no contrato e 180 no emulador, com o app percorrido em claro,
escuro e 390 px com quatro papéis. Ficaram 🔒 o índice e o TTL reais em produção, o descarte de spec e a recarga com
mudança no `board.yml` vistos no app, e as linhas de membro e de configuração de fluxo e descoberta na Atividade. 🟡:
um card aberto em outra aba só atualiza a linha do tempo enquanto há run ativa, e "disparou a etapa" aparece depois da
atualização do executor.

Desvios, todos aceitos no `/review`:

- Acima do pedido: "aprovou a etapa" como ação do card e o convite de membro (`members/route.ts:61`) na Atividade.
- Aprovar spec vai só para a linha do tempo do card; descartar vai para o card e para a Atividade.
- No `cardEvent`, só os eventos de ação ganham `expiresAt`; comentários, perguntas e relatórios não expiram.
- Falha ao gravar o registro não derruba a ação, e o `detail` é validado antes de gravar, o que descarta campo a mais.
- A afirmação de "O que já existe no repo" de que o `cardEvent` não tem tipo para ação humana descreve o código antes
  da entrega.
