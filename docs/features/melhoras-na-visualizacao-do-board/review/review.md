# Revisão: "Não prontas" vira coluna do board

Escopo: `git diff origin/main...HEAD` na branch `feat/melhoras-na-visualizacao-do-board` (commits `c06a34d`,
`41a07ac`, `e39a864` e os de `docs`). Working tree limpo no início da revisão. Pasta base do app:
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Branch

- Nome: `feat/melhoras-na-visualizacao-do-board`, definido pelo board (modo board, dentro de um ciclo).
  Reutilizada; base `origin/main`. Não renomeei nem criei outra.
- Validação do nome com o regex de `.claude/rules/git-commits.md`: `branch OK`. Forma `<type>/<title>` sem
  `project`, aceita para mudança que cruza `apps/app` e `packages/internationalization`.

## Revisão

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

Nenhum achado que exija mudança de código. Os pontos de risco são de layout e arraste, que a leitura não
fecha; estão em "Verificar no `/test`".

### 🟢 Sugestão / nit

- `(pages)/[id]/BoardClient.tsx:123`: num board só com specs não prontas, o painel do board vazio mostra a
  prévia delas (até 3) e a coluna "Não prontas" logo abaixo lista as mesmas specs. A duplicação é a decisão 3
  do plano (a coluna aparece também sem card pronto, para o Aprovar ficar alcançável) e a spec deixa o painel
  fora do corte. Nada a mudar agora; o `/test` confere se a tela fica legível.
- `(components)/NotReadyCards.tsx`: aprovar a última spec da coluna desmonta a coluna inteira, e o foco do
  teclado, que estava no Aprovar, cai no `body`. A seção antiga sumia do mesmo jeito, então não é regressão.
- `(components)/BoardColumn.tsx:15`: a contagem no topo da coluna inclui as specs do grupo Entregues, que
  começa recolhido. É a decisão 9 do plano ("contagem igual às outras colunas"). O sinal de pronto da spec
  fala em "5 specs" no topo; a tela mostra o número e lê "5 cards" para leitor de tela. Divergência de texto
  já registrada no plano como decisão de produto.

### ✅ OK

- Corte de MVP da spec, conferido no código:
  - coluna entre Rascunhos e Tarefas: `groupCardsByColumn.ts:104` monta `drafts`, a coluna derivada e o
    resto; `boardColumns` do contrato sempre começa por `drafts` (`packages/kanban-contract/src/boardLanes.ts:27`);
  - coluna escondida sem card: só entra quando `notReady.length > 0` (`groupCardsByColumn.ts:104`);
  - seção de baixo removida: o bloco `NotReadyCards` saiu de `BoardClient.tsx`;
  - sem drag para dentro: `moveTargetOf` devolve `null` para a coluna, então `canDropOn`
    (`BoardColumns.tsx:194`) é falso e o `dragover` não chama `preventDefault`;
  - sem drag para fora e sem menu: a coluna renderiza `NotReadyCards` (`BoardColumns.tsx:242`), cujas linhas
    não têm `draggable` nem `CardMoveMenu`;
  - menu de outros cards não oferece "Mover para Não prontas": `CardMoveMenu` pula colunas com
    `moveTargetOf` nulo;
  - grupos por motivo com Entregues recolhido: `NotReadyCards` manteve o `Collapsible` só no grupo
    `delivered`;
  - Aprovar com permissão: `canApprove: canPrioritize` (`BoardClient.tsx:94`), mesmo valor da seção antiga;
    a API continua barrando com `CARD_NOT_READY` e não mudou;
  - modo lista: a seção nasce aberta (`BoardListView.tsx:249`, `defaultOpen` para tudo que não é `done`) e o
    corpo usa `NotReadyCards` (`BoardListView.tsx:176`);
  - altura máxima com rolagem em todas as colunas a partir de `md`: `COLUMN_MAX_HEIGHT` na `section`
    (`BoardColumn.tsx:98`) e corpo com `md:min-h-0 md:flex-1 md:overflow-y-auto` (`BoardColumn.tsx:148`),
    cabeçalho com `shrink-0`;
  - página do card: `CardDetailClient.columnTitleOf` agrupa o card sozinho; um card não pronto cai na coluna
    derivada e `boardColumnTitle` devolve `notReady.title`.
- Tipo novo `NotReadyColumn` com `lane: "notReady"` fora de `CardLane`: o TypeScript obriga título,
  subtítulo e alvo de soltar a tratá-la. `isCardInColumn` nunca casa com ela, porque nenhum card tem essa
  `lane`. `emptyHintOf` não precisa do caso: a coluna nunca está vazia.
- `hasCardOnBoard` (`groupCardsByColumn.ts:128`) ignora a coluna derivada, então painel do board vazio,
  alternância Kanban/Lista e Sincronizar no cabeçalho seguem a regra anterior.
- i18n: `columns.notReadyHint` e `notReady.countOne` existem em pt-br; `notReady.hint` saiu e não tem mais
  uso no repositório (busca por `notReady.hint`/`notReadyCopy.hint` vazia). Nenhum texto solto em JSX.
- Hierarquia de títulos: coluna em `h2`, grupos em `h3`, no kanban e no modo lista.
- Comentários novos descrevem regra, sem citar artefato do fluxo.
- A classe arbitrária `calc(100dvh-18rem)` segue o precedente de `SignInForm.tsx:88`
  (`min-h-[calc(100vh-20rem)]`), que o Tailwind 4 já normaliza.
- Contrato, SDK e API: sem mudança, confirmado pelo `--stat` do diff.

### 👁 Verificar no `/test`

O handoff não mediu nenhum destes pontos, e o jsdom não calcula layout.

1. **Arraste até o fim de Tarefas com a coluna cheia (a afirmação que sustenta a decisão 7 do plano).**
   Repro: janela 1280×600, board com uns 30 cards prontos em Tarefas; rolar o corpo de Tarefas até o topo e
   arrastar o primeiro card até a borda de baixo do corpo. Anotar se a rolagem automática acontece. Depois,
   soltar no cabeçalho de Tarefas: o card tem de ir para o fim da fila (`dropOn(grouped, null)` reordena para
   `tasksQueue.length - 1`). Com a coluna cheia não sobra área vazia no corpo, então o cabeçalho é a única
   saída sem rolagem. Se a rolagem não acontecer e soltar no cabeçalho também falhar, é retrabalho
   (`onDragOver` que rola o corpo).
2. **Altura máxima `max(24rem, 100dvh - 18rem)` a partir de `md`.** Repro: 1280×600 e 1280×800, conferir no
   inspetor o `max-height` calculado da `section`, o cabeçalho fixo e só o corpo rolando; repetir com o aviso
   de executor ausente e o de specs puladas acima das colunas, para ver se o desconto de 18rem basta.
3. **Anel de foco cortado na área de rolagem.** Repro: Tab até o "⋯" de um card de Tarefas e até o Aprovar
   da coluna Não prontas; o corpo tem só `md:p-0.5` (2px) de folga e o anel do design system pode passar
   disso.
4. **Linha da não pronta na coluna de 18rem.** Repro: spec `proposed` de título longo, com selo de status e
   Aprovar; conferir a quebra em light e dark e em 375px (colunas empilhadas, "Não prontas" em segundo).
5. **Contraste** do subtítulo "Specs fora da fila de Tarefas" e da contagem nos dois temas.
6. **Board só com não prontas.** Repro: board sem card pronto e com specs `proposed`; o painel do board vazio
   e a coluna aparecem juntos com as mesmas specs; conferir que a tela é legível e que Aprovar funciona pela
   coluna.
7. **Aprovar pela coluna.** Repro: aprovar uma spec; ela sai da coluna, entra no fim de Tarefas e a contagem
   cai em um. Aprovando a última, a coluna some.
8. **Página do card não pronto** mostra "Não prontas" em Coluna, e um viewer do seed não vê Aprovar.

## Correções aplicadas

Nenhuma. Não achei defeito que pedisse mudança de código.

## Raio de impacto

- `BoardScreenColumn` ganhou a variante `NotReadyColumn`. Consumidores: `BoardColumn`, `BoardColumns`,
  `BoardListView`, `CardMoveMenu`, `emptyHintOf`, `boardColumnTitle`, `useMovedCardMenuFocus` e
  `CardDetailClient`. Todos tratam a variante ou não chegam a vê-la; o typecheck do app passa.
- `BoardColumns` e `BoardListView` têm prop nova obrigatória `notReady: NotReadyActions`. O único chamador é
  `BoardClient.tsx`, além dos testes, que já passam a prop.
- Dicionário: `notReady.hint` removido, `notReady.countOne` e `columns.notReadyHint` adicionados. Só o app
  usa esse bloco.
- Nada em `packages/sdk`, `packages/kanban-contract` ou `apps/api`.

## Lacunas de teste

Estado das lacunas que o handoff listava:

- Rolagem, altura e foco não observáveis no jsdom: **continua aberta**, coberta pelos itens 1 a 3 da lista
  acima.
- Sem teste do `BoardClient` (coluna junto do painel do board vazio): **continua aberta**. O
  `hasCardOnBoard` tem teste unitário; a composição fica para o item 6 da lista acima.

Lacunas novas:

- Aprovar pelo modo lista não tem teste (o kanban tem, em `boardColumnsMove.test.tsx`). Um caso em
  `boardListView.test.tsx` clicando em "Aprovar Spec pendente" fecha isso.
- O grupo Entregues recolhido dentro da coluna do kanban não tem teste de composição; o comportamento está
  coberto em `notReadyCards.test.tsx`, que renderiza o componente sozinho.

## Decisões em aberto

Nenhuma. As decisões que tomei estão no relatório da etapa:

- Não mexer na duplicação painel + coluna no board só com não prontas: segue a decisão 3 do plano e a spec
  deixa o painel fora do corte (regra: spec).
- Plano de commits só com a pasta da feature, porque a revisão não alterou código (regra: repo_pattern).

## Gates estáticos

- `pnpm --filter app typecheck`: sem erro.
- `pnpm check`: 959 arquivos, nenhum erro, nenhuma correção.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando. O diff não criou `error.code`.
- Sem `--force`. Suíte Vitest não rodada aqui; o handoff registrou 804 testes do app passando e nenhuma
  correção desta revisão tocou o escopo.

## Plano de commits

| # | Mensagem | Arquivos |
|---|----------|----------|
| 1 | `docs(features): melhoras-na-visualizacao-do-board review` | `docs/features/melhoras-na-visualizacao-do-board/review/review.md`, `docs/features/melhoras-na-visualizacao-do-board/STATE.md` |

Varredura de segredo na pasta da feature: nenhuma senha, token, chave ou e-mail.

Commits realizados: um só, `docs(features): melhoras-na-visualizacao-do-board review`, com este arquivo e o `STATE.md`. Foi enviado para `origin/feat/melhoras-na-visualizacao-do-board` no fim da revisão.
