# Plano: breadcrumb em todas as páginas, kanban preso à tela e volta aos boards

- Spec de origem: `specs/features/preciso-que-voce-melhore-a.md`, aprovada no board. Problema, corte de MVP e as quatro decisões respondidas não foram rediscutidos.
- Modo: board, dentro de um ciclo. Nenhuma pergunta foi feita; as decisões estão na seção 11.
- Escopo: `apps/app`, `packages/internationalization` e um teste em `apps/e2e`. **Não há SDK, API, contrato, Firestore, guard, `error.code`, índice nem variável de ambiente nesta tarefa**, então as seções 2, 3, 4 e 6 são N/A.
- O que este plano afirma sobre o código saiu de leitura. Nada foi executado. O que depende de medição está marcado e listado na seção 8.

Abreviações de caminho: `A/` é `apps/app/app/[locale]/(authenticated)/(common)/`, `B/` é `A/(pages)/boards/`, `UI/` é `apps/app/shared/components/ui/`.

## 1. Contexto e objetivo

O app tem dois breadcrumbs com regras de celular diferentes:

| Peça | Abaixo de 768 px | Onde |
|------|------------------|------|
| `B/(components)/BoardBreadcrumb.tsx:46` | some (`hidden md:block`) | kanban, Ciclos, Descobertas, detalhe da descoberta, Números, Configuração |
| `UI/Header.tsx:46-86` | vira um link "voltar para" o nível de cima | lista de boards, Novo board, tarefa, detalhe do ciclo, Novo ciclo, Ajuda, Conta, Fila |

No kanban, `BoardColumns.tsx:370` calcula a altura como `100dvh - topo - 1rem`, mas abaixo do quadro ainda há os 32 px do `pb-8` do `Container` (`UI/pageLayout.ts:5`). O `md:-mb-4` compensa os 16 px que sobram só no desktop. É a conta do excesso de 16 px que o `/test` de `melhorar-experiencia-no-mobile-gostaria` mediu a 390 px.

### Por que a tela anda na diagonal também no computador

O mesmo `/test` mediu o documento sem excesso a 1280 px (800 de 800). Logo, a altura da página não explica a queixa no desktop. A leitura do código aponta outra causa:

- O trilho das colunas tem `overflow-x-auto` e nenhum `overflow-y` (`BoardColumns.tsx:370`). O CSS transforma o eixo Y em `auto`, então ele rola na vertical se algo passar da altura dele.
- `sr-only` é `position: absolute`. O corpo da coluna (`BoardColumn.tsx:202-207`) não é posicionado, então não contém esses elementos. O bloco de contenção é o trilho, que tem `relative`.
- Três textos `sr-only` dentro dos cards não têm ancestral posicionado: `StageResultBadge.tsx:43`, `BoardCardItem.tsx:94` (prévia da PR) e `CardLiveActivity.tsx:76`. Num card que está abaixo da dobra da coluna, eles esticam a altura rolável do trilho.
- O trilho passa a rolar nos dois eixos, e um gesto diagonal no trackpad ou no dedo move os dois.

O repo já corrigiu esse defeito duas vezes, sempre num ponto só: o `relative` do trilho (`docs/features/design-overhaul/test/report.md:15`) e o `relative` do `PullRequestLine` (`docs/features/pr-flow/review/review.md:192`). Aqui a correção vai para o corpo da coluna e vale para qualquer card futuro. A causa é uma hipótese forte, não uma medição; o item 1 da seção 8 a confirma antes e depois.

### Objetivo

Toda página autenticada diz em que board e em que nível a pessoa está, com link para subir, em qualquer largura e nos três modos de abertura do detalhe. O kanban ocupa a janela e só o trilho anda na horizontal e só a coluna tocada anda na vertical. O menu do celular leva à lista de boards.

### Fora do corte (da spec)

Seletor de board no breadcrumb; barra inferior no celular; arrastar card com o dedo; largura das colunas, cores e conteúdo dos cards; seção da Configuração como nível da trilha.

### Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract`, `packages/sdk`, `apps/api` | Nenhum |
| `packages/design-system` | Nenhum. Os primitivos de `breadcrumb.tsx` e `sheet.tsx` são usados como estão |
| `apps/app` | Trilha, detalhe em modal e painel, layout do kanban, avisos, menu do celular, esqueletos, 404 do board |
| `packages/internationalization` | 3 chaves novas, 1 texto alterado, 3 chaves órfãs removidas |
| `apps/e2e` | Um teste de altura do documento no fluxo que já existe |

## 5. Front-end

### 5.1 Direção das telas

As skills `impeccable` (`shape`, modo Operate), `hallmark` (App screens) e `ui-design` (`operate.md`) foram usadas como roteiro. As três pedem o mesmo aqui: localização óbvia, padrões conhecidos, estados completos e nenhuma ornamentação. A busca paga de referências da Uizze não foi usada. A direção visual da `design-overhaul` continua travada: mesmos tokens, fontes e ícones. O único movimento novo é o do `Sheet` que já existe, então não houve auditoria de motion.

| Tela | Objeto principal | Estados | Componentes reutilizados |
|------|------------------|---------|--------------------------|
| Páginas com trilha | a trilha | carregando (nome já no cache ou "Quadro"), erro (trilha continua), nome longo (cortado), 404 | `Breadcrumb*` |
| Kanban | o trilho de colunas | carregando, erro, sem cards, cheio, com 1 aviso, com vários | `Container`, `Sheet`, `Badge` |
| Detalhe em modal ou painel | a barra do detalhe | carregando, erro, cheio | `Dialog`, `Sheet`, `DetailModeSwitch`, `CardColumnNav` |
| Menu do celular | a pilha de ícones | dentro do board, fora, na lista (página atual) | `Sheet`, `Link` |

A referência `docs/design/screenshots/MBoard.png` já desenha um aviso do quadro como uma linha com ícone, texto e seta. É o formato adotado em 5.6.

### 5.2 Trilha única

Uma peça nova desenha a trilha; `Header` e `BoardBreadcrumb` continuam, só como molduras. Eles não se fundem porque ocupam lugares diferentes: o `Header` é uma barra de 48 px antes do `Container`, e o `BoardBreadcrumb` fica dentro do cabeçalho do `Container` com a busca ao lado.

**`UI/PageTrail.tsx`** (novo, `"use client"`):

```tsx
export type TrailStep = { label: string; href?: string };

type PageTrailProps = {
    /** From the top level to the current page; the last one is never a link. */
    steps: TrailStep[];
    /** Lets the detail overlay close itself before the navigation. */
    onStepClick?: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
};
```

Regras de desenho:

- `Breadcrumb` com `min-w-0 flex-1`, para a largura em porcentagem dos itens ter uma base definida.
- `BreadcrumbList` com `flex-nowrap gap-0.5 sm:gap-1.5`. `BreadcrumbSeparator` com `shrink-0`.
- O último passo é sempre `BreadcrumbPage` (`aria-current="page"`, já no primitivo), mesmo que tenha `href`. A posição decide, não a ausência do link.
- Os demais usam `BreadcrumbLink asChild` com `next/link`, `inline-flex h-10 min-w-0 items-center rounded-xs md:h-auto` e o rótulo num `<span className="truncate">`. Isso dá 40 px de toque no celular sem mudar a altura no desktop. Foco visível com o mesmo `focus-visible:ring-2` dos links vizinhos.
- `title` com o texto inteiro em todos os passos, como hoje.

Largura de cada passo, para caber numa linha sem JavaScript:

| Passo | Classe no `BreadcrumbItem` | Motivo |
|-------|----------------------------|--------|
| 1º, "Boards" | `shrink-0` | O topo nunca é cortado |
| 2º, quando não é o atual (nome do board, dentro de um board) | `shrink-0`, `max-w-1/2` com 3 passos e `max-w-1/3` com 4 | O nome aparece sempre, cortado no teto |
| Intermediário ("Ciclos", "Descobertas") | `min-w-10` | Encolhe só depois do último, nunca abaixo de 40 px |
| Último | `min-w-6 shrink-[9999]` | Absorve o corte. Com fator baixo, o vizinho perderia frações de pixel e ganharia reticências à toa |

Conta do pior caso, detalhe da descoberta a 360 px com a busca ao lado: 360 - 32 de margem - 40 da busca - 12 de espaço = 276 px. "Boards" ~44, board até 92, "Descobertas" no mínimo 40, atual no mínimo 24, três separadores ~54. Soma 254 px. As larguras de texto são estimadas e o `/test` mede.

**`Header.tsx`** mantém a API (`breadcrumbs`, `page`, `children`, `sideElement`, `center`). O corpo do `Breadcrumb` (linhas 44-89) vira `<PageTrail steps={[...(breadcrumbs ?? []), { label: page }]} />`. Saem o link "voltar para" e o uso de `components.breadcrumb.backTo`.

**`BoardBreadcrumb.tsx`** mantém a API (`boardId`, `boardName`, `trail`, `side`). O corpo vira `<PageTrail steps={[...boardAncestors(routes, boardId, boardName), ...trail]} />`. Sai o `hidden md:block`.

**`B/(components)/boardAncestors.ts`** (novo) é a fonte única dos níveis acima da página, para página, modal e painel mostrarem a mesma trilha:

```ts
export type BoardTrailSection = "cycles" | "discoveries";

export function boardAncestors(
    routes: ReturnType<typeof COMMON_ROUTES>["boards"],
    boardId: string,
    boardName: string | undefined,
    section?: BoardTrailSection
): { label: string; href: string }[] {
    const board = routes.detail(boardId);
    const steps = [
        { label: routes.list.label, href: routes.list.url },
        { label: boardName ?? board.label, href: board.url },
    ];
    if (section) {
        const page = routes[section](boardId);
        steps.push({ label: page.label, href: page.url });
    }
    return steps;
}
```

Os links passam de `<a>` cru para `next/link`. Hoje `BreadcrumbLink` sem `asChild` recarrega a página inteira, o que a revisão de `melhorias-na-ui-1-melhorias` já tinha registrado (`review/review.md:32`). Com navegação no cliente, o cache do React Query sobrevive e o nome do board aparece de imediato. Não há `beforeunload` no app que dependa da carga completa.

### 5.3 Trilha de cada página

São 17 `page.tsx` sob `(authenticated)`. Três só redirecionam para a Configuração (`activity`, `credentials`, `members`) e não desenham nada.

| Rota | Componente | Trilha | Mudança |
|------|-----------|--------|---------|
| `/boards` | `BoardsListClient.tsx:45` | Boards (página atual, sem link) | Nenhuma no arquivo |
| `/boards/new` | `NewBoardClient.tsx:295` | Boards › Novo board | Nenhuma no arquivo |
| `/boards/[id]` (Kanban e Lista) | `BoardClient.tsx:305` | Boards › board | Só o espaçamento (5.5) |
| `/boards/[id]/cards/[slug]` | `CardDetailClient.tsx:686` | Boards › board › título | `breadcrumbs={boardAncestors(...)}` |
| `/boards/[id]/cycles` | `BoardCyclesClient.tsx:114` | Boards › board › Ciclos | Espaçamento |
| `/boards/[id]/cycles/new` | `NewCycleClient.tsx:266` | Boards › board › Ciclos › Novo ciclo | `boardAncestors(..., "cycles")` |
| `/boards/[id]/cycles/[cycleId]` | `CycleDetailClient.tsx:263` | Boards › board › Ciclos › Ciclo | `boardAncestors(..., "cycles")` |
| `/boards/[id]/discoveries` | `BoardDiscoveriesClient.tsx:53` | Boards › board › Descobertas | Espaçamento |
| `/boards/[id]/discoveries/[discoveryId]` | `DiscoveryDetailClient.tsx:136` | Boards › board › Descobertas › Descoberta | Nenhuma na trilha |
| `/boards/[id]/metrics` | `BoardMetricsClient.tsx:146` | Boards › board › Números | Espaçamento |
| `/boards/[id]/settings` | `BoardSettingsClient.tsx:321` | Boards › board › Configuração | Espaçamento |
| `/account` | `AccountClient.tsx:18` | Boards › Minha conta | `breadcrumbs` com a lista |
| `/help` | `HelpClient.tsx:20` | Boards › Ajuda | `breadcrumbs` com a lista |
| `/runners/queue` | `RunnerQueueClient.tsx:107` | Boards › Fila | `breadcrumbs` com a lista |
| `boards/(pages)/[id]/not-found.tsx` | 404 do board | Boards › Board não encontrado | `Header` acima do `NotFoundPage` |
| idem, com ciclo ou descoberta inexistente | 404 do board | Boards › Board não encontrado | Nenhuma além da linha acima: os dois segmentos não têm `not-found.tsx` e já caem no do board |
| `cards/[slug]/not-found.tsx` | 404 do card | Boards › board › Card não encontrado | `CardNotFoundHeader` novo, ao lado do `CardNotFoundAction` |

Os rótulos de Conta e Fila são os títulos que já existem no dicionário (`account.title`, `runnerQueue.title`). O `app/not-found.tsx` global fica fora: não tem o layout do painel. O 404 de ciclo e de descoberta diz "Board não encontrado" mesmo quando o board existe. O texto já é assim hoje; corrigi-lo pede telas de 404 próprias e fica como sugestão de outra tarefa.

`DiscoveryDetailHeader.tsx:39-45` tem um `<a>` cru "Descobertas" que repete o nível da trilha. No modal, ele empilha uma página nova sobre o detalhe, e o voltar cai no detalhe em página inteira. O link sai, com a prop `backUrl` e a chave `discoveries.detail.back`.

### 5.4 Nome do board, carregamento e erro

Nenhuma requisição nova nas páginas da tabela. O nome vem de `useFindBoardById(id)` (`B/(hooks)/useFindBoardById.tsx:15`, chave `queryKeys.boards.detail(id)`), que cada tela do board já chama, e o `page.tsx` de cada uma já faz o prefetch dessa chave no servidor.

| Situação | O que a trilha mostra |
|----------|------------------------|
| Primeira carga | O nome vem do prefetch hidratado |
| Falha só do ciclo, da descoberta, do card ou das métricas | O nome continua, porque a query do board deu certo |
| Falha da query do board | "Quadro" (`routes.boards.detail(id).label`) no lugar do nome, com o link funcionando. É o comportamento atual do `BoardBreadcrumb` |
| Refetch que falha depois de já ter dado | O React Query mantém o dado, então o nome fica |
| 404 do card | `CardNotFoundHeader` usa o mesmo hook. Quem veio do board tem o cache; carga direta faz uma leitura do board, a única exceção |

O `Container` já mantém o `header` em `loading` e `loadError` (`UI/Container.tsx:177`), e o `Header` fica fora dele, então a trilha não depende do sucesso da carga.

**Esqueletos.** Os 13 `loading.tsx` usam `PageSkeleton`, cuja barra tem os mesmos 48 px do `Header`. Nas páginas com `BoardBreadcrumb`, o título do esqueleto fica a 52 px do topo; a página real fica a 60 px no celular, porque a linha tem 40 px mais `gap-4`. Trocar para `gap-2 md:gap-4` no cabeçalho de `BoardCyclesClient.tsx:113`, `BoardDiscoveriesClient.tsx:52`, `BoardMetricsClient.tsx:145` e `BoardSettingsClient.tsx:320` iguala os dois (4 + 40 + 8 = 52) e devolve 8 px.

O `loading.tsx` do kanban imita um título e uma descrição que a tela não tem. O `PageSkeleton` ganha `title?: boolean` (padrão `true`); com `false`, o bloco de título vira uma linha `h-11 md:h-8`, a da barra de ações. `[id]/loading.tsx` passa a usar `<PageSkeleton title={false}>`. No celular as alturas batem; no desktop sobra diferença de 16 px, contra 40 px hoje.

### 5.5 Kanban sem rolagem da página

#### Altura: cadeia flex no lugar da medição

`useFillViewport` só é usado em `BoardColumns.tsx:260`. Ele mede o topo do quadro com JavaScript, parte de um palpite de `18rem` no servidor e observa o `body` inteiro com um `MutationObserver`. Mesmo corrigindo a conta dos 16 px, ele não resolve o caso em que os avisos ocupam a tela: a altura calculada encolhe até zero, ou o `min-h-96` empurra a página.

A troca é deixar o CSS distribuir a altura. O hook e o teste dele saem.

1. `A/layout.tsx`, no `div` externo: `flex min-h-dvh flex-col has-[[data-fill-viewport]]:h-dvh`. No `main`: `flex flex-1 flex-col has-[[data-fill-viewport]]:min-h-0`. É o mesmo mecanismo de `has-[[data-sticky-action-bar]]` que o `<html>` já usa (`apps/app/app/layout.tsx`), então as outras páginas não mudam.
2. `UI/Container.tsx` ganha `fill?: boolean` (padrão `false`). Com `fill`: `data-fill-viewport=""`, `min-h-0 pb-4` na raiz, `shrink-0 max-md:pb-3` no bloco do cabeçalho, `min-h-0 md:min-h-0` no lugar de `min-h-[50vh] md:min-h-min` no corpo.
3. `BoardClient.tsx` passa `fill` quando `view === "kanban"`, os dados chegaram e não há erro. Carregando, com erro ou na Lista, a página segue o fluxo normal.
4. `BoardScreen` no kanban:

```tsx
<div className={cn("flex w-full min-w-0 flex-col gap-6",
    isKanban && "min-h-0 flex-1 max-md:gap-3")}>
    <BoardAnnouncer />
    <div className={isKanban
        ? "flex min-h-10 flex-col gap-3 overflow-y-auto overscroll-contain empty:hidden"
        : "contents"}>
        {/* BoardNotices e BoardBacklogEmpty */}
    </div>
    {/* filtros, shrink-0 no kanban */}
    <section className={isKanban
        ? "flex min-h-0 min-w-0 flex-[1_0_12rem] md:flex-[1_0_18rem]"
        : undefined}>
```

5. `BoardColumns.tsx:370`:

```diff
- md:-mb-4 relative flex h-[calc(100dvh-var(--board-top,18rem)-1rem)] snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overscroll-x-contain pb-3 max-md:min-h-96 md:snap-none
+ relative flex min-w-0 flex-1 snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overflow-y-hidden overscroll-contain pb-3 md:snap-none
```

O `containerRef` continua, porque `useMovedCardMenuFocus` depende dele.

6. `BoardColumn.tsx:202-207`, no corpo da coluna: acrescentar `relative overflow-x-hidden overscroll-y-contain`. O `COLUMN_HEIGHT` fica. Na faixa recolhida de `DiscardedColumn.tsx`, o `md:h-full` pode ficar: abaixo de `md` ela já estica pelo `items-stretch`.
7. `BoardPageHeader` (`BoardClient.tsx:301`): `gap-3` vira `gap-2 md:gap-3`.

A área de avisos encolhe e rola por dentro quando falta espaço; as colunas têm um piso de 192 px no celular e 288 px no desktop. O `min-h-0` da `section` é necessário, senão o mínimo automático do flex a estica até a altura dos cards.

Nada usa `overflow-hidden` na página. Numa janela muito baixa (celular deitado, zoom de 400%) os pisos não cabem e a página volta a rolar. É proposital: esconder o excesso cortaria conteúdo e quebraria o reflow da WCAG 1.4.10.

#### Orçamento a 360 × 640

| Faixa | px |
|-------|----|
| Barra superior | 56 |
| Margem + trilha + espaço + ações + base do cabeçalho | 4 + 40 + 8 + 44 + 12 = 108 |
| Aviso em uma linha + espaço | 40 + 12 = 52 |
| Filtros numa linha + espaço | 44 + 12 = 56 |
| Rodapé (`pb-4`) | 16 |
| **Trilho das colunas** | **352** |

Descontando `pb-3`, a coluna fica com cerca de 340 px. Com filtro ativo, "3 de 12 cards" e "Limpar filtros" devem quebrar para uma segunda linha e a coluna cai para perto de 288 px. Com a barra do navegador visível num aparelho de 640 px, a janela útil é menor e a coluna perde o mesmo tanto. O `max-md:min-h-96` atual (384 px) é o que faz a página rolar nesse tamanho.

#### Gesto num eixo só

| Regra | Efeito |
|-------|--------|
| Página com a altura exata da janela | Não há rolagem vertical do documento para o gesto encadear |
| Trilho com `overflow-y-hidden` | Rola só em X |
| Corpo da coluna com `overflow-x-hidden` e `relative` | Rola só em Y, e nenhum `sr-only` escapa para o trilho |
| `overscroll-y-contain` no corpo | O fim da coluna não arrasta a página |
| `overscroll-contain` no trilho | O fim do trilho não aciona o voltar do navegador nem a página |
| `snap-x snap-mandatory` abaixo de `md` | Fica: a coluna encaixa depois do deslize |

O plano de `melhorar-experiencia-no-mobile-gostaria` (linha 132) proibia `overscroll-y-contain` na coluna porque o encadeamento era o jeito de voltar ao cabeçalho. Com o cabeçalho sempre visível, o motivo acabou.

`touch-action` continua fora. `pan-y` na coluna impediria o deslize horizontal que começa sobre um card, e não existe valor que diga "X ou Y, mas não os dois".

**O que o CSS não garante.** Cada área rolável passa a ter um eixo. Qual delas recebe um gesto diagonal é decisão do navegador, tomada no começo do toque. Safari no iOS e Chrome no Android podem decidir diferente, e o automatizado não reproduz a inércia. Um gesto que começa na trilha ou nos filtros ainda pode puxar a página e acionar o "puxar para atualizar", porque o app mantém o padrão do navegador para ponteiro grosso (`globals.css:299-303`). Travar o eixo com `touchmove` e `preventDefault` ficaria para depois, se o aparelho real mostrar que precisa.

**`dvh` e barra de endereço.** `h-dvh` acompanha a altura visível. Com a página sem rolagem, a barra de endereço tende a ficar parada, e a altura também.

### 5.6 Avisos numa linha no celular

Quatro avisos podem aparecer acima do quadro (`BoardClient.tsx:178-222`): `BoardDispatchPauseBanner`, o parágrafo inline "sem runner", `BoardSyncSkipped` e `BacklogAuditNotice`. Eles podem aparecer juntos.

**`B/(components)/BoardNotices.tsx`** (novo) recebe a montagem que hoje está em `BoardScreen` e monta uma lista `{ key, summary, content }`, na ordem atual. `content` é o componente de hoje, sem alteração.

- Na Lista: devolve os conteúdos como hoje, sem linha resumida.
- No kanban, a partir de `md`: os conteúdos completos, em `hidden md:contents`.
- No kanban, abaixo de `md`: uma linha só para todos, `md:hidden`. Um `<output>` envolve um botão `h-10 w-full` com o tom de aviso atual (`border-warning/30 bg-warning/10`), ícone, resumo do primeiro com `truncate`, `Badge` "+N" quando há mais e uma seta. O nome acessível é o resumo mais "Ver aviso" ou "Ver os N avisos" em `sr-only`. O foco usa anel interno (`ring-inset`), porque a área que rola cortaria o externo.
- O toque abre um `Sheet side="bottom"` com `max-h-[80dvh]`, título "Avisos do board" e os conteúdos completos numa pilha rolável com `overscroll-contain`. "Retomar", "Registre ou inicie um runner", os links dos cards e a auditoria funcionam lá dentro.

| Aviso | Resumo (chave que já existe) |
|-------|------------------------------|
| Pausa | `board.dispatchPause.paused`: "Disparos pausados." |
| Sem runner | `board.noExecutor` |
| Arquivos pulados | `board.skipped.title` |
| Auditoria | `board.backlogAudit.title` ou `titleOne`; sem suspeitas e com auditoria viva, `backlogAuditStatusText` |

A condição de exibir a auditoria hoje vive dentro do componente (`BacklogAuditNotice.tsx`, `suspectTotal === 0 && !isLive`). Ela sai para uma função pura exportada do mesmo arquivo, usada nos dois lugares. `BoardNotices` lê a auditoria com `useFindBoardBacklogAudit(board.id, canPrioritize)`, a mesma chave de cache, sem requisição a mais.

O CSS decide a forma, sem `useIsMobile`, para o servidor e o navegador desenharem o mesmo HTML. Quando o último aviso some (depois de "Retomar", por exemplo), o componente devolve `null` e a folha fecha com ele.

`BoardBacklogEmpty` (board sem cards) não é aviso e não vira linha. Ele fica na mesma área que encolhe e rola, então a página também não rola nesse estado.

### 5.7 Trilha no modal e no painel

#### Como o detalhe abre hoje

Não há rota interceptada nem query string. `BoardDetailOverlayProvider` (`B/(components)/BoardDetailOverlayProvider.tsx`) guarda o detalhe em estado do cliente e espelha no histórico:

- `open` sem detalhe aberto: `history.pushState({ boardDetail }, "", href)`. A URL vira a da página real do detalhe.
- `open` com detalhe aberto: `history.replaceState`, então um voltar sempre fecha.
- `close`: `history.back()`. O `popstate` lê `event.state.boardDetail` e fecha ou reabre.
- Se o `pathname` muda para outra página, um efeito fecha o detalhe.

A entrada anterior ao detalhe é sempre a página que estava por baixo. Ela pode ser qualquer uma do board: kanban, Ciclos, Descobertas, Números, Configuração (pelo sino) ou outro detalhe em página inteira. O detalhe só abre assim a partir de 768 px (`useOpenDetail.ts`, `!isMobile`); no celular é sempre página.

#### O que muda

O estado do detalhe passa a guardar o caminho de baixo, inclusive no `history.state`, para sobreviver a voltar e avançar:

```ts
export type DetailOverlayState = {
    target: DetailTarget;
    href: string;
    /** Path of the page under the detail; absent on entries written before this field. */
    basePath?: string;
};
```

Em `open`: `const basePath = overlayRef.current?.basePath ?? window.location.pathname`, gravado em `{ boardDetail: { target, href, basePath } }`. O estado continua com a única chave `boardDetail`, sem o `__NA` do Next, que é o defeito já corrigido antes.

`openOverPage` (troca de página inteira para modal ou painel, em `DetailModeSwitch.tsx:64`) também passa por aqui: ele faz `router.replace(baseHref)` e, no efeito de `pathname`, chama `open`. Nesse caminho o `basePath` vem de `pending.basePath`, que já existe, e não de `window.location`. `open` ganha um terceiro parâmetro interno para isso; a assinatura publicada no contexto não muda.

```ts
const leavingRef = useRef(false); // update() sets it back to false

const leaveTo = useCallback((href: string) => {
    const current = overlayRef.current;
    if (!current || leavingRef.current) {
        return;
    }
    leavingRef.current = true;
    if (current.basePath === pathOfHref(href)) {
        window.history.back();
        return;
    }
    router.replace(href);
}, [router]);
```

O `popstate` chega depois do clique, então sem `leavingRef` um clique duplo chamaria `back()` duas vezes e sairia da página de baixo. O `close` atual tem a mesma brecha e passa a usar a mesma trava.

| Página por baixo | Toque em | Sequência | Histórico depois | Voltar leva a |
|------------------|----------|-----------|------------------|---------------|
| Kanban (com ou sem filtro na URL) | nome do board | `history.back()` | `[…, kanban]` | o que havia antes do kanban |
| Ciclos | Ciclos | `history.back()` | `[…, ciclos]` | o que havia antes |
| Descobertas | Descobertas | `history.back()` | `[…, descobertas]` | o que havia antes |
| Ciclos, Descobertas, Números ou Configuração | nome do board | `router.replace(board)` | `[…, página, board]` | a página que estava por baixo |
| Kanban | Ciclos (ciclo aberto pelo quadro ou pela busca) | `router.replace(ciclos)` | `[…, kanban, ciclos]` | kanban |
| Qualquer | Boards | `router.replace(/boards)` | `[…, página, boards]` | a página que estava por baixo |

`back()` preserva os filtros e a rolagem. `replace` troca a entrada do detalhe pela de destino, então nenhuma entrada de detalhe fechado sobra. O detalhe fecha pelo `popstate` no primeiro caso e pelo efeito de `pathname` no segundo, os dois caminhos que já existem. Em `/boards` o layout do board desmonta e leva o detalhe junto. O Next descarta o `boardDetail` ao substituir a entrada (`preserveCustomHistoryState: false` em `app-router-state.js`, versão 16.4.6).

Clique com Ctrl, Cmd, Shift ou botão do meio segue o padrão do navegador e abre outra aba (`isModifiedClick`, já exportado de `useOpenDetail.ts`).

**`B/(components)/DetailOverlayTrail.tsx`** (novo) recebe `boardId`, `target` e `onLeave`. Usa `useFindBoardById(boardId)` e, para tarefa, `useFindBoardCardBySlug(boardId, slug)`; as duas chaves já são pedidas pelo corpo e pelo `CardColumnNav`, então o React Query não repete a requisição. `useFindBoardCardBySlug` aceita `undefined` e fica desligado para ciclo e descoberta. Os passos são `boardAncestors(..., seção do tipo)` mais o título (tarefa) ou o rótulo da rota (ciclo e descoberta), iguais aos da página inteira.

**`DetailOverlay.tsx`**, na `OverlayToolbar`: a trilha ocupa a esquerda (`min-w-0 flex-1`) e o grupo `DetailModeSwitch` + `CardColumnNav` + fechar fica à direita com `shrink-0`. No painel mais estreito (60vw de 768 = 460 px), sobram cerca de 220 px para a trilha da tarefa; ela corta pelas regras de 5.2. O foco inicial continua no conteúdo (`onOpenAutoFocus`).

### 5.8 Menu do celular e marca

**`MobileNavMenu.tsx`**: logo abaixo do botão de fechar, um `Link` para `/boards` com `HouseIcon`, `size-10`, no mesmo estilo dos itens de `BoardSectionNav.tsx:117-130`. Aparece com ou sem `boardId`.

- Nome acessível: `navbar.homeLinkLabel` ("Ir para os boards"), o mesmo do link da marca, porque o destino é o mesmo.
- `aria-current="page"` e `bg-accent text-foreground` quando `pathname` é exatamente `routes.boards.list.url`. `/boards/new` não conta.
- `onClick={() => setOpen(false)}`: na própria lista o `pathname` não muda, e o fechamento automático (linhas 31-35) não dispararia.
- O `SheetContent` ganha `overflow-y-auto overscroll-contain`. Com o item novo, a pilha tem cerca de 555 px dentro de um board, no limite de um aparelho baixo com a barra do navegador visível.

**`Navbar.tsx:33-39` e `BrandMark.tsx`**: o nome já está dentro do link. Por leitura, nada o cobre: `BrowserNotificationsBridge` devolve `null`, os blocos do meio e da direita são `hidden` no celular e o botão do menu é `fixed` a 12 px da borda direita, com 44 px de alvo no toque. A área do link tem 36 px de altura (`h-9`), abaixo dos 40 px do restante. Vira `h-10`. O `/test` toca no texto para fechar a dúvida do pedido.

### 5.9 Acessibilidade

- Uma `nav` com o rótulo "Trilha de navegação" por página (primitivo). Com o painel aberto há duas, e a do detalhe fica dentro do `dialog` "Detalhes", que a distingue.
- O nome do link é o rótulo inteiro, mesmo cortado na tela; `title` ajuda só quem usa mouse.
- A linha de avisos é um botão real, e a folha tem título e descrição (`SheetTitle`, `SheetDescription`).
- A troca `<a>` por `Link` não muda o papel nem o teclado.

## 6. i18n

| Chave em pt-br | Ação | Texto |
|----------------|------|-------|
| `apps.app.pages.common.boards.board.notices.title` | criar | "Avisos do board" |
| `apps.app.pages.common.boards.board.notices.open` | criar | "Ver aviso" |
| `apps.app.pages.common.boards.board.notices.openMany` | criar | "Ver os {count} avisos" |
| `apps.app.pages.common.boards.nav.mobileMenu.description` | alterar | "Lista de boards, seções do board e itens da sua conta." |
| `components.breadcrumb.backTo` | remover, sem uso depois de 5.2 | |
| `apps.app.pages.common.boards.cycles.detail.back` | remover, só `CycleDetailClient.tsx:270` usa | |
| `apps.app.pages.common.boards.discoveries.detail.back` | remover, só `DiscoveryDetailHeader.tsx:44` usa | |

Reusadas: `apps.app.pages.navbar.homeLinkLabel`, `common.routes.platform.boards.*`, `boards.notFound.board.title`, `boards.notFound.card.title`, `account.title`, `help.title`, `runnerQueue.title`, `components.breadcrumb.label` e os quatro resumos de 5.6. Nenhum código em `apiErrors`.

## 7. Testes

### Quebram e precisam mudar

| Arquivo (`apps/app/__tests__/`) | Por quê |
|---------------------------------|---------|
| `headerBreadcrumbs.test.tsx` | Os dois primeiros casos provam o "voltar para" e o `hidden md:inline-flex`. Passam a provar a trilha inteira |
| `useFillViewport.test.tsx` | Sai com o hook |
| `detailOverlay.test.tsx` | A barra passa a usar queries. Mockar `DetailOverlayTrail`, como já faz com `CardColumnNav` |
| `liveStatusRegions.test.tsx:29,41` | Passa `backUrl`, que deixa de existir |

Devem continuar verdes, mas tocam o que muda: `boardBreadcrumb`, `pageShell` (altura da barra igual à do `Header`), `focusNotObscuredScrollPadding` (renderiza `Container` e `Navbar`), `mobileNavMenu`, `boardDetailOverlayProvider` (exige a chave única `boardDetail`), `helpClient`, `cycleDetailClient`, `newCycleClient`, `backlogAuditNotice`, `boardDispatchPause`, `boardColumnsMove`, `boardRenderCounts`. Em `apps/e2e`, `signIn.spec.ts:42` procura o link "Ir para os boards" na tela; o item novo do menu só existe com a folha aberta e só no celular, então o seletor continua único.

### Novos

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unit | `boardAncestors.test.ts` | Níveis e destinos com e sem seção; nome ausente vira "Quadro" |
| Componente | `pageTrail.test.tsx` | Último passo é `aria-current` mesmo com `href`; os outros são links; nenhum passo tem `hidden`; `onStepClick` recebe o `href` |
| Componente | `boardDetailOverlayProvider.test.tsx` (+6) | `leaveTo` para a página de baixo chama `history.back`; para outra chama `router.replace`; `basePath` se mantém ao trocar de detalhe, volta com o `popstate` e vem de `baseHref` em `openOverPage`; clique duplo chama `back` uma vez |
| Componente | `detailOverlayTrail.test.tsx` | Trilha por tipo; clique simples chama `onLeave` e cancela a navegação; Ctrl+clique não |
| Componente | `mobileNavMenu.test.tsx` (+3) | Item de início dentro e fora do board; `aria-current` só na lista; fecha ao tocar nele na própria lista |
| Componente | `boardNotices.test.tsx` | Um aviso, vários com "+N", folha com o conteúdo completo, Lista sem linha, nada sem avisos |
| Componente | `pageShell.test.tsx` (+2) | `Container fill` publica `data-fill-viewport` e o layout do painel tem o seletor (lendo o fonte, como `focusNotObscuredScrollPadding`); `PageSkeleton title={false}` |
| e2e | `apps/e2e/tests/boardFlow.spec.ts` (+1, depois do import) | A 1280 × 720 e 360 × 640, `documentElement.scrollHeight === innerHeight` no kanban e as colunas têm a mesma altura |

O e2e é o único que exige app de pé. O jsdom não calcula layout, e a cadeia de altura passa por cinco arquivos; o excesso de 16 px entrou sem nenhum unitário acusar. O fluxo já sobe tudo, então o custo é uma asserção a mais.

## 8. O que o `/test` vai percorrer

Tema claro e escuro. Viewports: 360 × 640, 390 × 844, 768 × 1024, 1280 × 700, 2560 × 1440.

### Verificar no /test

1. **Trilho rolando nos dois eixos.** Antes da mudança, numa coluna com muitos cards que tenham resultado de etapa, comparar `scrollHeight` e `clientHeight` do trilho. Depois: iguais, e `scrollTop` do trilho não sai de 0 ao rolar na diagonal com a roda do mouse. Se já eram iguais antes, a causa apontada na seção 1 está errada e o relatório diz isso.
2. **Documento do tamanho da janela** no kanban, em todos os viewports: sem aviso, com pausa, com pausa + sem runner + arquivos pulados, com filtro ativo, em board sem cards.
3. **Colunas iguais**: coluna com 20 cards, coluna vazia e faixa de Descartados com a mesma altura; título parado enquanto os cards rolam; fim da coluna sem mover `window.scrollY`.
4. **Altura da coluna a 360 × 640** com filtro ativo e um aviso (previsto ~288 px) e sem filtro (~340 px).
5. **Trilha numa linha** a 360 e 390 px em todas as rotas de 5.3, com nome de board curto e com 60 caracteres: `documentElement.scrollWidth === clientWidth`, uma linha só, link de cima com altura de 40 px ou mais, "Descobertas" sem reticências quando couber.
6. **Cada link** da tabela 5.3 leva à página que o nome diz, sem recarregar o documento (marcar `window.__probe` antes do clique).
7. **As seis linhas da tabela de 5.7**, em modal e em painel, para tarefa, ciclo e descoberta: conferir `location` depois do toque, depois do voltar e depois do avançar. Incluir detalhe aberto pelo sino sobre a Configuração, kanban com filtro na URL e detalhe que passou de página inteira para modal pelo seletor de modo.
8. **Recarregar com o modal aberto** (F5), tocar no nome do board pela trilha da página e voltar. O `history.state` pode ter guardado o `boardDetail` e reabrir o modal por cima da página inteira. O caso já existe hoje; medir e registrar.
9. **Painel a 768 px**: trilha, modos, setas e fechar numa linha, sem sobreposição.
10. **Erro de carga**: ciclo com 500, board com 500 e board 404; a trilha aparece nos três.
11. **Linha de avisos**: resumo, "+N", folha com o texto inteiro, "Retomar" fechando a folha, foco voltando ao quadro, leitor de tela anunciando a linha.
12. **Menu do celular** a 360 × 640: início no topo, 40 × 40 px, página atual em `/boards`, tudo alcançável a 360 × 553.
13. **Toque no texto do nome do app**, não no logo, em `/boards/[id]`, `/account` e `/help`.
14. **Lista** a 390 e 1280 px: rola na vertical, sem deslocamento lateral, avisos completos como antes. Alternar Kanban e Lista com a página rolada.
15. **Arrastar card** com o mouse a 1280 px e mover pelo menu: destaque da coluna, foco no menu do card movido.
16. **Esqueletos** de cada rota: o título não pula no celular.
17. **Celular deitado (844 × 390)**: a página pode rolar; nada pode sumir.

### Só aparelho real prova

- Gesto diagonal no kanban em Safari (iOS) e Chrome (Android).
- Inércia no fim da coluna e no fim do trilho; o gesto de voltar pela borda no iOS.
- Barra de endereço aparecendo e sumindo; "puxar para atualizar" a partir do cabeçalho.
- App instalado (PWA), com a área inferior do iPhone.

Emulação de toque não fecha esses itens. Sem aparelho, ficam como não verificados.

### Como produzir os estados

`pnpm seed` com o board de exemplo; "Pausar disparos" para a pausa; nenhum runner ligado para o "sem runner"; uma entrada inválida no índice do backlog para "arquivos pulados"; cards criados pelo "+" de Rascunhos para a coluna longa; resposta forçada no navegador para os erros 500.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Trilha em toda página autenticada**
  Todas as rotas da tabela 5.3 mostram a trilha descrita, em 360, 390, 768 e 1280 px. A lista de boards mostra "Boards" como página atual, sem link. As três rotas que redirecionam (`activity`, `credentials`, `members`) chegam à Configuração com a trilha dela.

- [ ] **Nome do board sempre presente**
  Dentro de um board, o nome aparece na trilha em qualquer largura. Nome longo é cortado com reticências e nunca some. Se a leitura do board falha na primeira carga, aparece "Quadro" no lugar e o link continua levando ao board.

- [ ] **Cada nível leva à página que o nome diz**
  O nome do board leva ao quadro, e "Ciclos" e "Descobertas" levam às listas. O detalhe do ciclo e o Novo ciclo têm quatro níveis; o nome do board não leva mais à lista de ciclos. O último nível é a página atual, com `aria-current="page"` e sem link.

- [ ] **Trilha numa linha a 360 px**
  A trilha não quebra linha e o documento não ganha rolagem lateral, com nome de board curto ou de 60 caracteres e título de tarefa longo. "Boards" nunca é cortado. Cada link tem 40 px ou mais de altura e de largura abaixo de 768 px.

- [ ] **Subir sem o voltar do navegador**
  A 360 e 390 px, a pessoa sai do detalhe de um ciclo e chega à lista de boards só com toques na página. O mesmo vale para tarefa, descoberta, Números, Configuração, Conta, Ajuda e Fila.

- [ ] **Trilha com erro, carregamento e 404**
  Com 500 na leitura do ciclo, da descoberta, do card ou das métricas, a trilha continua com o nome do board. Board inexistente mostra "Boards › Board não encontrado"; card inexistente mostra "Boards › board › Card não encontrado". Durante o carregamento há um esqueleto na altura da trilha.

- [ ] **Trilha no modal e no painel**
  Com o detalhe aberto em modal ou painel, a barra mostra a mesma trilha da página inteira, para tarefa, ciclo e descoberta. O seletor de modo, as setas da coluna (só na tarefa) e o fechar continuam visíveis e clicáveis a 768 px.

- [ ] **Sair do detalhe pela trilha não prende o voltar**
  Tocar num nível fecha o detalhe e mostra a página. Se era a página de baixo, o endereço volta a ser o dela, com os filtros; se era outra, o voltar leva à página que estava por baixo. Em nenhum caso o voltar reabre o detalhe fechado. Clique duplo rápido no mesmo nível não sai do app nem pula duas páginas.

- [ ] **Abrir em outra aba**
  Ctrl, Cmd ou botão do meio num nível abre a página em outra aba e deixa o detalhe aberto. Vale para a trilha da página, do modal e do painel.

- [ ] **Kanban sem rolagem da página**
  Em 360 × 640, 390 × 844, 1280 × 700 e 2560 × 1440, a altura do documento é igual à da janela, com e sem aviso, com filtro ativo e em board sem cards. Trilha, busca e filtros ficam parados. Em janelas mais baixas que os pisos de altura a página pode rolar, e nenhum conteúdo some.

- [ ] **Colunas com a mesma altura**
  Uma coluna com 20 cards, uma vazia e a faixa de Descartados têm a mesma altura. O título fica parado e os cards rolam por dentro. Abrir a faixa de Descartados mantém a altura.

- [ ] **Um eixo por área**
  O trilho só tem rolagem horizontal (`scrollHeight` igual a `clientHeight`) e o corpo da coluna só tem vertical. Chegar ao fim dos cards não move a página nem o trilho. Num celular real, o gesto diagonal segue um eixo; sem aparelho, esse ponto fica como não verificado.

- [ ] **Avisos numa linha no celular**
  Abaixo de 768 px, no kanban, um ou vários avisos ocupam uma linha de 40 px, com "+N" para os demais. O toque abre a folha com o texto completo e as ações de cada aviso. "Retomar" encerra a pausa e, se era o único aviso, a folha e a linha somem.

- [ ] **Avisos no desktop**
  A partir de 768 px, os avisos aparecem completos acima do quadro. Se não couberem com o piso das colunas, a área de avisos rola por dentro e a página não rola.

- [ ] **Visão Lista como antes**
  A Lista rola na vertical, sem deslocamento lateral, com os avisos completos em qualquer largura. Alternar para Kanban com a página rolada mostra o quadro inteiro, do topo.

- [ ] **Início no menu do celular**
  O primeiro item depois do fechar leva a `/boards`, dentro e fora de um board. Na lista de boards ele tem `aria-current="page"` e o toque só fecha o menu. Em Novo board ele não aparece como página atual. Os itens cabem ou rolam dentro da folha numa tela baixa.

- [ ] **Logo e nome do app levam aos boards**
  Tocar no logo ou no texto do nome leva a `/boards` em toda página autenticada, no celular e no computador. A área de toque tem 40 px de altura.

- [ ] **Papéis e temas**
  Leitor, operador e mantenedor veem a mesma trilha e o mesmo menu. O leitor não vê "Retomar" na folha de avisos. Tudo é legível em tema claro e escuro.

- [ ] **Nada muda fora do pedido**
  Largura das colunas, cores, conteúdo dos cards, arrastar com o mouse, mover pelo menu e o foco depois de mover seguem iguais. As páginas que não são o kanban continuam com rolagem normal.

## 10. Blueprint técnico

Contrato, rota, persistência, schema Zod, `queryKeys` e formulários: não se aplicam. Os trechos de código estão nas seções 5.2, 5.5 e 5.7.

### Arquivos

```
apps/app/shared/components/ui/
  PageTrail.tsx                  novo
  Header.tsx                     usa PageTrail
  Container.tsx                  prop fill
  pageLayout.ts                  classes do modo fill
  PageSkeleton.tsx               prop title
  MobileNavMenu.tsx              item de início, overflow
  Navbar.tsx                     h-9 → h-10 no link da marca
A/layout.tsx                     has-[[data-fill-viewport]]
A/(pages)/account|help|runners/queue  *Client.tsx: breadcrumbs
B/(components)/
  boardAncestors.ts              novo
  BoardBreadcrumb.tsx            usa PageTrail e boardAncestors
  DetailOverlayTrail.tsx         novo
  DetailOverlay.tsx              barra com a trilha
  BoardDetailOverlayProvider.tsx basePath e leaveTo
  detailOverlayContext.ts        basePath no estado
  BoardNotices.tsx               novo
  BacklogAuditNotice.tsx         condição e título exportados
  BoardColumns.tsx, BoardColumn.tsx  altura e eixos
  DiscoveryDetailHeader.tsx      sai o link repetido
  useFillViewport.ts             apagado
B/(pages)/[id]/
  BoardClient.tsx                fill, BoardNotices, espaçamento
  loading.tsx, not-found.tsx
  cards/[slug]/CardDetailClient.tsx, CardNotFoundHeader.tsx (novo), not-found.tsx
  cycles/BoardCyclesClient.tsx, cycles/new/NewCycleClient.tsx, cycles/[cycleId]/CycleDetailClient.tsx
  discoveries/BoardDiscoveriesClient.tsx, discoveries/[discoveryId]/DiscoveryDetailClient.tsx
  metrics/BoardMetricsClient.tsx, settings/BoardSettingsClient.tsx
packages/internationalization/translations/
  components/ui/breadcrumb.ts, apps/app/pages/common/boards.ts
apps/e2e/tests/boardFlow.spec.ts
apps/app/CLAUDE.md               seção Páginas: PageTrail e Container fill
```

`leaveTo` é passado a `DetailOverlay` por prop (`onLeave`), como `onClose`; não precisa entrar no contexto.

### Ordem de implementação

1. Chaves novas de i18n, para o app compilar durante o desenvolvimento.
2. `PageTrail`, `boardAncestors`, `Header`, `BoardBreadcrumb`; testes.
3. Páginas, 404 e esqueletos; remoção do link repetido da descoberta.
4. `basePath`, `leaveTo`, `DetailOverlayTrail`, barra do detalhe; testes.
5. `Container fill`, layout, `BoardScreen`, `BoardColumns`, `BoardColumn`; remoção do hook. Smoke da altura a 360 × 640 e 1280 × 700 antes de seguir.
6. `BoardNotices`; testes.
7. `MobileNavMenu` e `Navbar`; testes.
8. Remoção das chaves órfãs, e2e e `apps/app/CLAUDE.md`.

### Commits sugeridos

1. `feat(app): show one breadcrumb on every page at any width`
2. `feat(app): add the breadcrumb to the detail modal and panel`
3. `feat(app): fit the kanban to the window with one scroll axis per area`
4. `feat(app): collapse board notices into one line on phones`
5. `feat(app): link the mobile menu back to the boards list`
6. `feat(internationalization): add board notice copy and drop unused back labels`
7. `test(e2e): assert the kanban never scrolls the page`
8. `docs(app): document the page trail and the fill container`
9. `docs(features): preciso-que-voce-melhore-a`

`BoardClient.tsx` entra em 1, 3 e 4. Se separar por trecho der mais trabalho que clareza, junte 3 e 4 e diga isso na mensagem.

### Env e infra

Nenhuma variável, índice, regra ou serviço. Rollback é reverter os commits; não há dado gravado.

### Riscos e raio de impacto

| Risco | Alcance | Mitigação |
|-------|---------|-----------|
| O seletor `has-` no layout afeta outra página | Todas as autenticadas | Só vale com `data-fill-viewport`, que só o kanban publica. Item 14 confere a Lista |
| Um elo da cadeia flex sem `min-h-0` estica a página | Kanban | Teste e2e de altura e smoke no passo 5 |
| `Link` no lugar de `<a>` muda o comportamento de quem dependia da recarga | Toda trilha | Os outros links do app já navegam assim; item 6 |
| `leaveTo` com o `pathname` do Next atrasado | Modal e painel | A comparação usa `window.location` gravado na abertura, não o `usePathname`; item 7 |
| Avisos grandes no desktop viram uma área rolável | Kanban a partir de 768 px | Só quando não cabem com o piso de 288 px |
| "Retomar" passa a custar dois toques no celular | Kanban no celular | Aceito para a linha única; decisão 12 |
| Coluna baixa com a barra do navegador num aparelho de 640 px | Kanban no celular | Piso de 192 px; item 4 mede |

## 11. Decisões tomadas sem você

| # | Decisão | Alternativa descartada | Regra | Tipo |
|---|---------|------------------------|-------|------|
| 1 | Uma peça nova (`PageTrail`) desenha a trilha; `Header` e `BoardBreadcrumb` ficam como molduras | Fundir os dois e reescrever o cabeçalho de seis telas | `policy` (corrigir na raiz) | técnica |
| 2 | Corte da trilha: "Boards" inteiro, nome do board até metade ou um terço, página atual cede primeiro | Rolagem lateral dentro da trilha, ou menu "…" com os níveis do meio | `spec` (decisão 1) | produto |
| 3 | A lista de boards mostra "Boards" como página atual, sem link | Esconder a trilha nessa página | `repo_pattern` | produto |
| 4 | Se o nome do board não carregou, mostrar "Quadro" | Buscar o nome na lista de boards, com outra leitura | `repo_pattern` | produto |
| 5 | Incluir a trilha nos 404 do board e do card | Deixar só o botão de voltar que já existe | `spec` ("toda página autenticada") | produto |
| 6 | Links da trilha com `next/link` | Manter `<a>` e recarregar a página | `policy` (defeito no caminho) | técnica |
| 7 | Remover o link "Descobertas" repetido no topo do detalhe da descoberta | Manter, com o voltar preso no modal | `policy` (defeito no caminho) | produto |
| 8 | No modal e no painel, a trilha segue o tipo do detalhe, não a página de origem | Trocar "Ciclos" por outra seção conforme a origem | `spec` (tabela de trilhas) | produto |
| 9 | Sair do detalhe com `history.back()` para a página de baixo e `router.replace` para as outras | Sempre `router.push`, que deixa o detalhe no histórico | `spec` | técnica |
| 10 | Altura por cadeia flex com `h-dvh`, removendo `useFillViewport` | Corrigir a conta do hook e baixar o mínimo | `policy` (corrigir na raiz) | técnica |
| 11 | Piso de coluna de 192 px no celular e 288 px no desktop; abaixo disso a página rola | Travar a página sempre e cortar conteúdo em janelas baixas | `least_impact` | produto |
| 12 | Todos os avisos numa linha só no celular, com "+N" e folha inferior com o texto e as ações | Uma linha por aviso, que com quatro avisos toma 200 px | `spec` (decisão 3) | produto |
| 13 | Linha resumida só no kanban; a Lista mantém os avisos completos | Aplicar nos dois modos | `spec` (Lista intacta) | produto |
| 14 | No desktop, avisos que não cabem rolam numa área própria | Encolher as colunas até sumirem | `least_impact` | produto |
| 15 | Sem `touch-action` nem trava de eixo por JavaScript | Listener de `touchmove` com `preventDefault` | `least_impact` | técnica |
| 16 | Manter o "puxar para atualizar" do navegador fora das colunas | `overscroll-behavior: none` no `<html>` também no toque | `repo_pattern` (`globals.css`) | produto |
| 17 | Nome acessível do item de início: "Ir para os boards", igual ao da marca | Chave nova "Início" | `repo_pattern` | produto |
| 18 | Fila aparece na trilha como "Fila", o título atual da página | Mudar o título para "Fila de runners" | `least_impact` | produto |
| 19 | Um teste e2e de altura do documento | Só o `/test` manual | `policy` (medir antes de afirmar) | técnica |

## 12. Perguntas em aberto

Nenhuma.

## 13. Referências não lidas

Nenhuma. O card não tem anexo, comentário nem link externo.
