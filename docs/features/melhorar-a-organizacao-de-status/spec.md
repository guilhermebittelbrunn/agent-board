---
id: melhorar-a-organizacao-de-status
title: Status traduzidos, specs entregues em Concluído e modo lista no board
status: done
value: médio
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["apps/api/(shared)/lib/card-sync.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx"]
feature: melhorar-a-organizacao-de-status
updated: 2026-12-01
---

# Status traduzidos, specs entregues em Concluído e modo lista no board

> **Resumo**
> - **O quê:** o board mostra o status de cada spec traduzido e com cor própria, põe em Concluído a spec que o repositório já marca como entregue e ganha um modo lista, alternativo ao kanban, que o navegador lembra.
> - **Por quê:** hoje o status aparece cru (`done`, `deferred`), uma spec entregue fica perdida em "Não prontas" e, com muitas colunas, o kanban obriga a rolar de lado para ver o board inteiro.
> - **Status:** `done` · valor médio · esforço M · time · entregue pela PR #17 (merge em 2026-11-29), com o agrupamento de "Não prontas" por motivo aceito em 2026-12-01; arquivada pela auditoria de 2026-12-01
> - **Próximo passo:** nenhum; spec arquivada junto da feature

## Problema

Quem abre o board vê o status da spec como o texto do frontmatter, em fonte monoespaçada e sempre com a
mesma cor cinza. `proposed`, `deferred` e `done` têm a mesma cara, e a pessoa precisa conhecer o
vocabulário do `specs/README.md` para entender o que cada um quer dizer.

Spec com status `done` no repositório vira card não pronto e cai em "Não prontas", ao lado das propostas e
das adiadas. Isso acontece com repositório importado que mantém as specs entregues no índice (o fluxo do
agent-board arquiva a spec entregue e tira ela do índice, mas o board não pode contar com isso). A pessoa
lê "Não prontas" e acha que há trabalho pendente onde não há.

O kanban põe as colunas lado a lado. Com Rascunhos, Tarefas, as etapas do `board.yml` e Concluído, a tela
não cabe no notebook e é preciso rolar de lado para achar um card. Não existe outra forma de ver o board.

## O que já existe no repo

- `packages/kanban-contract/src/boardConfig.ts:116` — o bloco `backlog` do `board.yml` só conhece o
  `readyStatus` (padrão `approved`). Não há status de entregue.
- `packages/kanban-contract/src/boardLanes.ts:46` (`isCardReady`) — pronto é só `status === readyStatus`;
  qualquer outro status, `done` inclusive, deixa o card não pronto.
- `apps/api/(shared)/lib/card-sync.ts:225` (`syncedFields`) e `:262` — a sincronização cria todo card novo
  na raia `tasks`, e o status do arquivo não muda a raia.
- `apps/app/.../boards/(components)/groupCardsByColumn.ts:101` — "Não prontas" é todo card em `tasks` com
  `ready: false`. Concluído só recebe card com `lane === "done"`.
- `apps/app/.../boards/(components)/NotReadyCards.tsx:74` e
  `apps/app/.../boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx:142` — o status da spec aparece cru,
  sem tradução e sem cor por status.
- `apps/app/.../boards/(components)/CardStateBadge.tsx` e `draftCardStatus.ts` — o estado de execução do
  card (Parado, Na fila, Rodando…) e o status do rascunho já são traduzidos, com variante de `Badge` por
  valor. É o padrão a seguir para o status da spec.
- `apps/app/.../boards/(components)/BoardColumns.tsx:251` — as colunas ficam em linha a partir de `md`, com
  rolagem horizontal. Abaixo de `md` já empilham, mas não há escolha de modo.
- `apps/app/.../boards/(components)/CardMoveMenu.tsx` — mover e reordenar card sem arrastar já existe,
  pelo menu do card. Serve de ação no modo lista.
- `apps/app/shared/lib/themePreference.ts` — padrão de preferência guardada no navegador (`localStorage`).
- `docs/features/backlog-approval/spec.md` — planeja um "status de entregue (padrão `done`)" no bloco
  `backlog` e recomenda mostrar as entregues num grupo recolhido. Esta spec entrega esse status antes.
- **Lacuna:** status de spec traduzido e colorido, spec entregue em Concluído, "Não prontas" organizada por
  status e um modo lista com a escolha salva.

## Referências

- Contrato do frontmatter e os status de spec: [`specs/README.md`](../../../specs/README.md#frontmatter).
- Cards a partir do backlog: [`docs/features/card-backlog/spec.md`](../../features/card-backlog/spec.md).
- Referência visual do board: [`docs/design/README.md`](../../design/README.md) e
  [`docs/board/SCREENS.md`](../../board/SCREENS.md).
- Preferência de tema guardada no navegador: [`docs/features/theme-toggle/spec.md`](../../features/theme-toggle/spec.md).

## Proposta — corte de MVP

### Status traduzidos e visuais

- [ ] Os status de spec conhecidos têm rótulo em português e um tom de cor próprio, com contraste AA nos
      temas claro e escuro: `proposed` Proposta, `approved` Aprovada, `in-progress` Em andamento, `done`
      Concluída, `deferred` Adiada, `rejected` Rejeitada, `superseded` Substituída.
- [ ] Status fora dessa lista aparece com o texto do arquivo e o tom neutro, para não esconder um status
      que o repositório inventou.
- [ ] O mesmo selo aparece em "Não prontas", na página do card e no modo lista.

### Spec entregue vai para Concluído

- [ ] O bloco `backlog` do `board.yml` ganha o status de entregue, com padrão `done`.
- [ ] A sincronização põe em Concluído o card cuja spec tem o status de entregue, tanto o card novo quanto
      o que ainda está em Tarefas. Card numa coluna de etapa fica onde está: quem move card em etapa é o
      orquestrador.
- [ ] Só o status de entregue leva a Concluído. `rejected` e `superseded` continuam em "Não prontas", no
      grupo "Status fora do fluxo".
- [ ] O card que entrou em Concluído pela sincronização mostra que veio do repositório, sem etapa nem
      execução, e não tem botão de rodar.
- [ ] "Não prontas" deixa de listar spec entregue.

### "Não prontas" organizada por motivo

- [ ] A lista agrupa os cards pelo motivo de não estarem prontos, na ordem: aguardando aprovação, dependência,
      frontmatter inválido, status fora do fluxo, spec removida e entregues, com o rótulo traduzido e a contagem
      de cada grupo. Cada card mostra o selo do seu status.

### Modo lista

- [ ] Um controle no topo do board alterna entre Kanban e Lista.
- [ ] No modo lista, cada coluna do board vira uma seção empilhada de cima para baixo, na mesma ordem do
      kanban (Rascunhos, Tarefas, etapas do `board.yml`, Concluído), com título e contagem. Cada card é
      uma linha com título, status da spec, estado de execução e o menu do card.
- [ ] Cada seção pode ser recolhida e expandida pelo título. Concluído começa recolhida; as outras,
      abertas. A seção recolhida continua mostrando título e contagem.
- [ ] Mover, reordenar e disparar etapa no modo lista usam o menu do card que já existe; não há arrastar.
- [ ] A escolha fica salva no navegador e vale na próxima visita, para todos os boards abertos naquele
      navegador. Sem escolha salva, o board abre em Kanban.

### Fora do corte

- Filtro e busca no modo lista: o board pessoal tem dezenas de cards, não centenas.
- Guardar a escolha de modo na conta, para valer em outro navegador: o pedido é salvar no navegador.
- Escolha de modo diferente por board.
- Lembrar quais seções da lista a pessoa recolheu: o estado inicial é sempre o mesmo.
- Status configurável por board além do pronto e do entregue (rótulos e cores próprios por repositório).
- Aprovar spec pelo painel e mostrar o bloqueio de cada card: é a [`backlog-approval`](../../features/backlog-approval/spec.md).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Status de entregue no bloco `backlog` (padrão `done`); regra que diz em que raia um card do backlog entra conforme o status; lista dos status de spec conhecidos e da ordem dos grupos |
| `packages/sdk` | Nenhum DTO novo; o `CardDTO` já traz `spec.status` e `lane` |
| `apps/api` | A sincronização põe em Concluído o card com spec entregue que está em Tarefas ou é novo |
| `apps/app` | Selo de status da spec; "Não prontas" agrupada por motivo; alternância Kanban/Lista com a escolha salva no navegador; modo lista |
| `packages/internationalization` | Rótulos dos status, dos grupos, do controle de modo e das seções da lista |
| `kit/` | `board.yml` do kit com o status de entregue comentado |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Repositório com muitas specs entregues no índice enche a coluna Concluído. No modo lista ela já começa
  recolhida; no kanban, a coluna pode precisar de corte por quantidade.
- A `backlog-approval` também planeja o status de entregue e um grupo de entregues em "Não prontas". Quem
  for analisada depois deve reaproveitar o campo desta spec e tirar o grupo de entregues do próprio corte,
  porque elas passam a ficar em Concluído.
- Se o status de uma spec em Concluído voltar a não entregue no repositório, a sincronização precisa de uma
  regra (devolver para Tarefas ou deixar onde está). A recomendação é devolver só o card que entrou em
  Concluído pela sincronização, nunca o que chegou lá pelo pipeline.
- Ler a escolha do `localStorage` só no cliente pode piscar o kanban antes da lista no primeiro paint. O
  `/analyze` decide se a escolha também vai para um cookie, como o tema faz.

## Sinais de pronto

- Num repositório com spec `done` no índice, depois de sincronizar, o card aparece em Concluído e não em
  "Não prontas".
- "Não prontas" mostra os grupos por motivo com rótulo em português, e cada card traz o selo do status com a
  cor própria; nenhum status aparece em fonte monoespaçada crua.
- Escolher Lista, recarregar a página e abrir outro board mantém o modo lista.
- No modo lista, as seções aparecem na ordem das colunas do kanban, Concluído aparece recolhida, e mover
  um card de Tarefas para a primeira etapa pelo menu dispara a etapa.
- Um card em Review cuja spec passa a `done` no repositório continua em Review depois de sincronizar.

## Perguntas em aberto

Nenhuma. Respondidas em 2026-11-28:

- Card numa coluna de etapa cuja spec vira entregue no repositório fica onde está; só card novo ou em
  Tarefas vai para Concluído.
- A escolha entre Kanban e Lista vale para todos os boards do navegador.
- As seções do modo lista são recolhíveis, e Concluído começa recolhida.
- `rejected` e `superseded` ficam em "Não prontas". Em 2026-12-01 o usuário aceitou o agrupamento por motivo, e
  os dois ficam no grupo "Status fora do fluxo".

## Nota de entrega

Arquivada pela auditoria completa de 2026-12-01. A feature passou por analyze, develop, review e test e entrou em
`main` pela PR #17 (merge `1bc952b`, 2026-11-29). O arquivamento esperou a decisão sobre "Não prontas", tomada pelo
usuário em 2026-12-01.

Conferido no código:

- Selo com rótulo e tom por status, tom neutro para status desconhecido: `SpecStatusBadge.tsx` (tokens
  `spec-*`, `isKnownSpecStatus` de `packages/kanban-contract/src/specStatus.ts:13`), usado em `NotReadyCards.tsx`,
  `CardDetailClient.tsx` e `BoardListView.tsx`.
- `deliveredStatus` no bloco `backlog` (`packages/kanban-contract/src/boardConfig.ts:133`) e comentado no
  `kit/.kanban/board.yml`.
- Sync põe em Concluído o card novo ou em Tarefas com spec entregue e devolve só o que ela mesma levou:
  `backlogPlacement` (`packages/kanban-contract/src/boardLanes.ts`) e `apps/api/(shared)/lib/card-sync.ts` com
  `doneBySync`.
- Card em Concluído pela sincronização com o selo próprio e sem controle de execução: `BoardCardItem.tsx`.
- Modo lista com seções recolhíveis, Concluído recolhida e menu do card: `BoardListView.tsx`,
  `BoardViewToggle.tsx`; escolha num cookie lido no servidor (`apps/app/shared/lib/boardViewPreference.ts`).
- "Não prontas" agrupada por motivo: `notReadyGroups.ts:4-11`.

Deriva aceita pelo usuário em 2026-12-01:

- O corte original pedia "Não prontas" agrupada por status, na ordem do ciclo de vida. A PR #17 entregou isso
  (`groupNotReadyByStatus`), mas o merge `14ddce0`, de `main` na branch da `backlog-approval`, trocou pelo
  agrupamento por motivo daquela spec. O usuário ficou com o agrupamento por motivo, e o corte acima foi reescrito
  para ele. `rejected` e `superseded` caem juntos no grupo "Status fora do fluxo", com `deferred` e `in-progress`.
- O grupo "Entregues" de "Não prontas" segue o `doneStatus`, e a ida para Concluído segue o `deliveredStatus`.
  Com os padrões, o sync leva a spec entregue para Concluído e o grupo quase nunca aparece. O usuário decidiu que
  fica `deliveredStatus`, com `doneStatus` aceito como sinônimo por um tempo; juntar os dois é tarefa direta (A24
  do `specs/reference/AUDIT.md`).
- A escolha de modo fica num cookie lido no servidor, não no `localStorage`: mesmo efeito, sem piscar no primeiro
  paint.

## Nota de andamento (2026-11-29, histórico)

A feature `melhorar-a-organizacao-de-status` passou por analyze, develop, review e test e entrou em `main` pela PR
#17 (merge `1bc952b`, 2026-11-29). O `/spec --sync` de 2026-11-29 não arquivou a spec: dois itens do corte não
estão mais no código de `main`.

Conferido no código:

- Selo com rótulo e tom por status, tom neutro para status desconhecido: `SpecStatusBadge.tsx` (tokens
  `spec-*`, `isKnownSpecStatus` de `packages/kanban-contract/src/specStatus.ts:13`), usado em `NotReadyCards.tsx`,
  `CardDetailClient.tsx` e `BoardListView.tsx`.
- `deliveredStatus` no bloco `backlog` (`packages/kanban-contract/src/boardConfig.ts:119`) e comentado no
  `kit/.kanban/board.yml:19`.
- Sync põe em Concluído o card novo ou em Tarefas com spec entregue e devolve só o que ela mesma levou:
  `backlogPlacement` (`packages/kanban-contract/src/boardLanes.ts:74`) e `card-sync.ts:511-560` com `doneBySync`.
- Card em Concluído pela sincronização com o selo próprio e sem controle de execução: `BoardCardItem.tsx:107-119`.
- Modo lista com seções recolhíveis, Concluído recolhida e menu do card: `BoardListView.tsx:175`,
  `BoardViewToggle.tsx`; escolha num cookie lido no servidor (`apps/app/shared/lib/boardViewPreference.ts:7-12`).

O que não está no código:

- "A lista agrupa os cards por status, na ordem do ciclo de vida". A PR #17 entregou `groupNotReadyByStatus`.
  O merge de `main` na branch da `backlog-approval` (`14ddce0`) substituiu essa função pelo agrupamento por motivo
  daquela spec (`notReadyGroups.ts:4-11`: aguardando aprovação, dependência, frontmatter, status, spec removida,
  entregues). Nenhum chamador de `groupNotReadyByStatus` sobrou.
- "`rejected` e `superseded` continuam em Não prontas, no grupo de cada um". Hoje os dois caem juntos no grupo
  "Status fora do fluxo", com `deferred` e `in-progress`.

As duas specs pediam coisas diferentes para a mesma lista, e a resolução do conflito ficou com a da
`backlog-approval` sem registro de decisão. Ver A25 no `specs/reference/AUDIT.md`.

