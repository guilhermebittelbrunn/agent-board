---
id: melhorar-a-organizacao-de-status
title: Status traduzidos, specs entregues em Concluído e modo lista no board
status: proposed
value: médio
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["apps/api/(shared)/lib/card-sync.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx"]
feature: null
updated: 2026-11-28
---

# Status traduzidos, specs entregues em Concluído e modo lista no board

> **Resumo**
> - **O quê:** o board mostra o status de cada spec traduzido e com cor própria, põe em Concluído a spec que o repositório já marca como entregue e ganha um modo lista, alternativo ao kanban, que o navegador lembra.
> - **Por quê:** hoje o status aparece cru (`done`, `deferred`), uma spec entregue fica perdida em "Não prontas" e, com muitas colunas, o kanban obriga a rolar de lado para ver o board inteiro.
> - **Status:** `proposed` · valor médio · esforço M · time
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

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
- `specs/features/backlog-approval.md` — planeja um "status de entregue (padrão `done`)" no bloco
  `backlog` e recomenda mostrar as entregues num grupo recolhido. Esta spec entrega esse status antes.
- **Lacuna:** status de spec traduzido e colorido, spec entregue em Concluído, "Não prontas" organizada por
  status e um modo lista com a escolha salva.

## Referências

- Contrato do frontmatter e os status de spec: [`specs/README.md`](../README.md#frontmatter).
- Cards a partir do backlog: [`docs/features/card-backlog/spec.md`](../../docs/features/card-backlog/spec.md).
- Referência visual do board: [`docs/design/README.md`](../../docs/design/README.md) e
  [`docs/board/SCREENS.md`](../../docs/board/SCREENS.md).
- Preferência de tema guardada no navegador: [`docs/features/theme-toggle/spec.md`](../../docs/features/theme-toggle/spec.md).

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
      o que ainda está em Tarefas. Card numa coluna de etapa não muda de lugar (ver perguntas em aberto).
- [ ] O card que entrou em Concluído pela sincronização mostra que veio do repositório, sem etapa nem
      execução, e não tem botão de rodar.
- [ ] "Não prontas" deixa de listar spec entregue.

### "Não prontas" organizada por status

- [ ] A lista agrupa os cards por status, na ordem do ciclo de vida (Proposta, Em andamento, Adiada,
      Rejeitada, Substituída, outros, Spec removida), com o rótulo traduzido e a contagem de cada grupo.

### Modo lista

- [ ] Um controle no topo do board alterna entre Kanban e Lista.
- [ ] No modo lista, cada coluna do board vira uma seção empilhada de cima para baixo, na mesma ordem do
      kanban (Rascunhos, Tarefas, etapas do `board.yml`, Concluído), com título e contagem. Cada card é
      uma linha com título, status da spec, estado de execução e o menu do card.
- [ ] Mover, reordenar e disparar etapa no modo lista usam o menu do card que já existe; não há arrastar.
- [ ] A escolha fica salva no navegador e vale na próxima visita. Sem escolha salva, o board abre em
      Kanban.

### Fora do corte

- Filtro e busca no modo lista: o board pessoal tem dezenas de cards, não centenas.
- Guardar a escolha de modo na conta, para valer em outro navegador: o pedido é salvar no navegador.
- Status configurável por board além do pronto e do entregue (rótulos e cores próprios por repositório).
- Aprovar spec pelo painel e mostrar o bloqueio de cada card: é a [`backlog-approval`](backlog-approval.md).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Status de entregue no bloco `backlog` (padrão `done`); regra que diz em que raia um card do backlog entra conforme o status; lista dos status de spec conhecidos e da ordem dos grupos |
| `packages/sdk` | Nenhum DTO novo; o `CardDTO` já traz `spec.status` e `lane` |
| `apps/api` | A sincronização põe em Concluído o card com spec entregue que está em Tarefas ou é novo |
| `apps/app` | Selo de status da spec; "Não prontas" agrupada; alternância Kanban/Lista com a escolha salva no navegador; modo lista |
| `packages/internationalization` | Rótulos dos status, dos grupos, do controle de modo e das seções da lista |
| `kit/` | `board.yml` do kit com o status de entregue comentado |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Repositório com muitas specs entregues no índice enche a coluna Concluído. O modo lista ajuda, mas a
  coluna pode precisar de corte por quantidade ou de começar recolhida.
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
- "Não prontas" mostra os grupos Proposta e Adiada com rótulo em português e cores diferentes; nenhum
  status aparece em fonte monoespaçada crua.
- Escolher Lista, recarregar a página e abrir outro board mantém o modo lista.
- No modo lista, as seções aparecem na ordem das colunas do kanban, e mover um card de Tarefas para a
  primeira etapa pelo menu dispara a etapa.

## Perguntas em aberto

- **Card numa coluna de etapa cuja spec vira entregue no repositório**: move para Concluído ou fica onde
  está? — **recomendação:** fica; quem move card em etapa é o orquestrador. Só card novo ou em Tarefas vai
  para Concluído. Afeta "Spec entregue vai para Concluído".
- **A escolha de modo vale para todos os boards ou para cada board?** — **recomendação:** uma escolha para
  todos os boards deste navegador. Afeta "Modo lista".
- **No modo lista, as seções podem ser recolhidas, e Concluído começa recolhida?** — **recomendação:** sim
  para as duas; Concluído é a seção que mais cresce e a que menos se consulta. Afeta "Modo lista".
- **`rejected` e `superseded` ficam em "Não prontas" ou vão para Concluído?** — **recomendação:** ficam
  em "Não prontas", num grupo próprio; Concluído é só para spec entregue. Afeta "Não prontas organizada por
  status" e "Spec entregue vai para Concluído".
