# Plano — Melhora na visualização dos cards

- **Spec:** [`specs/features/melhora-na-visualizacao-dos-cards.md`](../../../../specs/features/melhora-na-visualizacao-dos-cards.md) (aprovada no board)
- **Branch:** `feat/melhora-na-visualizacao-dos-cards`
- **Execução:** modo board dentro de um ciclo; as decisões estão em [Decisões tomadas sem você](#decisões-tomadas-sem-você)

---

# Etapa 1 — Análise

## 1. Contexto da tarefa

A spec junta quatro ajustes na forma de ver os cards:

1. A miniatura de 48×32 sai da Lista (`BoardListView.tsx:241-248`) e o Kanban ganha uma capa larga no topo de cada
   card que tem imagem (`BoardCardItem.tsx:213-255` hoje não tem nenhuma).
2. A capa passa a ser a **primeira** imagem enviada ao card. Hoje cada upload sobrescreve `coverImage`
   (`card-event.repository.ts:337-341`), então a capa é sempre a mais recente.
3. O detalhe do card ganha dois botões, seta para cima e seta para baixo, que levam ao card anterior e ao
   seguinte da mesma coluna, na ordem do Kanban. No celular o detalhe abre sempre em página e o seletor de modo
   some.
4. O seletor de modo passa a reabrir o detalhe aberto no modo escolhido. Hoje, na página inteira, ele só grava a
   preferência (`DetailModeSwitch.tsx:45-53`) e o `CardDetailClient` não passa `onChange`
   (`CardDetailClient.tsx:702-704`), então nada muda na tela.

**Objetivo observável:** no Kanban, todo card com imagem mostra uma capa de 120 px de altura; na Lista nenhum
mostra; as setas percorrem a coluna e param nas pontas; em tela estreita o detalhe abre em página sem seletor;
trocar o modo com um detalhe aberto mostra o mesmo detalhe no modo novo na hora.

**Fora de escopo (da spec):** escolher a capa à mão, navegar entre colunas ou na Lista com as setas, atalhos de
teclado, capa em ciclos e descobertas. Também fica fora: miniatura gerada no servidor (a capa baixa o print
original; ver Riscos) e contador "3 de 7" ao lado das setas.

**Corte de MVP:** a spec já define. Este plano mantém o corte e acrescenta uma correção no mesmo componente: o
seletor também está nas páginas de ciclo e descoberta (`CycleDetailClient.tsx:267`,
`DiscoveryDetailClient.tsx:159`) com o mesmo defeito, e a correção entra no componente compartilhado (D11).

### 1.1 Fontes

| Fonte | Lida | O que trouxe |
|-------|------|--------------|
| Spec `melhora-na-visualizacao-dos-cards` | sim | Problema, corte, perguntas com recomendação |
| Pedido original no card | sim (via orquestrador) | Mesmo conteúdo da spec; "canto superior dos cartões" = topo do detalhe |
| `docs/design/README.md` | sim | Não tem referência de capa nem de navegação entre cards. Card no quadro: estado em selo e borda (`README.md:100-105`); celular: colunas em lista vertical (`:110`) |
| `docs/board/SCREENS.md` | sim | Nenhuma tela cobre capa ou setas; a referência do detalhe é `CardDetail` |
| Uizze (`find_ui_references`) | não | MCP pago e opcional; o plano segue os playbooks e os tokens do design system, sem referência visual externa |

Nenhuma referência ficou sem ler.

## 2. Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Só o comentário de `CardCoverImageDTO` (`types/board/card.ts:85`) muda de "mais recente" para "primeira"; nenhum campo novo |
| `apps/api` | Função pura `coverAfterUpload` no `card.mapper.ts`; `appendImageArtifact` grava `coverImage` só quando o card ainda não tem capa válida |
| `apps/app` | `CardCover` no `BoardCardItem`; `BoardListView` sem miniatura; `CardColumnNav` + função pura `columnNeighbors`; `useOpenDetail` força página no celular; `DetailModeSwitch` some no celular e reabre o detalhe; `BoardDetailOverlayProvider` ganha `openOverPage`; `DetailOverlay` troca `location.assign` por `location.replace` |
| `packages/internationalization` | `board.card.cover` reescrita; `cardDetail.columnNav.previous/next` novas |
| Infra/env | Nenhuma |

**Papel no board:** tudo aqui é leitura e navegação. Qualquer papel que abre o board (owner, maintainer,
operator, viewer) vê a capa e usa as setas. Nenhuma ação de escrita nova sai da tela.

**Genérico ou específico:** específico do produto, fica em `apps/*`. `useIsMobile` já existe no design system
(`packages/design-system/hooks/useMediaQuery.ts:88-90`).

## 3. Dados (Firestore)

### 3.1 Documento

Nenhum campo novo. O card já guarda `coverImage` como caminho, não como URL:

```ts
// card.mapper.ts:573-584: forma lida do documento
type CardCoverImageRecord = { eventId: string; contentType: ArtifactImageType; label: string | null };
```

A URL é assinada em cada leitura por `presentCard` (`card-artifact-image.ts:49-63`), com validade de 12 h
(`:13-21`). Então guardar a primeira imagem não cria link que expira no documento: o que fica gravado é o
`eventId`, e o caminho no bucket sai de `artifactImagePath` (`:24-30`).

### 3.2 Regra "primeira imagem elegível"

Hoje o upload segue esta ordem (`apps/api/app/(routes)/agent/artifacts/route.ts:61-96`): reserva o `eventId`,
grava o arquivo no bucket e só então chama `appendImageArtifact`, que roda numa transação que **já lê o card**
(`card-event.repository.ts:326`) para conferir a run e o limite de uploads. Basta decidir a capa com o
`current` que a transação já leu:

- card sem `coverImage` válido → grava a imagem nova como capa;
- card com capa válida → não toca no campo.

Não precisa de transação nova nem de leitura extra. Dois uploads simultâneos no mesmo card escrevem os dois no
documento do card (`artifactUploads`, `updatedAt`), então o Firestore repete a transação que perdeu a corrida, e
na repetição ela já enxerga a capa da primeira.

"Válida" segue o mesmo critério da leitura: `toCoverImage` (`card.mapper.ts:573-584`) descarta capa sem
`eventId` ou com tipo fora de PNG, JPEG e WebP. A função nova reaproveita essa validação.

"Com URL de prévia disponível", na spec, vale na leitura: se o bucket recusar a assinatura, `presentCard`
devolve o card sem capa (`card-artifact-image.ts:36-47`) e o app não reserva espaço. Não existe fallback para a
segunda imagem (D4).

### 3.3 Dados existentes

Cards que já têm capa mantêm a que está gravada, que é a mais recente até hoje. A regra nova vale a partir do
próximo upload de um card sem capa. Sem migração (D1). Nenhum caminho apaga artefato de imagem hoje
(`deleteObjectQuietly` só roda no upload recusado, `route.ts:93-95`), então a capa gravada não aponta para
arquivo removido pelo próprio board.

### 3.4 Leituras

A capa não custa leitura nova: vem no card que a lista já devolve.

A navegação precisa da lista de cards dentro do detalhe:

| Situação | De onde vem a lista | Custo |
|----------|---------------------|-------|
| Modal ou painel (board montado embaixo) | cache que o `BoardClient` já observa (`BoardClient.tsx:439`) | zero |
| Página, aberta a partir do board | cache + cursor guardado (`QueryProvider.tsx:33-36`) | leitura incremental; revisão igual responde "sem mudança" |
| Página, recarregada direto na URL | `useListBoardCards` sem cursor | 5 + N leituras uma vez, depois incremental |

O detalhe passa a observar `useListBoardCards`, como o `DiscoveryDetailClient` já faz (`:58`). Enquanto houver
run ativa na lista, isso soma um GET de cards a cada 15 s no modo página. Pelo corte da `firestore-read-budget`,
esse GET sem mudança custa no máximo 2 leituras. Não entra prefetch da lista no servidor do detalhe
(`cards/[slug]/page.tsx:26-51`): o `page.tsx` do servidor não tem o cursor do cliente e leria todos os cards a
cada abertura (D7).

## 4. Contrato e API

### 4.1 `@repo/sdk`

Só documentação:

```ts
// packages/sdk/src/types/board/card.ts:85
/** The first picture a stage uploaded to the card (cards covered before that rule keep the newest); `url` is a short-lived link. */
export type CardCoverImageDTO = { eventId: string; label: string | null; url: string };
```

Ninguém quebra: o tipo e o campo `CardDTO.coverImage` (`:140-141`) ficam iguais.

### 4.2 Rota

N/A. `POST /agent/artifacts` mantém método, guard (`requireAgentApi`), validação e respostas. O que muda é o
efeito colateral no card.

### 4.3 Persistência

- `apps/api/(shared)/mappers/card.mapper.ts`: exporta `coverAfterUpload(stored: unknown, uploaded:
  CardCoverImageRecord): CardCoverImageRecord | null`. Devolve `uploaded` quando `toCoverImage(stored)` é `null`
  e `null` quando o card já tem capa válida.
- `card-event.repository.ts:337-341`: o `transaction.update` só leva `coverImage` quando `coverAfterUpload`
  devolve um valor.
- Comentário do método (`:304-307`) passa a dizer que a imagem vira capa só se o card ainda não tiver uma.

### 4.4 Erros

Nenhum `error.code` novo. Nenhuma entrada nova em `apiErrors`.

## 5. Front-end (`apps/app`)

### 5.1 Capa no Kanban

- `CardCoverThumbnail.tsx` vira `CardCover.tsx`. Mantém o estado `failedUrl` (`CardCoverThumbnail.tsx:17-20`):
  link que falha não renderiza nada e o card não reserva espaço.
- Forma: `<div className="relative h-30 w-full overflow-hidden rounded-sm border border-border bg-muted">` com
  `next/image` em `fill`, `object-cover object-top`, `unoptimized`, `draggable={false}`, `sizes="24rem"`. É o mesmo
  padrão da galeria do detalhe (`ArtifactImageGallery.tsx:67-81`). `h-30` no Tailwind 4 é 7,5 rem, 120 px.
- Altura fixa e não `aspect-video max-h-30`: a coluna tem no mínimo 18 rem no desktop e
  `min(20rem, 100vw - 3rem)` no celular (`BoardColumn.tsx:135`). Descontado o padding da coluna e do card, a
  largura útil mínima fica perto de 250 px, e 16:9 disso dá cerca de 140 px. O teto de 120 px vale em toda largura
  real, então a altura fixa produz o mesmo resultado com menos CSS e garante a mesma altura em todos os cards (D2).
- Posição: primeiro filho do `Card`, acima da linha do título, dentro do padding (`p-3`). Assim a borda de estado
  (falhou, aguardando você, `BoardCardItem.tsx:221-224`) continua visível em volta.
- A capa não é link; quem abre o card continua sendo o título (`BoardCardItem.tsx:241-253`). `draggable={false}`
  impede que o arraste nativo pegue a imagem em vez do card.
- `NotReadyCards` não usa `BoardCardItem`, então "Não prontas" continua sem capa. A coluna de descartados usa e
  ganha capa.

### 5.2 Lista sem imagem

Remover o import (`BoardListView.tsx:27`) e o bloco `card.coverImage ? <CardCoverThumbnail …/>` (`:241-248`).

### 5.3 Navegação na coluna

**Ordem.** O Kanban monta as colunas com `groupCardsByColumn(cards, board.config)` (`BoardClient.tsx:467-470`,
`groupCardsByColumn.ts:67-143`) e não tem filtro nem busca que esconda card da coluna: a busca é um diálogo
(`BoardSearchDialog.tsx`). Duas exceções na tela:

- "Não prontas" desenha os cards por grupo (`NotReadyCards.tsx:173`, `notReadyGroups.ts:44-53`), não na ordem
  de `notReady` (`groupCardsByColumn.ts:85-87`). A navegação ali segue os grupos achatados.
- Descartados ficam numa faixa dobrada (`DiscardedColumn.tsx:15-18`) e os grupos de "Não prontas" são
  recolhíveis. As duas dobras são estado só da tela do board; o detalhe não as conhece e inclui esses cards (D6).

**Função pura** `columnNeighbors(cards, current, config)` em `boards/(components)/columnNeighbors.ts`:

1. troca na lista o card de mesmo `slug` pelo `current` (o card do detalhe é lido por slug e pode estar mais novo
   que a lista); se não estiver na lista, acrescenta;
2. agrupa com `groupCardsByColumn`;
3. acha a coluna que contém o `slug`; em "Não prontas", reordena com `groupNotReadyCards(...).flatMap`;
4. devolve `{ previous: CardDTO | null; next: CardDTO | null }`.

**Componente** `CardColumnNav` em `boards/(components)/CardColumnNav.tsx`, props `{ boardId, slug, embedded,
boardsDictionary }`. Lê `useFindBoardById`, `useFindBoardCardBySlug` (mesmas chaves do detalhe, sem leitura
nova) e `useListBoardCards`. Desenha dois `Button size="icon-sm" variant="ghost"` com `ChevronUpIcon` e
`ChevronDownIcon`, `aria-label` e `Tooltip` com o texto do dicionário:

| Situação | Botão | Ação |
|----------|-------|------|
| Sem vizinho, ou lista ainda carregando | `disabled` | nenhuma |
| Página inteira | `asChild` com `Link replace prefetch={false}` | `router` troca a entrada do histórico |
| Modal ou painel (`embedded`) | `asChild` com `Link` + `onClick={onDetailClick(target, href)}` | `overlay.open`, que já usa `replaceState` com o overlay aberto (`BoardDetailOverlayProvider.tsx:47-48`) |

Com `replace` nos dois casos, Voltar sempre leva para onde a pessoa estava antes de abrir o primeiro card,
normalmente o board (D8). `prefetch={false}` evita que o Next pré-carregue as duas rotas vizinhas a cada card
aberto.

**Onde aparece:**

- Página inteira: em `actions` do `PageHeader` (`CardDetailClient.tsx:694-706`), depois dos controles de
  execução e antes do seletor. No celular o seletor some e as setas ficam.
- Modal e painel: na `OverlayToolbar` (`DetailOverlay.tsx:61-108`), só quando `overlay.target.kind === "card"`,
  num grupo sempre visível ao lado do seletor: `[seletor] [↑ ↓] … [Abrir em página inteira] [×]`. A toolbar não
  remonta ao trocar de card (só o corpo tem `key={overlay.href}`, `:141`), então o foco fica no botão clicado.

### 5.4 Celular

- `useOpenDetail` (`useOpenDetail.ts:17-28`) passa a usar `useIsMobile` de
  `@repo/design-system/hooks/useMediaQuery`: `opensInOverlay = mode !== "page" && !isMobile && context !== null`.
  Clique em card, busca e "Nova spec" (`NewSpecDialogHost.tsx:44`, `BoardSearchDialog.tsx:201`) navegam para a
  página. A preferência gravada não muda.
- `useIsMobile` do `useMediaQuery.ts` usa `useSyncExternalStore` e já acerta no primeiro render do cliente. O de
  `hooks/useMobile.ts` começa em `false` e só corrige num efeito; não serve aqui (D12).
- `DetailModeSwitch` ganha `hidden md:flex` no `ToggleGroup`. Some no celular nas três páginas de detalhe; a
  toolbar do overlay já escondia (`DetailOverlay.tsx:75`).
- Overlay já aberto quando a janela cruza 768 px continua aberto. O modal já ocupa a tela inteira abaixo de `md`
  (`DetailOverlay.tsx:151`).

### 5.5 Seletor reabre o detalhe

`DetailOverlay.tsx:124` só desenha o overlay quando há `overlay` e o modo não é página. Na página inteira o
`overlay` é `null`, e nada pede ao provider para abrir. Correção em duas direções:

**Página → modal ou painel.** O provider vive no layout do board (`[id]/layout.tsx:18`) e envolve também a
página do detalhe, então o contexto existe ali. Ele ganha:

```ts
openOverPage: (target: DetailTarget, href: string, baseHref: string) => void;
```

1. guarda `{ target, href, basePath }` num ref pendente;
2. chama `router.replace(baseHref)`; a entrada do detalhe vira a do board;
3. no efeito de `pathname` (`BoardDetailOverlayProvider.tsx:70-84`), quando `pathname === basePath` e há
   pendência, limpa o ref e chama `open(target, href)`; o `pushState` deixa a URL do card de novo, agora com o
   board embaixo.

Histórico resultante: `[…, board, card (overlay)]`. Voltar fecha o overlay e mostra o board. Se a rota mudar
para outro caminho antes de chegar ao `basePath`, a pendência é descartada.

`DetailModeSwitch` recebe `reopen?: { target: DetailTarget; href: string; baseHref: string }` e, ao escolher
modal ou painel, chama `context.openOverPage(...)` depois de `storeDetailOpenMode`. As três páginas passam:

| Página | `target` | `baseHref` |
|--------|----------|------------|
| Card (`CardDetailClient.tsx:702`) | `{ kind: "card", slug }` | `routes.boards.detail(id).url` |
| Ciclo (`CycleDetailClient.tsx:267`) | `{ kind: "cycle", cycleId }` | `routes.boards.cycles(id).url` |
| Descoberta (`DiscoveryDetailClient.tsx:159`) | `{ kind: "discovery", discoveryId }` | `routes.boards.discoveries(id).url` |

A `baseHref` de cada uma é a tela de onde o overlay daquele tipo abre hoje (board, lista de ciclos,
`DiscoveryHistory`).

**Modal ou painel → página.** Hoje `window.location.assign(overlay.href)` (`DetailOverlay.tsx:132-134`) acrescenta
uma entrada com a mesma URL da entrada do overlay. Voltar dali cai na entrada antiga do card, de outro
documento: ou recarrega o mesmo card, ou o bfcache devolve o board com a URL do card. Troca para
`window.location.replace(overlay.href)`, e Voltar vai direto ao board (D10).

**Modal ↔ painel.** Já funciona: o `DetailOverlay` lê o modo com `useSyncExternalStore`
(`detailOpenPreference.ts:46-52`) e redesenha.

### 5.6 Estados

| Tela | Objeto principal | Estados |
|------|------------------|---------|
| Kanban | card com capa | carregando: skeleton atual do board; vazio: card sem imagem não reserva espaço; erro: link quebrado some (`onError`); cheio: capa de 120 px em todo card com imagem |
| Detalhe | setas da coluna | carregando: setas desabilitadas até a lista chegar; vazio: card sozinho na coluna, as duas desabilitadas; erro: falha na lista deixa as setas desabilitadas e o detalhe segue; cheio: as duas ativas no meio da coluna |

Componentes reutilizados: `Card`, `Button`, `Tooltip` e `ToggleGroup` do `@repo/design-system`; `next/image` como
na galeria. Direção visual: a da `design-overhaul`, sem cor, fonte ou acento novos. Motion: nenhuma animação
nova. A capa entra junto com o card, que já tem `fade-in`/`zoom-in` ao chegar (`BoardCardItem.tsx:218-219`).

## 6. i18n

Bloco `boards` em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board: { card: {
    cover: "Capa de {title}",               // era "Print mais recente de {title}" (:446)
} },
cardDetail: {
    columnNav: {
        previous: "Card anterior nesta coluna",
        next: "Próximo card nesta coluna",
    },
},
```

Sem `apiErrors` novo.

## 7. Autorização e segurança

- Nada muda no guard. A capa é assinada no servidor, com o caminho derivado de ids da API
  (`card-artifact-image.ts:23-30`); o agente não escolhe o caminho.
- A navegação só leva a cards que a lista do board já devolveu para quem está logado. A página de destino passa
  pelo mesmo guard de sempre (`requireBoardApi` no GET do card).
- `router.replace(baseHref)` e `location.replace(href)` usam URLs montadas por `COMMON_ROUTES` e pelo provider,
  nunca vindas de conteúdo do card.

## 8. Testes (Vitest)

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `apps/api/__tests__/cardArtifactImage.test.ts` | unit | `coverAfterUpload`: sem capa grava a nova; capa válida devolve `null`; capa com `contentType` fora da lista ou sem `eventId` é trocada pela nova. O caso "signs the newest picture" muda de nome |
| `apps/api/__tests__/cardCover.emulator.test.ts` (novo) | emulador | Dois `appendImageArtifact` na mesma run deixam `coverImage.eventId` com o primeiro. Prova que a transação usa o `current` lido do documento real; o teste da rota (`agentArtifactRoute.test.ts:76`) mocka o repositório e o unit não toca no Firestore |
| `apps/app/__tests__/columnNeighbors.test.ts` (novo) | unit | meio da coluna; primeiro (`previous` null); último (`next` null); card sozinho; card que a lista ainda mostra em outra coluna (vale o `current`); card ausente da lista; Tasks por `order`; Rascunhos do mais novo; "Não prontas" na ordem dos grupos; etapa removida do `board.yml` |
| `apps/app/__tests__/boardCardItem.test.tsx` | componente | capa com `alt` "Capa de …", `src` da URL e `draggable="false"`; card sem `coverImage` sem `img`; `fireEvent.error` remove a capa e o título continua |
| `apps/app/__tests__/boardListView.test.tsx` | componente | os dois testes de capa (`:284-326`) viram um: card com `coverImage` não renderiza `img` na Lista |
| `apps/app/__tests__/cardColumnNav.test.tsx` (novo) | componente | hrefs dos vizinhos; desabilitado nas pontas e com a lista vazia; `embedded` chama `overlay.open` com o vizinho; clique com Ctrl/Meta não abre overlay |
| `apps/app/__tests__/useOpenDetail.test.tsx` | hook | com `useIsMobile` `true` e modo modal, o clique navega (sem `preventDefault`) e `openDetail` devolve `false` |
| `apps/app/__tests__/boardDetailOverlayProvider.test.tsx` | componente | `openOverPage` chama `router.replace(baseHref)`; ao `pathname` chegar no base, faz `pushState` com o href do card e abre o overlay; caminho diferente descarta a pendência |
| `apps/app/__tests__/detailModeSwitch.test.tsx` (novo) | componente | escolher modal com `reopen` grava o modo e chama `openOverPage`; sem `reopen` só grava; escolher página não chama |
| `apps/app/__tests__/detailOverlay.test.tsx` | componente | escolher página no seletor da toolbar chama `window.location.replace`; setas aparecem para card e não para ciclo |

Preparação: o jsdom não tem `matchMedia`, e `useOpenDetail` passa a lê-lo em todo componente que abre detalhe
(card, Lista, busca, ciclos). Entra um stub em `apps/app/vitest.setup.ts` com `matches: false`, no mesmo molde do
`ResizeObserver` que já está lá (`vitest.setup.ts:1-12`). Testes que precisam do celular mockam
`@repo/design-system/hooks/useMediaQuery`.

## 9. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`. Prints de card produzidos como na
`board-flow-reliability`: token de run de `pnpm --filter api agent-token` e `POST /agent/artifacts` com PNG.

| # | Fluxo | Como produzir | Esperado |
|---|-------|---------------|----------|
| F1 | Capa no Kanban | card A recebe print 1 e depois print 2; card B sem print | A mostra o print 1; B sem espaço vazio; altura medida de 120 px em todas as capas, em colunas de larguras diferentes |
| F2 | Lista sem imagem | mesma base, visão Lista | nenhum `img` nas linhas |
| F3 | Link quebrado | bloquear a URL do storage no navegador ou gravar `coverImage` com `eventId` inexistente no emulador | capa some, card inteiro, sem espaço reservado |
| F4 | Setas no modo página | abrir o card do meio de uma coluna com 3 ou mais | ↑ e ↓ seguem a ordem vista no Kanban; desabilitadas nas pontas; depois de duas navegações, Voltar leva ao board |
| F5 | Setas em modal e painel | mesmo card com o modo trocado | o corpo troca, a toolbar fica; Voltar fecha e mostra o board |
| F6 | Colunas especiais | Tasks, Rascunhos, "Não prontas" (se o seed tiver), Descartados | ordem igual à da tela em cada uma |
| F7 | Seletor, página → modal e painel | card aberto em página, escolher Janela | board embaixo e modal com o mesmo card na hora; URL do card; Voltar mostra o board |
| F8 | Seletor, modal → página | card em modal, escolher Página inteira | página carrega; Voltar vai ao board, sem repetir o card |
| F9 | Seletor em ciclo e descoberta | detalhe de ciclo e de descoberta em página, escolher Janela | overlay sobre a lista de ciclos e de descobertas |
| F10 | Celular (375 px) | preferência gravada = modal; abrir card no Kanban | página inteira; sem seletor; setas visíveis e funcionando; ao voltar para 1280 px a preferência ainda é modal |
| F11 | Recarga direta | recarregar a URL de um card em modo página | setas desabilitadas até a lista chegar e depois ativas; um GET de cards na carga |
| F12 | Custo | card em execução, detalhe em página aberto | GET de cards a cada 15 s respondendo "sem mudança" quando nada mudou |

Tudo em tema claro e escuro; F1, F4, F7 e F10 também em 375 px. Telas tocadas: Kanban, Lista, detalhe do card
(página, modal, painel), detalhe de ciclo e de descoberta (só o seletor).

Nada depende de infra externa. A assinatura real do GCS em produção fica 🔒, como já ficou na
`board-flow-reliability`.

## 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Capa no card do Kanban**
  Todo card do Kanban cujo `coverImage` chega com URL mostra uma capa no topo, na largura do card, com 120 px de
  altura e `object-fit: cover` alinhada ao topo. Cards de colunas com larguras diferentes têm a mesma altura de
  capa, no desktop e no celular. Card sem `coverImage` não reserva espaço. A capa não é link e não atrapalha o
  arraste do card.

- [ ] **Capa com link quebrado**
  Quando a imagem falha ao carregar (link expirado, objeto ausente, storage fora), a capa some e o card continua
  com título, selos e menu. Nenhum ícone quebrado ou espaço vazio fica no lugar. Uma URL nova numa leitura
  seguinte volta a mostrar a capa.

- [ ] **Lista sem imagem**
  A visão Lista não mostra miniatura em nenhuma linha, mesmo para cards com `coverImage`. O resto da linha
  (posição, título, resultado, selos, menu) fica como está.

- [ ] **Primeira imagem vira a capa**
  Num card sem capa, o primeiro print enviado por `POST /agent/artifacts` vira a capa. Os prints seguintes,
  nesta run ou em outras, não trocam a capa. Dois uploads ao mesmo tempo deixam como capa o que terminou a
  transação primeiro. Upload recusado (`AGENT_RUN_CLOSED`, `AGENT_ARTIFACT_LIMIT_REACHED`) não mexe na capa.

- [ ] **Cards antigos mantêm a capa**
  Cards que já tinham `coverImage` antes da mudança continuam com a mesma capa, sem migração. Capa gravada com
  tipo inválido ou sem `eventId` é tratada como ausente, e o próximo upload a substitui.

- [ ] **Setas no detalhe percorrem a coluna**
  No detalhe do card, ↑ abre o card de cima e ↓ o de baixo, na ordem em que o Kanban mostra a coluna. Em Tasks a
  ordem é a da fila; em Rascunhos, do mais novo; em "Não prontas", a ordem dos grupos; nas etapas, por
  `movedAt`. Cards em colunas dobradas na tela (Descartados, grupos de "Não prontas") entram na sequência.

- [ ] **Setas nas pontas e sem lista**
  No primeiro card da coluna ↑ fica desabilitada; no último, ↓. Card sozinho na coluna tem as duas
  desabilitadas. Enquanto a lista de cards carrega, ou se ela falhar, as duas ficam desabilitadas e o resto do
  detalhe funciona.

- [ ] **Setas respeitam o modo**
  Em página inteira, a seta troca a página e substitui a entrada do histórico; em modal e painel, troca o card
  dentro do overlay sem fechar. Nos dois casos Voltar leva para onde a pessoa estava antes de abrir o primeiro
  card. Ctrl/Cmd+clique abre o vizinho em nova aba.

- [ ] **Card que mudou de coluna**
  Se o card aberto mudou de coluna e a lista ainda não percebeu, as setas usam a coluna atual do card, que vem da
  leitura por slug. Card que não está na lista é tratado como parte da coluna dele.

- [ ] **Celular abre em página**
  Abaixo de 768 px, abrir um card (pelo Kanban, pela Lista, pela busca, ao criar uma spec) leva à página inteira,
  mesmo com modal ou painel gravado. O seletor de modo não aparece no detalhe de card, ciclo ou descoberta. As
  setas aparecem. A preferência gravada não muda.

- [ ] **Seletor reabre: página para modal ou painel**
  Com um card aberto em página, escolher Janela ou Painel lateral mostra na hora o board com o mesmo card no
  overlay, com a URL do card. Voltar fecha o overlay e mostra o board. O mesmo vale para ciclo (sobre a lista de
  ciclos) e descoberta (sobre a lista de descobertas).

- [ ] **Seletor reabre: modal ou painel para página**
  Com o detalhe em modal ou painel, escolher Página inteira carrega a página do mesmo detalhe, substituindo a
  entrada do histórico. Voltar leva ao board, sem passar pelo mesmo card de novo. Trocar entre modal e painel
  redesenha o overlay sem navegar.

- [ ] **Textos pelo dicionário**
  O `alt` da capa ("Capa de {title}") e os `aria-label`/tooltips das setas ("Card anterior nesta coluna",
  "Próximo card nesta coluna") vêm do dicionário. Nenhum texto novo solto em JSX.

---

# Etapa 2 — Blueprint técnico

## Contrato

```ts
// packages/sdk/src/types/board/card.ts: só o comentário muda
/** The first picture a stage uploaded to the card (cards covered before that rule keep the newest); `url` is a short-lived link. */
export type CardCoverImageDTO = { eventId: string; label: string | null; url: string };
```

```ts
// apps/app/.../boards/(components)/detailOverlayContext.ts
export type DetailOverlayContextValue = {
    overlay: DetailOverlayState | null;
    open: (target: DetailTarget, href: string) => void;
    close: () => void;
    openOverPage: (target: DetailTarget, href: string, baseHref: string) => void;
};
```

```ts
// apps/app/.../boards/(components)/columnNeighbors.ts
export type ColumnNeighbors = { previous: CardDTO | null; next: CardDTO | null };
export function columnNeighbors(cards: readonly CardDTO[], current: CardDTO, config: BoardConfig): ColumnNeighbors;
```

## Documento (card) antes e depois de dois uploads

```jsonc
// depois do 1º upload num card sem capa
{ "coverImage": { "eventId": "evA", "contentType": "image/png", "label": "Quadro, tema claro" },
  "artifactUploads": { "runId": "run1", "count": 1 } }
// depois do 2º upload: coverImage igual, só o contador sobe
{ "coverImage": { "eventId": "evA", "contentType": "image/png", "label": "Quadro, tema claro" },
  "artifactUploads": { "runId": "run1", "count": 2 } }
```

## Pseudo-diffs

```diff
// apps/api/(shared)/mappers/card.mapper.ts
+export function coverAfterUpload(
+    stored: unknown,
+    uploaded: CardCoverImageRecord
+): CardCoverImageRecord | null {
+    return toCoverImage(stored) === null ? uploaded : null;
+}
```

```diff
// apps/api/(shared)/repositories/card-event.repository.ts (appendImageArtifact)
-            transaction.update(cardRef, {
-                coverImage: { eventId, ...image },
+            const cover = coverAfterUpload(current?.coverImage, { eventId, ...image });
+            transaction.update(cardRef, {
+                ...(cover ? { coverImage: cover } : {}),
                 artifactUploads: { runId: write.runId, count: count + 1 },
                 updatedAt: at,
             });
```

```diff
// BoardCardItem.tsx
+import { CardCover } from "./CardCover";
 …
         >
+            {card.coverImage ? (
+                <CardCover
+                    alt={fillMessage(cardCopy.cover, { title: card.title })}
+                    cover={card.coverImage}
+                />
+            ) : null}
             <div className="flex items-start gap-2">
```

```tsx
// CardCover.tsx (substitui CardCoverThumbnail.tsx)
export function CardCover({ cover, alt }: CardCoverProps) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    if (failedUrl === cover.url) return null;
    return (
        <div className="relative h-30 w-full shrink-0 overflow-hidden rounded-sm border border-border bg-muted">
            <Image alt={alt} className="object-cover object-top" draggable={false} fill
                onError={() => setFailedUrl(cover.url)} sizes="24rem" src={cover.url} unoptimized />
        </div>
    );
}
```

```diff
// BoardListView.tsx
-import { CardCoverThumbnail } from "./CardCoverThumbnail";
 …
-                {card.coverImage ? (
-                    <CardCoverThumbnail … />
-                ) : null}
```

```diff
// useOpenDetail.ts
+import { useIsMobile } from "@repo/design-system/hooks/useMediaQuery";
 …
     const mode = useDetailOpenMode();
+    const isMobile = useIsMobile();
     const context = useContext(DetailOverlayContext);
-    const opensInOverlay = mode !== "page" && context !== null;
+    const opensInOverlay = mode !== "page" && !isMobile && context !== null;
```

```diff
// BoardDetailOverlayProvider.tsx
+    const router = useRouter();
+    const pendingRef = useRef<(DetailOverlayState & { basePath: string }) | null>(null);
+    const openOverPage = useCallback((target: DetailTarget, href: string, baseHref: string) => {
+        pendingRef.current = { target, href, basePath: baseHref.split(QUERY_OR_HASH)[0] };
+        router.replace(baseHref);
+    }, [router]);
 …
     useEffect(() => {
         const pathnameChanged = previousPathname.current !== pathname;
         previousPathname.current = pathname;
+        const pending = pendingRef.current;
+        if (pending && pathnameChanged) {
+            pendingRef.current = null;
+            if (pending.basePath === pathname) {
+                open(pending.target, pending.href);
+                return;
+            }
+        }
         const current = overlayRef.current;
 …
-    }, [pathname, update]);
+    }, [open, pathname, update]);
-    const value = useMemo(() => ({ overlay, open, close }), [overlay, open, close]);
+    const value = useMemo(() => ({ overlay, open, close, openOverPage }), [overlay, open, close, openOverPage]);
```

`QUERY_OR_HASH` hoje é privado em `detailOverlayContext.ts:19`; exportar ou expor um `pathOfHref(href)` ao lado
de `isSameDetailPath`. A condição `pathnameChanged` cobre o caso de a pessoa já estar no `basePath`: o
`router.replace` não muda o caminho e a pendência ficaria presa. Na prática o seletor de página inteira só existe
fora do `basePath`.

```diff
// DetailModeSwitch.tsx
 type DetailModeSwitchProps = {
     boardsDictionary: BoardsDictionary;
     onChange?: (mode: DetailOpenMode) => void;
+    /** The detail shown full page, reopened over `baseHref` when an overlay mode is picked. */
+    reopen?: { target: DetailTarget; href: string; baseHref: string };
 };
 …
+    const overlayContext = useContext(DetailOverlayContext);
 …
-                className="h-8 gap-0.5 rounded-md bg-muted p-0.5"
+                className="hidden h-8 gap-0.5 rounded-md bg-muted p-0.5 md:flex"
                 onValueChange={(next) => {
                     const picked = DETAIL_OPEN_MODES.find((item) => item === next);
                     if (picked) {
                         storeDetailOpenMode(picked);
                         onChange?.(picked);
+                        if (picked !== "page" && reopen && overlayContext) {
+                            overlayContext.openOverPage(reopen.target, reopen.href, reopen.baseHref);
+                        }
                     }
                 }}
```

Conferir no `/develop` se o `ToggleGroup` aceita `hidden` na raiz sem que a classe `flex` da própria variante
ganhe a ordem do `cn`. Se ganhar, envolver num `<div className="hidden md:block">`, como a toolbar já faz.

```diff
// CardDetailClient.tsx (página inteira)
                         actions={
                             <>
                                 {headerActionsOf(board, card, boardsDictionary, onCommand)}
+                                <CardColumnNav boardId={id} boardsDictionary={boardsDictionary} embedded={false} slug={slug} />
                                 <DetailModeSwitch
                                     boardsDictionary={boardsDictionary}
+                                    reopen={{
+                                        target: { kind: "card", slug },
+                                        href: routes.boards.card(id, slug).url,
+                                        baseHref: routes.boards.detail(id).url,
+                                    }}
                                 />
```

`CycleDetailClient.tsx:267` e `DiscoveryDetailClient.tsx:159` recebem o mesmo `reopen`, com a tabela da
seção 5.5.

```diff
// DetailOverlay.tsx
 function OverlayToolbar({ boardId, overlay, onClose, onPage }) {
 …
-        <div className="flex items-center justify-end gap-2 border-b px-4 py-2 md:justify-between">
-            <div className="hidden md:block">
-                <DetailModeSwitch … />
-            </div>
+        <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
+            <div className="flex items-center gap-2">
+                <div className="hidden md:block"><DetailModeSwitch … /></div>
+                {overlay.target.kind === "card" ? (
+                    <CardColumnNav boardId={boardId} boardsDictionary={boardsDictionary} embedded slug={overlay.target.slug} />
+                ) : null}
+            </div>
 …
             onPage={() => {
-                window.location.assign(overlay.href);
+                window.location.replace(overlay.href);
             }}
```

```tsx
// CardColumnNav.tsx (esqueleto)
export function CardColumnNav({ boardId, slug, embedded, boardsDictionary }: CardColumnNavProps) {
    const { data: board } = useFindBoardById(boardId);
    const { data: card } = useFindBoardCardBySlug(boardId, slug);
    const { data: cards } = useListBoardCards(boardId);
    const { onDetailClick } = useOpenDetail();
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const navCopy = boardsDictionary.cardDetail.columnNav;
    const { previous, next } = board && card && cards.length > 0
        ? columnNeighbors(cards, card, board.config)
        : { previous: null, next: null };
    // um NavButton por direção: Button disabled sem vizinho; Button asChild + Link com
    // replace={!embedded}, prefetch={false} e onClick={embedded ? onDetailClick(target, href) : undefined}
}
```

`useListBoardCards` devolve `data ?? []` (`useListBoardCards.tsx:79`), então "lista vazia" cobre o carregamento.

```diff
// apps/app/vitest.setup.ts
+window.matchMedia ??= ((query: string) => ({
+    matches: false, media: query, onchange: null,
+    addListener: () => undefined, removeListener: () => undefined,
+    addEventListener: () => undefined, removeEventListener: () => undefined,
+    dispatchEvent: () => false,
+})) as unknown as typeof window.matchMedia;
```

O `globalErrorLocale.test.tsx:13` sobrescreve `window.matchMedia` com o próprio stub; o `??=` do setup não
interfere.

## Arquivos a tocar

| Arquivo | Mudança |
|---------|---------|
| `packages/sdk/src/types/board/card.ts` | comentário de `CardCoverImageDTO` |
| `apps/api/(shared)/mappers/card.mapper.ts` | `coverAfterUpload` exportada |
| `apps/api/(shared)/repositories/card-event.repository.ts` | capa só sem capa válida; comentário do método |
| `apps/api/__tests__/cardArtifactImage.test.ts` | casos de `coverAfterUpload` |
| `apps/api/__tests__/cardCover.emulator.test.ts` | novo |
| `apps/app/.../boards/(components)/CardCoverThumbnail.tsx` → `CardCover.tsx` | capa larga |
| `apps/app/.../boards/(components)/BoardCardItem.tsx` | renderiza `CardCover` |
| `apps/app/.../boards/(components)/BoardListView.tsx` | remove a miniatura |
| `apps/app/.../boards/(components)/columnNeighbors.ts` | novo |
| `apps/app/.../boards/(components)/CardColumnNav.tsx` | novo |
| `apps/app/.../boards/(components)/useOpenDetail.ts` | `useIsMobile` |
| `apps/app/.../boards/(components)/detailOverlayContext.ts` | `openOverPage` no tipo; helper de caminho |
| `apps/app/.../boards/(components)/BoardDetailOverlayProvider.tsx` | `openOverPage` + pendência |
| `apps/app/.../boards/(components)/DetailModeSwitch.tsx` | `reopen`, some no celular |
| `apps/app/.../boards/(components)/DetailOverlay.tsx` | setas na toolbar; `location.replace` |
| `apps/app/.../[id]/cards/[slug]/CardDetailClient.tsx` | setas + `reopen` |
| `apps/app/.../[id]/cycles/[cycleId]/CycleDetailClient.tsx` | `reopen` |
| `apps/app/.../[id]/discoveries/[discoveryId]/DiscoveryDetailClient.tsx` | `reopen` |
| `apps/app/vitest.setup.ts` | stub de `matchMedia` |
| `apps/app/__tests__/*` | ver seção 8 |
| `packages/internationalization/translations/apps/app/pages/common/boards.ts` | `cover` reescrita; `cardDetail.columnNav` |

## Ordem de implementação e commits

1. `docs(sdk): describe the card cover as its first picture` (comentário do SDK).
2. `feat(api): keep the first uploaded picture as the card cover` (mapper, repositório, testes unit e emulador).
3. `feat(app): show the card cover on the kanban and drop it from the list` (`CardCover`, `BoardCardItem`,
   `BoardListView`, testes).
4. `feat(app): open card details full page on mobile` (`useOpenDetail`, seletor oculto, stub de `matchMedia`,
   teste).
5. `fix(app): reopen the open detail when its mode changes` (provider, seletor, `DetailOverlay`, três páginas,
   testes).
6. `feat(app): step through the cards of a column from the detail` (`columnNeighbors`, `CardColumnNav`, toolbar,
   página, testes).
7. `feat(internationalization): card cover and column navigation copy`.
8. `docs(features): melhora-na-visualizacao-dos-cards`.

Os commits 3 a 6 dependem das chaves do 7 para o typecheck; o `/develop` escreve tudo junto e o `/review` ordena
os commits, como manda `git-commits.md`.

## Env e configuração

Nenhuma variável nova. `next.config.ts:21-38` já lista o bucket; a capa usa `unoptimized` e não depende disso.

## Riscos

- **Peso das imagens no Kanban.** A capa baixa o print original (até 3 MiB cada) sem redimensionar, porque a URL
  assinada muda a cada leitura e o otimizador do Next não teria cache útil. O `next/image` carrega com
  `loading="lazy"` por padrão, então só as capas visíveis baixam. Board com muitos cards com print pesa mais. Se
  incomodar, a saída é gerar miniatura no upload (fora do corte).
- **URL que muda a cada leitura.** Já registrado como 🔒 na `board-flow-reliability`: em produção cada card
  alterado volta com URL nova e a capa é baixada de novo. Agora a capa aparece em todos os cards do Kanban, então
  o efeito fica mais visível.
- **Board lento ao reabrir em overlay.** Página → modal faz uma navegação real para o board
  (`[id]/page.tsx:26-46`, que lê todos os cards no servidor). Entre o board aparecer e o overlay abrir pode haver
  um quadro sem overlay. O `/test` mede.
- **Ordem de efeitos do Next.** O `pushState` do `open` roda num efeito depois de o Next confirmar o
  `router.replace`. O Next grava o histórico dele num `useInsertionEffect`, que roda antes. O teste do provider
  cobre a sequência com o roteador mockado; a ordem real só o `/test` confirma (F7).
- **Histórico.** Com `replace` nas setas, a pessoa não volta ao card anterior pelo Voltar. Foi escolhido para o
  Voltar não ficar preso numa sequência de cards; se o uso pedir o contrário, a troca é um booleano.
- **Leituras no modo página.** Um GET de cards a mais a cada 15 s enquanto há run ativa, no detalhe em página.
  Custo "sem mudança" de até 2 leituras (`firestore-read-budget`).

## Verificar no `/test`

- F7 e F8: histórico real do navegador depois de trocar de modo (Voltar e Avançar).
- F1: altura medida das capas em 1280 px e 375 px, nos dois temas.
- F10: preferência gravada intacta depois de usar o celular.
- F12: cadência e resposta do GET de cards no detalhe em página.

## Decisões tomadas sem você

| # | decisão | regra |
|---|---------|-------|
| 1 | Cards que já têm capa mantêm a gravada (a mais recente até hoje); a regra da primeira imagem vale a partir do próximo upload de card sem capa; sem migração. (produto) | `spec` |
| 2 | Capa com altura fixa de 120 px (`h-30`), largura do card dentro do padding, `object-cover object-top`. Equivale ao 16:9 com teto de 120 px da spec em toda largura real de coluna. (produto) | `spec` |
| 3 | Setas só no detalhe, não no card do Kanban. (produto) | `spec` |
| 4 | "Primeira" é a primeira imagem gravada enquanto o card não tem capa válida, decidida na transação que já existe; se a assinatura dessa imagem falhar, o card fica sem capa naquela leitura, sem cair para a segunda. | `least_impact` |
| 5 | Texto alternativo da capa vira "Capa de {title}", porque cards antigos ainda mostram a imagem mais recente. (produto) | `least_impact` |
| 6 | Ordem das setas = `groupCardsByColumn` (e grupos achatados em "Não prontas"); colunas e grupos dobrados na tela entram na sequência, porque a dobra é estado só da tela do board e o Kanban não tem filtro. | `repo_pattern` |
| 7 | O detalhe usa `useListBoardCards` como o `DiscoveryDetailClient`, sem prefetch da lista no servidor. | `repo_pattern` |
| 8 | Setas substituem a entrada do histórico (página: `Link replace`; overlay: `replaceState` do provider) e usam `prefetch={false}`. | `least_impact` |
| 9 | Página → modal/painel: `openOverPage` no provider faz `router.replace` para a tela de origem e abre o overlay quando o caminho chega lá. | `repo_pattern` |
| 10 | Modal/painel → página: `location.replace` no lugar de `location.assign`, para Voltar não repetir o card. | `least_impact` |
| 11 | A correção do seletor vale para card, ciclo e descoberta, porque o defeito está no componente compartilhado. | `policy` |
| 12 | Celular = `useIsMobile` de `useMediaQuery.ts` (< 768 px, certo no primeiro render), não o de `useMobile.ts`. Overlay já aberto ao cruzar o breakpoint continua aberto. | `least_impact` |
| 13 | O seletor some no celular por CSS dentro do próprio `DetailModeSwitch`. | `least_impact` |
| 14 | Stub de `matchMedia` no `vitest.setup.ts`, como o de `ResizeObserver`. | `repo_pattern` |
| 15 | Setas desabilitadas enquanto a lista carrega ou se ela falhar; sem mensagem de erro própria. | `least_impact` |
| 16 | Card aberto que a lista ainda mostra em outra coluna: vale a coluna do card lido por slug. | `least_impact` |
| 17 | Um teste de emulador para a gravação da capa, porque o teste da rota mocka o repositório e o unit não toca no Firestore. | `repo_pattern` |

## Pendências de infra

Nenhuma.

## Perguntas em aberto

Todas decididas pela escada do ciclo; ficam aqui para revisão.

1. **Capa dos cards existentes:** manter a gravada ou recalcular para a primeira? Decidido: manter, sem migração
   (D1, recomendação da spec).
2. **Altura da capa:** 16:9 com teto de cerca de 120 px? Decidido: 120 px fixos, que é o mesmo resultado em toda
   largura de coluna (D2). O `/test` pode ajustar.
3. **Navegação também no card do Kanban?** Decidido: só no detalhe (D3).
4. **Voltar depois de usar as setas:** voltar ao board (escolhido) ou passar por cada card visitado? Decidido:
   board (D8).
5. **Correção do seletor em ciclo e descoberta:** entra junto (D11). Se a intenção era só card, basta não passar
   `reopen` nas duas páginas.
