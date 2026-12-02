---
id: board-activity-log
title: Registro de quem fez o quê no board
status: in-progress
value: médio
effort: M
audience: confianca
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [packages/kanban-contract/src/cardEvent.ts]
feature: board-activity-log
updated: 2026-12-02
---

# Registro de quem fez o quê no board

> **Resumo**
> - **O quê:** as ações de pessoas que mudam o rumo de um card (mover, disparar, parar, rodar de novo, aprovar ou descartar spec) entram na timeline do card com autor e hora, e as que mudam o board (configuração de etapa e fluxo, membros e papéis, credenciais, recarga do `board.yml`) entram numa página de atividade do board.
> - **Por quê:** com operadores disparando com a própria credencial, o board já gasta assinatura de mais de uma pessoa, e hoje não dá para saber quem moveu um card, quem mudou o limite de WIP ou quem tirou um membro.
> - **Status:** `in-progress` · valor médio · esforço M · confianca
> - **Próximo passo:** `/develop` da feature `board-activity-log`, plano em `docs/features/board-activity-log/analyze/plan.md`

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
- [`DECISIONS.md`](../../docs/board/DECISIONS.md#decisões-tomadas): "trilha de auditoria" está entre o que saiu do
  core; o roadmap põe "auditoria com tela própria" na fase 4.
- **Lacuna:** evento de ação humana no card e registro de mudanças no board.

## Referências

- [`ROADMAP.md`](../../docs/board/ROADMAP.md): fase 2 com convites e papel `operator`; fase 4 com auditoria
  completa. Esta spec é a parte mínima que a fase 2 já pede, não a tela de auditoria da fase 4.
- [`ACCESS.md`](../../docs/board/ACCESS.md): papéis e capacidades.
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
