# Plano: busca no board com atalho de teclado

Spec de origem: [`specs/features/adicionar-uma-barra-de-pesquisa.md`](../../../../specs/features/adicionar-uma-barra-de-pesquisa.md),
aprovada no board. O problema, o corte de MVP, o "Fora do corte" e as quatro respostas da spec são decisão de
produto e este plano não os reabre. Ele responde o **como**. A análise rodou em modo board dentro de um ciclo,
sem ninguém no teclado: as decisões técnicas seguiram a escada `.claude/cycle-policy.md` → spec → padrão do repo →
menor impacto e estão listadas em "Decisões tomadas sem você".

Base: branch `feat/adicionar-uma-barra-de-pesquisa`, a partir de `main` em `eb2cffde`.

## Etapa 1: análise

### 1. Contexto

O board não tem busca. Para abrir um card a pessoa rola colunas ou a visão Lista; para abrir uma descoberta ou
um ciclo, entra na seção e procura na tabela. A feature acrescenta uma paleta de busca aberta por `⌘K` (macOS)
ou `Ctrl+K` (demais sistemas), ou por um campo na `BoardSectionNav`, que acha cards, descobertas e ciclos do
board aberto e navega até a página do item escolhido.

Tudo roda no cliente, sobre as listas que o app já lê. Não há mudança em `@repo/kanban-contract`, `@repo/sdk`,
`apps/api`, Firestore nem env.

**Corte de MVP** (o da spec, sem mudança):

1. `⌘K`/`Ctrl+K` abrem a busca em qualquer tela de um board; `Esc` fecha.
2. Campo compacto na `BoardSectionNav` com o atalho escrito ao lado; no celular vira um ícone de lupa.
3. Três grupos (cards, descobertas, ciclos), só do board aberto, com um ícone por tipo.
4. Card casa por título e slug e mostra a coluna atual. Descoberta casa pelo rótulo do foco e pelo contexto e
   mostra foco, data e status. Ciclo casa pelos títulos das specs e mostra data, status e as specs (ou a
   quantidade).
5. `Enter` ou clique abre a página do item e fecha a busca; setas navegam.
6. Sem texto, os mais recentes de cada grupo; sem resultado, estado vazio.
7. Nenhuma rota nova; todo texto vem do dicionário.

**Fora de escopo** (da spec): busca no texto da spec, nos comentários ou na linha do tempo; ações na paleta;
busca entre boards; a tecla `/`; propostas de descoberta como resultado.

**Correção de um fato da spec.** A spec diz que a `BoardSectionNav` "aparece em todas as telas do board". Ela
aparece em sete telas: quadro (`BoardClient.tsx:217`), ciclos (`cycles/BoardCyclesClient.tsx:118`), descobertas
(`discoveries/BoardDiscoveriesClient.tsx:63`), detalhe da descoberta
(`discoveries/[discoveryId]/DiscoveryDetailClient.tsx:77`), membros (`members/BoardMembersClient.tsx:87`),
configuração (`settings/BoardSettingsClient.tsx:92`) e credenciais (`credentials/BoardCredentialsClient.tsx:111`).
O detalhe do card (`cards/[slug]/CardDetailClient.tsx`), o detalhe do ciclo (`cycles/[cycleId]/CycleDetailClient.tsx`)
e o novo ciclo (`cycles/new/NewCycleClient.tsx`) não têm a navegação de seções. O plano monta a busca num layout
que cobre as dez telas, então o atalho funciona em todas; o campo visível aparece só nas sete que têm a
navegação (decisão D2).

### 1.1 Fontes lidas

| Fonte | O que trouxe |
|-------|--------------|
| `specs/features/adicionar-uma-barra-de-pesquisa.md` | Corte, fora do corte, riscos e as quatro respostas |
| `.claude/cycle-policy.md` | Escada de decisão; zero dependência nova; escopo em `apps/*` |
| `docs/features/firestore-read-budget/spec.md` | Custo de leitura por rota; staleTime e pausa de polling por foco já existentes |
| `packages/design-system/components/ui/command.tsx`, `kbd.tsx`, `dialog.tsx` | Primitivos da paleta; `CommandDialog` não repassa props ao `Command` |
| Hooks `useListBoardCards`, `useListBoardDiscoveries`, `useListBoardCycles`, `useFindBoardById` | Chaves de cache, `enabled`, polling |
| `discoveryLabels.ts`, `DiscoveryHistory.tsx`, `DiscoveryStatusBadge.tsx`, `CycleStatusBadge.tsx`, `BoardCyclesClient.tsx`, `stageColumnName.ts`, `boardColumnTitle.ts`, `groupCardsByColumn.ts` | Rótulos de foco, status e coluna que a busca reaproveita |
| `packages/internationalization/translations/apps/app/pages/common/boards.ts` | Chaves existentes reaproveitáveis e onde entra o bloco novo |
| `docs/design/README.md` | Não tem referência de busca nem de paleta; a direção visual segue os tokens do design system |

### 2. Apps impactados, papel e dependências

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum; usa `boardCard.listChanges`, `boardDiscovery.list`, `boardCycle.list` e `board.findById` como estão |
| `apps/api` | nenhum |
| `apps/app` | layout novo em `boards/(pages)/[id]/`, provider + diálogo + gatilho da busca, função pura de itens, campo na `BoardSectionNav`, helper de plataforma do atalho |
| `packages/design-system` | nenhum (ver D4) |
| `packages/internationalization` | bloco `search` em `boards.ts` |
| Infra/env | nenhum |

**Papel no board.** Todo papel que abre o board (owner, maintainer, operator, viewer) pode buscar: a busca só lê
o que as telas de lista já mostram para qualquer papel. A proteção continua na API: `requireBoardApi` nas rotas
de cards, descobertas e ciclos. Nenhuma ação de escrita sai da busca.

**Genérico ou do produto?** Do produto. Os itens, rótulos e rotas são do domínio do board, então tudo fica em
`apps/app`.

### 3. Dados (Firestore)

N/A para escrita: nenhuma coleção, campo ou índice novo.

**Leituras.** A busca reaproveita as consultas e o cache do React Query. O `QueryProvider` define
`staleTime` de 60 s e `gcTime` de 5 min (`apps/app/shared/providers/QueryProvider.tsx:12-13`) e mantém o cursor
dos cards para sempre (`:34-36`). O que cada tela já tem em cache ao abrir a busca:

| Tela | Cards | Descobertas | Ciclos |
|------|-------|-------------|--------|
| Quadro | prefetch (`[id]/page.tsx:31-47`) e observado | lê ao abrir | lê ao abrir |
| Ciclos | lê ao abrir | lê ao abrir | prefetch (`cycles/page.tsx:32`) |
| Novo ciclo | prefetch (`cycles/new/page.tsx:30`) | lê ao abrir | prefetch (`:34`) |
| Descobertas | lê ao abrir | prefetch (`discoveries/page.tsx:32`) | lê ao abrir |
| Detalhe do card, do ciclo, da descoberta, membros, configuração, credenciais | lê ao abrir | lê ao abrir | lê ao abrir |

"Lê ao abrir" quer dizer: a primeira abertura da busca naquela tela dispara a leitura da lista; aberturas
dentro de 60 s não leem de novo. A leitura de cards é a incremental de `fetchBoardCards`
(`useListBoardCards.tsx:16-40`): com o cursor guardado, uma revisão igual custa a resposta "sem mudança"; sem
lista em cache, lê todos os cards. Descobertas e ciclos não têm leitura incremental: cada leitura busca a lista
inteira (`discovery.repository.ts:72`, `cycle.repository.ts:91`, citados na spec).

Para o custo ficar só com quem usa a busca, as três listas são lidas por um componente que só existe com o
diálogo aberto (D5). Fechada a busca, os observadores somem e nenhum polling extra continua rodando.

### 4. Contrato `@repo/sdk`

N/A. Os DTOs já têm o que a busca precisa:

| Item | Campo | Origem |
|------|-------|--------|
| Card | `slug`, `title`, `lane`, `stageKey`, `ready`, `updatedAt` | `packages/sdk/src/types/board/card.ts:83-129` |
| Descoberta | `id`, `focus`, `context`, `status`, `counts.pending`, `createdAt` | `packages/sdk/src/types/board/discovery.ts:40-56` |
| Ciclo | `id`, `items[].title`, `items[].slug`, `status`, `startedAt`, `createdAt` | `packages/sdk/src/types/board/cycle.ts:12-37` |
| Nome das etapas | `config.stages[].column` | `BoardDTO.config` (`packages/sdk/src/types/board/board.ts:36`) via `useFindBoardById` |

### 5. API

N/A. Nenhuma rota, guard, schema ou `error.code` novo. Erros de leitura das listas chegam com os códigos que
já existem e já têm copy em `apiErrors`.

### 6. Front (`apps/app`)

#### 6.1 Onde a busca é montada

Um `layout.tsx` novo em `boards/(pages)/[id]/` envolve as dez telas do board com o `BoardSearchProvider`
(client). O layout é Server Component: lê o `id` dos `params` e o `user-agent` dos headers, e passa ao provider
`boardId` e `isApplePlatform`. O provider guarda o estado `open`, registra o atalho em `window` e renderiza o
diálogo. O gatilho da `BoardSectionNav` abre a busca pelo contexto do provider.

Por que layout e não dentro da `BoardSectionNav`: a navegação não existe em três telas (seção 1), e a spec pede
o atalho "em qualquer tela de um board". O layout também persiste entre navegações dentro do board, então o
listener não é recriado a cada troca de tela. Layout não é rota: nenhuma URL nova.

#### 6.2 Atalho

Padrão de referência: o atalho da sidebar do design system (`packages/design-system/components/ui/sidebar.tsx:119-132`),
`keydown` em `window` com `preventDefault`.

- macOS e iOS: `metaKey` + `k`. Demais: `ctrlKey` + `k`. Sem `altKey` nem `shiftKey`. A tecla comparada é
  `event.key.toLowerCase() === "k"`.
- O modificador depende da plataforma para não roubar o `Ctrl+K` do macOS, que nos campos de texto apaga até o
  fim da linha.
- Ignora `event.isComposing` (IME) e `event.repeat`.
- Alterna: abre se fechado, fecha se aberto. `Esc` fecha pelo próprio `Dialog` do Radix.
- `preventDefault` só dentro do handler. O listener só recebe a tecla quando o documento tem foco, então o
  `Ctrl+K` do Firefox continua funcionando quando o foco está na barra do navegador (risco listado na spec).

**Plataforma sem mismatch de hidratação.** O rótulo do atalho (`⌘ K` ou `Ctrl K`) é decidido no servidor pelo
`user-agent`, no mesmo molde de `apps/app/lib/server/boardViewMode.ts` (helper em `lib/server/` + função pura em
`shared/lib/`). O servidor e o cliente renderizam o mesmo texto e não há troca depois de montar. A regra do
`apps/app/CLAUDE.md` ("estado de UI resolvido no servidor") vale aqui pelo mesmo motivo.

#### 6.3 Diálogo e filtragem

`CommandDialog` (`command.tsx:30-59`) renderiza o `Command` sem repassar props (`:53`), então não aceita
`shouldFilter={false}`. O diálogo da busca compõe `Dialog` + `DialogContent` + `Command` + `CommandInput` +
`CommandList` + `CommandGroup` + `CommandItem` + `CommandEmpty` direto, com `DialogTitle`/`DialogDescription`
em `sr-only` vindos do dicionário (D4).

A filtragem é própria, numa função pura, com `shouldFilter={false}` no `Command` (D6):

- normaliza texto com `normalize("NFD")`, remove marcas combinantes (`/[̀-ͯ]/g`, o mesmo recurso que
  `packages/kanban-contract/src/discovery.ts:135` usa) e passa para minúsculas;
- quebra a consulta em palavras; o item casa quando **todas** aparecem no texto pesquisável dele;
- mantém a ordem de recência dentro do grupo, com ou sem texto;
- limita cada grupo a 5 itens sem texto e a 8 com texto.

O `cmdk` continua cuidando das setas, do `Enter` (`onSelect`) e do item destacado. O `value` de cada
`CommandItem` é único por tipo: `card:<slug>`, `discovery:<id>`, `cycle:<id>`.

#### 6.4 Itens por tipo

| Tipo | Ícone (`lucide-react`) | Texto pesquisável | Linha principal | Linha secundária | Ordem "recentes" | Destino |
|------|------|------|------|------|------|------|
| Card | `FileTextIcon` | `title` + `slug` | `title` | coluna atual | `updatedAt` desc | `routes.boards.card(id, slug)` (`paths.ts:34-39`) |
| Descoberta | `CompassIcon` | rótulo do foco (`focusInline[focus]` e `detail.focus`) + `context` | `detail.focus` ("Foco em produto") | `context` (uma linha, cortada) quando não vazio | `createdAt` desc | `routes.boards.discovery(id, discoveryId)` (`paths.ts:71-77`) |
| Ciclo | `RepeatIcon` | títulos e slugs de `items` | títulos das specs juntados com `, ` (uma linha, cortada) | quantidade de specs | `createdAt` desc | `routes.boards.cycle(id, cycleId)` (`paths.ts:78`) |

À direita de cada item, em texto pequeno e esmaecido: card sem meta extra; descoberta `data · status`; ciclo
`data · status`. A data usa `useFormatDisplayDateTime` (`apps/app/shared/lib/formatDisplayDateTime.ts:37`),
o mesmo formato das telas de lista.

**Coluna do card**, reaproveitando chaves e helpers existentes:

| Situação | Rótulo | Fonte |
|----------|--------|-------|
| `lane === "drafts"` | `board.columns.drafts` | `boards.ts:151` |
| `lane === "tasks"` e `ready` | `board.columns.tasks` | `boards.ts:154`; regra em `groupCardsByColumn.ts:69-72` |
| `lane === "tasks"` e não `ready` | `board.notReady.title` ("Não prontas") | `boards.ts:180-181` |
| `lane === "stage"` com etapa no `board.yml` | `stageColumnName(config, stageKey, …)` | `stageColumnName.ts:5-16` |
| `lane === "stage"` com etapa removida | `board.columns.removedStage` | `boards.ts:158` |
| `lane === "done"` | `board.columns.done` | `boards.ts:156` |

**Status da descoberta.** Um helper novo `discoveryStatusText(discovery, copy)` em `discoveryLabels.ts`, na
mesma ordem do `DiscoveryStatusBadge.tsx:16-35`: viva (`isDiscoveryLive`) → `status.running`; com pendentes →
`status.pending` com a contagem; `failed` → `status.failed`; senão `status.done` (`boards.ts:625-630`). O badge
devolve `null` no último caso, por isso a busca usa texto e não o badge (D8).

**Status e data do ciclo.** `cycles.status[status]` (`boards.ts:419-424`); data `startedAt ?? createdAt`;
quantidade `cycles.list.specsCountOne` / `specsCount` (`boards.ts:409-410`), igual a
`BoardCyclesClient.tsx:75-79`.

**Descoberta viva.** A busca leva ao detalhe mesmo quando a descoberta ainda roda. O histórico não liga a
descoberta viva (`DiscoveryHistory.tsx:70-71`), mas o detalhe trata esse estado com o texto `detail.waiting`
(`boards.ts`, bloco `discoveries.detail`). Ver D9.

#### 6.5 Estados do diálogo

| Estado | O que aparece |
|--------|---------------|
| Abrindo numa tela sem as listas em cache | grupos que já têm dado aparecem; enquanto alguma lista carrega e nenhum item casa, a linha `search.loading` |
| Sem texto | até 5 itens recentes de cada grupo; grupo vazio não aparece |
| Texto sem resultado | `CommandEmpty` com `search.empty` e a consulta digitada |
| Board sem cards, descobertas nem ciclos | `search.emptyBoard` |
| Falha ao ler uma das listas | os grupos que leram aparecem; abaixo, `search.partialError` |

#### 6.6 Gatilho na `BoardSectionNav`

O `<nav>` passa a ter uma linha flex: a lista de abas atual (`flex-1 min-w-0`, mantendo rolagem e máscara de
fade) e, à direita, o `BoardSearchTrigger` (`shrink-0`).

- `sm` para cima: botão com cara de campo (borda, `SearchIcon`, texto `search.trigger`, `Kbd` com o atalho),
  largura fixa (`sm:w-44 lg:w-56`), altura alinhada às abas (`sm:h-9`).
- Abaixo de `sm`: só a lupa, alvo de 40 px (`h-10 w-10`, igual à altura das abas no celular, `BoardSectionNav.tsx:108`).
- A troca é só por classes responsivas (`hidden sm:inline-flex`), sem `useIsMobile`, para não divergir entre
  servidor e cliente.
- `aria-label={search.triggerAria}` e `aria-keyshortcuts` (`Meta+K` no macOS, `Control+K` nos demais).
- Fora do provider (testes que renderizam a navegação sozinha), `useBoardSearch()` devolve `null` e o gatilho
  não renderiza.

Seleção de um item: `setOpen(false)` e `router.push(href)` (`useRouter` de `next/navigation`).

### 7. i18n

Bloco novo `search` em `commonBoardsPageTranslations["pt-br"]`, ao lado de `nav` (`boards.ts:117`). O resto vem
de chaves que já existem (tabela da seção 6.4). Árvore na Etapa 2.

### 8. Autorização e segurança

Nada muda no servidor. A busca não cria caminho novo de leitura: usa as mesmas actions do SDK, com os guards de
board de sempre. `boardId` vem do segmento da URL; trocar o id na URL só leva a ler as listas de outro board se a
API autorizar, como em qualquer tela. A busca não renderiza HTML do usuário: `context` e títulos entram como
texto do React.

### 9. Testes

Todos em `apps/app/__tests__/`, no nível mais barato. Nenhum exige emulador ou app de pé.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `boardSearchItems.test.ts` | unit (função pura) | coluna do card nos seis casos da tabela 6.4; status da descoberta nos quatro casos; título e meta do ciclo; normalização (`configuracao` casa `Configuração`, maiúsculas); várias palavras exigem todas; card casa pelo slug; descoberta casa pelo rótulo do foco e pelo contexto; ciclo casa pelo título de uma das specs; limite 5 sem texto e 8 com texto; ordem de recência |
| `shortcutPlatform.test.ts` | unit | `isApplePlatform` com user agents de macOS, iPhone, iPad, Windows, Linux, Android e string vazia |
| `boardSearch.test.tsx` | componente (testing-library + jsdom) | `Ctrl+K` abre o diálogo (fora da Apple) e `⌘K` abre na Apple; `Ctrl+K` na Apple e `Ctrl+Shift+K` não abrem; o gatilho abre; `Esc` fecha; digitar filtra e `Enter` chama `router.push` com a URL do card; antes de abrir, os hooks de descobertas e ciclos não foram chamados; o `Kbd` mostra `⌘ K` ou `Ctrl K` conforme a prop |

No `boardSearch.test.tsx`, mocke com `vi.hoisted` + `vi.mock` os três hooks de lista e o `useFindBoardById`,
`next/navigation` (`useRouter`) e `@/shared/lib/formatDisplayDateTime` (como em `discoveryHistory.test.tsx:7-9`).
O `cmdk` usa `ResizeObserver` e `scrollIntoView`; o teste define os dois no `beforeAll`, como
`boardSettingsClient.test.tsx:87` faz com `ResizeObserver`.

Os testes que já mockam a `BoardSectionNav` (`boardSettingsClient.test.tsx:21`, `boardMembersChangeRole.test.tsx:129`)
não mudam.

### 10. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, um board semeado com cards em várias colunas, pelo menos
uma descoberta e um ciclo. Se o seed não tiver descoberta ou ciclo, o QA cria uma descoberta e um ciclo com o
executor de teste (`runsOnFake`).

| # | Fluxo | Resultado esperado |
|---|-------|--------------------|
| F1 | Quadro, desktop, `⌘K`/`Ctrl+K` conforme o SO do browser; digitar parte do título de um card; `Enter` | abre `/boards/<id>/cards/<slug>` e o diálogo fecha |
| F2 | Tela de membros, clicar no campo da navegação; digitar uma palavra do contexto de uma descoberta; escolher | ícone de descoberta, foco, data e status visíveis; abre o detalhe da descoberta |
| F3 | Tela de configuração; digitar o título de uma spec que um ciclo levou; escolher | ícone de ciclo, data, status, quantidade de specs; abre o detalhe do ciclo |
| F4 | Detalhe de um card (sem navegação de seções); atalho | a busca abre do mesmo jeito |
| F5 | Abrir sem digitar | até 5 itens por grupo, mais recentes primeiro |
| F6 | Digitar um texto sem correspondência | estado vazio com o texto digitado |
| F7 | Digitar sem acento um título que tem acento | o item aparece |
| F8 | Setas para baixo e para cima atravessando os grupos; `Esc` | destaque muda de item; `Esc` fecha e o foco volta ao gatilho ou à página |
| F9 | Celular (390 px): a lupa aparece no lugar do campo, ao lado das abas; tocar; buscar; escolher | a busca abre em tela estreita sem estourar a largura; o resultado navega |
| F10 | Tema claro e escuro em F1 e F9 | contraste do campo, do `Kbd`, do item destacado e do texto esmaecido |

Medições que só o browser responde (vão para "Verificar no `/test`" se o `/review` não fechar por leitura):

- ao digitar, o primeiro resultado fica destacado e `Enter` abre esse item (comportamento do `cmdk` com
  `shouldFilter={false}`);
- na aba de rede, abrir a busca na tela de membros dispara as leituras de cards, descobertas e ciclos uma vez, e
  reabrir dentro de 60 s não dispara de novo;
- no Firefox, `Ctrl+K` com o foco na página abre a busca e não a barra de pesquisa do navegador;
- a navegação de seções continua rolando com a máscara de fade nas larguras em que as abas não cabem.

Nada aqui depende de infra externa.

### 11. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Atalho abre a busca em qualquer tela do board**
  Em macOS, `⌘K` abre a busca; em Windows e Linux, `Ctrl+K` abre. Vale nas dez telas sob `/boards/<id>`,
  inclusive detalhe do card, detalhe do ciclo e novo ciclo, que não têm a navegação de seções. `Ctrl+K` no
  macOS não abre a busca (preserva o atalho de edição de texto), nem `Ctrl+Shift+K` ou `Ctrl+Alt+K` em sistema
  nenhum. Fora das telas de um board (lista de boards, conta) o atalho não faz nada.

- [ ] **Esc e o atalho fecham a busca**
  Com a busca aberta, `Esc` fecha. Repetir o atalho também fecha. Fechar descarta o texto digitado: a próxima
  abertura começa vazia, com os itens recentes.

- [ ] **Campo na navegação no desktop**
  Nas sete telas com a navegação de seções, a partir de `sm`, um campo compacto aparece à direita das abas com a
  lupa, o texto "Buscar" e o atalho da plataforma (`⌘ K` ou `Ctrl K`). Clicar nele abre a mesma busca. O rótulo do
  atalho é o mesmo no HTML do servidor e depois da hidratação, sem aviso de mismatch no console.

- [ ] **Lupa no celular**
  Abaixo de `sm`, o campo vira só a lupa, com alvo de pelo menos 40 px e `aria-label` do dicionário. Tocar abre a
  busca, e escolher um resultado navega como no desktop. As abas continuam rolando horizontalmente com a máscara
  de fade.

- [ ] **Só o board aberto, em três grupos com ícone por tipo**
  Os resultados vêm só do board da URL e aparecem em três grupos (Cards, Descobertas, Ciclos), nessa ordem. Todo
  card tem o mesmo ícone; idem para descoberta e ciclo. Grupo sem item não aparece.

- [ ] **Card casa por título e slug e mostra a coluna**
  Digitar parte do título ou do slug de um card mostra o card. A linha secundária traz a coluna atual: Rascunhos,
  Tarefas, Não prontas (card em Tarefas fora da fila), o nome da coluna da etapa como está no `board.yml`, Etapa
  removida (etapa que saiu do `board.yml`) ou Concluído.

- [ ] **Descoberta casa pelo foco e pelo contexto**
  Digitar o rótulo do foco ("produto", "confiança") ou uma palavra do contexto mostra a descoberta. O item mostra
  "Foco em <foco>", o contexto numa linha quando não estiver vazio, a data de criação e o status (Pesquisando,
  "<n> para decidir", Falhou ou Concluída). Descoberta sem contexto casa só pelo foco. Descoberta ainda rodando
  também aparece e leva ao detalhe, que mostra o estado de espera.

- [ ] **Ciclo casa pelos títulos das specs**
  Digitar o título (ou o slug) de qualquer spec que o ciclo leva mostra o ciclo. O item mostra os títulos das
  specs numa linha cortada quando não couberem, a quantidade ("1 spec" ou "<n> specs"), a data de início (ou de
  criação, se ainda na fila) e o status (Na fila, Rodando, Terminado, Parado).

- [ ] **Busca ignora acento e maiúsculas e exige todas as palavras**
  "configuracao" encontra "Configuração" e "BUSCA" encontra "busca". Com duas palavras, só aparecem itens que têm
  as duas, em qualquer ordem. Espaços nas pontas e espaços repetidos não mudam o resultado; texto só com espaços
  equivale a texto vazio.

- [ ] **Sem texto, os recentes; com texto, limite por grupo**
  Sem texto, cada grupo mostra até 5 itens: cards pelo `updatedAt` mais recente, descobertas e ciclos pelo
  `createdAt` mais recente. Com texto, até 8 por grupo, na mesma ordem de recência.

- [ ] **Teclado e clique navegam e fecham**
  Setas movem o destaque entre os itens, atravessando os grupos. `Enter` no item destacado, ou clique, abre a
  página do item e fecha a busca. Escolher o item da página em que a pessoa já está só fecha a busca.

- [ ] **Estados vazio, carregando e erro parcial**
  Texto sem resultado mostra o estado vazio do dicionário com o texto digitado. Board sem nenhum item mostra a
  mensagem própria. Enquanto descobertas ou ciclos carregam e nada casa, aparece "Carregando…" em vez do estado
  vazio. Se uma das listas falhar, os outros grupos aparecem e uma linha avisa que parte dos resultados não
  carregou; a busca não quebra nem mostra stack trace.

- [ ] **Leitura só ao abrir**
  Com a busca fechada, nenhuma tela passa a ler descobertas, ciclos ou cards que não lia antes. Abrir a busca
  numa tela que não tinha essas listas lê cada uma uma vez; reabrir dentro de 60 s não lê de novo. Fechar a busca
  encerra qualquer polling que ela tenha iniciado.

- [ ] **Todo texto vem do dicionário**
  Placeholder, texto do campo, `aria-label`, título e descrição acessíveis do diálogo, títulos dos grupos, estados
  vazio, carregando e erro, e a dica do atalho vêm de `@repo/internationalization`. Nenhuma string de UI solta no
  JSX.

- [ ] **Tema claro, escuro e acessibilidade**
  Em claro e escuro, campo, `Kbd`, item destacado e texto esmaecido têm contraste legível e só usam tokens do
  design system. O diálogo tem nome acessível, o foco vai para o campo de texto ao abrir e volta para quem abriu
  ao fechar.

- [ ] **Antes × depois**
  Antes, não havia busca nem atalho no board. Depois, as abas da navegação, as telas e os testes existentes
  continuam como estavam; o único acréscimo visível é o campo (ou a lupa) à direita das abas.

## Etapa 2: blueprint técnico

### 10.1 Contrato, rota, persistência

N/A: nenhuma mudança em `@repo/kanban-contract`, `@repo/sdk`, `apps/api` ou Firestore. Nenhum `error.code`
novo, nenhum índice, nenhuma env.

### 10.2 Árvore de arquivos do front

```
apps/app/
  lib/server/shortcutPlatform.ts                       (novo)  resolveIsApplePlatform(): lê user-agent de headers()
  shared/lib/shortcutPlatform.ts                       (novo)  isApplePlatform(userAgent): boolean
  app/[locale]/(authenticated)/(common)/(pages)/boards/
    (pages)/[id]/layout.tsx                            (novo)  Server Component: monta BoardSearchProvider
    (components)/boardSearchItems.ts                   (novo)  itens por tipo + filtro (puro)
    (components)/BoardSearchProvider.tsx               (novo)  contexto, estado open, atalho, renderiza o diálogo
    (components)/BoardSearchDialog.tsx                 (novo)  Dialog + Command; lê as listas só montado
    (components)/BoardSearchTrigger.tsx                (novo)  campo/lupa da navegação
    (components)/BoardSectionNav.tsx                   (alt.)  linha flex: abas + gatilho
    (components)/discoveryLabels.ts                    (alt.)  + discoveryStatusText
  __tests__/boardSearchItems.test.ts                   (novo)
  __tests__/shortcutPlatform.test.ts                   (novo)
  __tests__/boardSearch.test.tsx                       (novo)
packages/internationalization/translations/apps/app/pages/common/boards.ts   (alt.)  + bloco search
```

Sem `queryKeys` novas: a busca usa `boards.cards(id)`, `boards.discoveries(id)`, `boards.cycles(id)` e
`boards.detail(id)`. Sem hook de dados novo: os quatro hooks existentes atendem.

### 10.3 Esqueletos

`apps/app/shared/lib/shortcutPlatform.ts`

```ts
const APPLE_PLATFORM = /Mac|iPhone|iPad|iPod/;

export const isApplePlatform = (userAgent: string): boolean =>
    APPLE_PLATFORM.test(userAgent);
```

`apps/app/lib/server/shortcutPlatform.ts`

```ts
import { headers } from "next/headers";
import { isApplePlatform } from "@/shared/lib/shortcutPlatform";

export async function resolveIsApplePlatform(): Promise<boolean> {
    const headerStore = await headers();
    return isApplePlatform(headerStore.get("user-agent") ?? "");
}
```

`boards/(pages)/[id]/layout.tsx`

```tsx
import type { ReactNode } from "react";
import { resolveIsApplePlatform } from "@/lib/server/shortcutPlatform";
import { BoardSearchProvider } from "../../(components)/BoardSearchProvider";

type BoardLayoutProps = {
    readonly children: ReactNode;
    readonly params: Promise<{ id: string }>;
};

export default async function BoardLayout({ children, params }: BoardLayoutProps) {
    const { id } = await params;
    const isApple = await resolveIsApplePlatform();
    return (
        <BoardSearchProvider boardId={id} isApplePlatform={isApple}>
            {children}
        </BoardSearchProvider>
    );
}
```

`boardSearchItems.ts` (forma; nomes finais a critério do `/develop`)

```ts
export type BoardSearchKind = "card" | "discovery" | "cycle";

export type BoardSearchItem = {
    kind: BoardSearchKind;
    value: string;          // "card:<slug>" | "discovery:<id>" | "cycle:<id>"
    title: string;
    subtitle: string | null;
    meta: string | null;    // "data · status" para descoberta e ciclo
    searchText: string;     // já normalizado
    recency: string;        // ISO usado na ordenação
    href: string;
};

export const SEARCH_LIMIT_EMPTY = 5;
export const SEARCH_LIMIT_QUERY = 8;

export function normalizeSearchText(text: string): string;
export function cardColumnLabel(card: CardDTO, config: Pick<BoardConfig, "stages">, boardsDictionary: BoardsDictionary): string;
export function cardSearchItems(cards: CardDTO[], context: SearchItemContext): BoardSearchItem[];
export function discoverySearchItems(discoveries: DiscoveryDTO[], context: SearchItemContext): BoardSearchItem[];
export function cycleSearchItems(cycles: CycleDTO[], context: SearchItemContext): BoardSearchItem[];
export function filterSearchItems(items: BoardSearchItem[], query: string): BoardSearchItem[];

type SearchItemContext = {
    boardsDictionary: BoardsDictionary;
    config: Pick<BoardConfig, "stages"> | null;
    formatDateTime: (iso: string) => string;
    href: (kind: BoardSearchKind, key: string) => string;
};
```

`config` nulo: todo `page.tsx` do board faz prefetch de `boards.detail` (seção 3), então o board só falta
quando a leitura dele falhou. Nesse caso o card em `lane === "stage"` sai com `subtitle: null` (só o título),
em vez de cair em `columns.removedStage`, que afirmaria algo falso sobre a etapa.

`filterSearchItems`

```ts
export function filterSearchItems(items: BoardSearchItem[], query: string): BoardSearchItem[] {
    const words = normalizeSearchText(query).split(" ").filter(Boolean);
    const byRecency = [...items].sort((left, right) => right.recency.localeCompare(left.recency));
    if (words.length === 0) {
        return byRecency.slice(0, SEARCH_LIMIT_EMPTY);
    }
    return byRecency
        .filter((item) => words.every((word) => item.searchText.includes(word)))
        .slice(0, SEARCH_LIMIT_QUERY);
}
```

`normalizeSearchText` também troca qualquer sequência de espaço por um espaço só e faz `trim`.

`BoardSearchProvider.tsx`

```tsx
"use client";

type BoardSearchContextValue = { openSearch: () => void; isApplePlatform: boolean };
const BoardSearchContext = createContext<BoardSearchContextValue | null>(null);

export const useBoardSearch = () => useContext(BoardSearchContext);

export function BoardSearchProvider({ boardId, isApplePlatform, children }: Props) {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const modifier = isApplePlatform ? event.metaKey : event.ctrlKey;
            if (
                !modifier || event.altKey || event.shiftKey ||
                event.isComposing || event.repeat ||
                event.key.toLowerCase() !== "k"
            ) {
                return;
            }
            event.preventDefault();
            setOpen((current) => !current);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isApplePlatform]);

    const value = useMemo(() => ({ openSearch: () => setOpen(true), isApplePlatform }), [isApplePlatform]);

    return (
        <BoardSearchContext.Provider value={value}>
            {children}
            <BoardSearchDialog boardId={boardId} onOpenChange={setOpen} open={open} />
        </BoardSearchContext.Provider>
    );
}
```

`BoardSearchDialog.tsx`

```tsx
"use client";

export function BoardSearchDialog({ boardId, open, onOpenChange }: Props) {
    const { dictionary } = getDictionary();
    const searchCopy = dictionary.apps.app.pages.common.boards.search;
    return (
        <Dialog onOpenChange={onOpenChange} open={open}>
            <DialogContent className="overflow-hidden p-0" showCloseButton={false}>
                <DialogHeader className="sr-only">
                    <DialogTitle>{searchCopy.dialogTitle}</DialogTitle>
                    <DialogDescription>{searchCopy.dialogDescription}</DialogDescription>
                </DialogHeader>
                <BoardSearchResults boardId={boardId} onNavigate={() => onOpenChange(false)} />
            </DialogContent>
        </Dialog>
    );
}

// Só existe com o diálogo aberto: o Radix desmonta o conteúdo fechado, e com ele os observadores das listas.
function BoardSearchResults({ boardId, onNavigate }: ResultsProps) {
    const [query, setQuery] = useState("");
    const router = useRouter();
    const { data: board } = useFindBoardById(boardId);
    const cards = useListBoardCards(boardId);
    const discoveries = useListBoardDiscoveries(boardId);
    const cycles = useListBoardCycles(boardId);
    // monta os itens com useMemo, filtra por grupo, renderiza:
    // <Command shouldFilter={false} className="..."> <CommandInput value onValueChange placeholder />
    //   <CommandList className="max-h-[min(60dvh,420px)]">
    //     <CommandEmpty>…</CommandEmpty> | loading | partialError
    //     <CommandGroup heading={searchCopy.groups.cards}> <CommandItem value onSelect> <FileTextIcon aria-hidden /> … </CommandItem>
    //     …
}
```

O comentário sobre o Radix desmontar o conteúdo é do tipo que a regra de comentários aceita (restrição não
evidente que garante a leitura lazy). Nenhum comentário cita plano, etapa ou artefato.

A largura do diálogo segue o `DialogContent` (`sm:max-w-lg`, `dialog.tsx:64`); no celular, `max-w-[calc(100%-2rem)]`.
As classes de tamanho do `CommandDialog` (`command.tsx:53`: input `h-12`, itens `py-3`) podem ser copiadas para o
`Command` da busca para manter o mesmo ritmo; o `/develop` decide se precisa de todas.

`BoardSearchTrigger.tsx`

```tsx
"use client";

export function BoardSearchTrigger({ boardsDictionary }: { boardsDictionary: BoardsDictionary }) {
    const search = useBoardSearch();
    if (!search) {
        return null;
    }
    const searchCopy = boardsDictionary.search;
    const shortcut = search.isApplePlatform ? searchCopy.shortcutMac : searchCopy.shortcutOther;
    return (
        <button
            aria-keyshortcuts={search.isApplePlatform ? "Meta+K" : "Control+K"}
            aria-label={searchCopy.triggerAria}
            className="…h-10 w-10 sm:h-8 sm:w-44 lg:w-56 …"
            onClick={search.openSearch}
            type="button"
        >
            <SearchIcon aria-hidden className="size-4" />
            <span className="hidden flex-1 text-left sm:inline">{searchCopy.trigger}</span>
            <Kbd className="hidden sm:inline-flex">{shortcut}</Kbd>
        </button>
    );
}
```

### 10.4 Pseudo-diffs dos arquivos alterados

`BoardSectionNav.tsx` (`:92-121`)

```diff
     return (
-        <nav aria-label={navCopy.label} className="border-border border-b">
-            <div
-                className={cn(
-                    "-mb-px flex gap-1 overflow-x-auto …",
-                    fadeFor(overflow)
-                )}
-                onScroll={measure}
-                ref={listRef}
-            >
+        <nav aria-label={navCopy.label} className="flex items-center gap-2 border-border border-b">
+            <div
+                className={cn(
+                    "-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto …",
+                    fadeFor(overflow)
+                )}
+                onScroll={measure}
+                ref={listRef}
+            >
                 {SECTIONS.map(…)}
             </div>
+            <BoardSearchTrigger boardsDictionary={boardsDictionary} />
         </nav>
     );
```

O `ResizeObserver` (`:84-89`) continua medindo a lista; com o gatilho ocupando largura, a lista encolhe e a
máscara aparece mais cedo, que é o comportamento desejado.

`discoveryLabels.ts`

```diff
+export function discoveryStatusText(
+    discovery: Pick<DiscoveryDTO, "status" | "counts">,
+    copy: DiscoveriesCopy
+): string {
+    if (isDiscoveryLive(discovery.status)) {
+        return copy.status.running;
+    }
+    if (discovery.counts.pending > 0) {
+        return fillMessage(copy.status.pending, { count: discovery.counts.pending });
+    }
+    return discovery.status === "failed" ? copy.status.failed : copy.status.done;
+}
```

### 10.5 i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, logo depois de `nav`:

```ts
search: {
    trigger: "Buscar",
    triggerAria: "Buscar cards, descobertas e ciclos deste board",
    shortcutMac: "⌘ K",
    shortcutOther: "Ctrl K",
    dialogTitle: "Buscar no board",
    dialogDescription:
        "Digite parte do título de um card, do foco ou do contexto de uma descoberta, ou de uma spec de um ciclo.",
    placeholder: "Buscar cards, descobertas e ciclos…",
    groups: {
        cards: "Cards",
        discoveries: "Descobertas",
        cycles: "Ciclos",
    },
    loading: "Carregando…",
    empty: "Nada encontrado para \"{query}\".",
    emptyBoard: "Este board ainda não tem cards, descobertas nem ciclos.",
    partialError: "Parte dos resultados não carregou. Feche e abra a busca para tentar de novo.",
},
```

Chaves reaproveitadas, sem cópia: `board.columns.{drafts,tasks,done,removedStage}`, `board.notReady.title`,
`discoveries.detail.focus`, `discoveries.focusInline`, `discoveries.status.*`, `discoveries.history.separator`,
`cycles.status.*`, `cycles.list.specsCount`, `cycles.list.specsCountOne`. Nenhum `apiErrors` novo.

Use `/i18n-sync` para conferir que o tipo do dicionário aceita o bloco e que nenhuma string ficou no JSX.

### 10.6 Ordem de implementação e commits

Não há SDK nem API. A ordem segue `git-commits.md`, um commit por app:

1. `feat(app): add board search items and shortcut platform helpers` (`boardSearchItems.ts`,
   `discoveryLabels.ts`, `shared/lib/shortcutPlatform.ts`, `lib/server/shortcutPlatform.ts` e os dois testes
   unitários).
2. `feat(app): add board search dialog with keyboard shortcut` (`BoardSearchProvider.tsx`,
   `BoardSearchDialog.tsx`, `BoardSearchTrigger.tsx`, `[id]/layout.tsx`, `BoardSectionNav.tsx`,
   `boardSearch.test.tsx`).
3. `feat(internationalization): add board search copy` (bloco `search`).
4. `docs(features): adicionar-uma-barra-de-pesquisa` (último).

O `/develop` escreve o i18n junto com o código para o typecheck passar; a separação acontece só no commit.

### 10.7 Env e config

Nenhuma. Nada a configurar em produção nem no repositório importado.

## Riscos

| Risco | Efeito | Mitigação |
|-------|--------|-----------|
| Abrir a busca em telas sem as listas lê descobertas e ciclos inteiros | leituras extras no Firestore, uma vez por minuto no máximo por tela, e só quando alguém abre a busca | listas montadas só com o diálogo aberto; `staleTime` de 60 s do `QueryProvider`; volume de descobertas e ciclos por board é pequeno (dezenas) |
| `cmdk` com `shouldFilter={false}` não destacar o primeiro item depois de digitar | `Enter` não abre nada até a pessoa usar a seta | item na lista "Verificar no `/test`"; se falhar, controlar `value` do `Command` com o primeiro item filtrado |
| User agent sem "Mac" num Mac (navegador que esconde o UA) | rótulo e atalho viram `Ctrl K` | o atalho continua funcionando com `Ctrl+K`; aceitável num app de uso pessoal |
| Campo disputa espaço com as abas em telas médias | abas rolam mais cedo | largura fixa no `sm` e maior só no `lg`; QA confere em 390, 768 e 1280 px |
| Atalho com outro diálogo aberto (ex.: Nova spec) | dois diálogos empilhados | o Radix empilha sem quebrar; QA registra se incomodar |
| `layout.tsx` novo em `[id]` | pode afetar `loading.tsx` ou títulos | o layout só envolve `children`; `loading.tsx` de cada tela continua dentro dele; não exporta metadata, então `panelTitles.test.ts` não muda |

## Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| D1 | Busca montada num `layout.tsx` novo em `boards/(pages)/[id]/` (Server Component) com um provider client, e não dentro da `BoardSectionNav`. Assim o atalho funciona nas dez telas do board, inclusive as três sem navegação. | spec | não |
| D2 | O campo visível fica só nas sete telas que já têm a `BoardSectionNav`. Detalhe do card, detalhe do ciclo e novo ciclo ficam só com o atalho; pôr a navegação nelas mudaria o layout dessas telas, fora do corte. | least_impact | sim |
| D3 | Atalho por plataforma: `metaKey+K` em Apple, `ctrlKey+K` nos demais, sem Alt/Shift, ignorando IME e repetição; alterna aberto/fechado. Plataforma resolvida no servidor pelo `user-agent`, como `boardViewMode`, para não haver mismatch de hidratação. | repo_pattern | não |
| D4 | Compor `Dialog` + `Command` no app em vez de usar o `CommandDialog`, que não repassa `shouldFilter` ao `Command`. Nada muda em `packages/design-system`. | policy | não |
| D5 | Listas lidas por um componente que só existe com o diálogo aberto, reusando os hooks e o cache atuais; fechado, nenhum observador nem polling extra. | spec | não |
| D6 | Filtro próprio e puro (sem acento, minúsculas, todas as palavras, substring) com `shouldFilter={false}`, no lugar do filtro difuso do `cmdk`, que não ignora acento nem limita por grupo. | least_impact | não |
| D7 | Limite de 5 itens por grupo sem texto e 8 com texto; ordem por recência (`updatedAt` em cards, `createdAt` em descobertas e ciclos), sem ranking. | least_impact | sim |
| D8 | Status em texto (`discoveryStatusText` novo em `discoveryLabels.ts` e `cycles.status`), não badge, porque o badge da descoberta concluída sem pendência não renderiza nada. | repo_pattern | não |
| D9 | Descoberta ainda rodando aparece na busca e leva ao detalhe, que já trata o estado de espera. | least_impact | sim |
| D10 | Ícones do `lucide-react`, já dependência do app: `FileTextIcon` (card), `CompassIcon` (descoberta), `RepeatIcon` (ciclo); `SearchIcon` no gatilho. | repo_pattern | sim |
| D11 | Gatilho troca campo por lupa só com classes responsivas (`sm:`), sem `useIsMobile`, para não divergir entre servidor e cliente. | repo_pattern | não |
| D12 | Textos novos só no bloco `boards.search`; coluna, status, foco e quantidade de specs reaproveitam chaves existentes. | repo_pattern | sim |

## Perguntas em aberto

Nenhuma que bloqueie. As decisões com impacto visível (D2, D7, D9, D10, D12) seguem a recomendação acima e ficam
em "Para revisar" no board.
