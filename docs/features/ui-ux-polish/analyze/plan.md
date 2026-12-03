# Plano: ui-ux-polish

Spec de origem: [`specs/features/ui-ux-polish.md`](../../../../specs/features/ui-ux-polish.md) (status `approved`, escopo
ampliado em 2026-12-02). Esta é a segunda versão do plano: a primeira cobria só os 25 achados do levantamento
visual; esta soma o pente fino de código no `apps/app` e no `packages/design-system`, a adoção do Zustand e as
melhorias que a auditoria achou. As decisões da primeira versão sobre V1 a V12 continuam valendo.

Entradas:

- [`visual-baseline.md`](visual-baseline.md): passada de browser do `analista-qa` com Impeccable e Hallmark,
  25 achados (V1 a V25).
- Auditoria de código desta etapa, com as skills da seção 0. Cada achado alto e médio foi conferido lendo o
  arquivo na linha citada; o que não se sustentou aparece como derrubado.

## 0. Fontes e skills

| skill | pergunta feita | resultado |
|---|---|---|
| `visual-baseline.md` (Impeccable critique/audit, Hallmark audit, `web-design-guidelines` na leitura) | o que está quebrado nas telas, em claro, escuro e 390px? | 25 achados: 3 altos, 9 médios, 13 baixos. Conferidos no código: 1 rebaixado (V10), 1 derrubado em parte (V11). |
| `vercel-react-best-practices` (auditoria) | onde o quadro, a busca e o detalhe do card re-renderizam mais do que precisam, e o que pesa no bundle e no servidor? | 20 achados (R1 a R20): 11 entram, 5 vão para a fila, 4 derrubados. |
| `improve-animations` (régua de Emil Kowalski, `AUDIT.md`) | o motion do app segue curva, duração, origem e reduced motion, e que mudança de estado acontece sem transição? | 8 achados (M1 a M8): 6 entram, 2 derrubados, mais 2 oportunidades (uma vira pergunta, outra fila). A pasta `plans/` da skill não foi criada: os achados estão aqui. |
| `web-design-guidelines` (regras em `.claude/skills/web-design-guidelines/references/command.md`) | que violação de acessibilidade existe por arquivo e linha, fora as que o levantamento já tem? | 15 achados (A1 a A15): 10 entram (2 em parte), 3 vão para a fila, 2 derrubados. Seção 1.6. |
| `ui-design`, playbook `reference/operate.md` | o que uma tela de operação precisa cobrir? | régua aplicada nos estados e na consistência (seção 1.7). O MCP da Uizze não está disponível nesta sessão, então não houve consulta a telas de referência. |
| `impeccable` `shape`, modo Operate | qual a forma das correções? | brief da seção 1.7. `impeccable context` devolveu `PRODUCT.md`/`DESIGN.md` ausentes; as suposições estão marcadas. |
| `hallmark`, escopo App screens | regra dos quatro estados, alvo de toque, estado na URL | linhas de tela da seção 1.7. |
| `brainstorming` | não acionada | a direção visual está travada pela `design-overhaul` e nenhuma correção pede direção nova. |

Três subagents `Explore` fizeram o inventário em paralelo (renderização e bundle, motion, acessibilidade). Todo achado
alto e médio citado abaixo foi relido no código antes de entrar.

## 1. Contexto

### 1.1 Resumo

Corrigir os achados altos e médios de UI/UX, renderização e motion que cabem num componente compartilhado ou num
ajuste local, adotar o Zustand para o estado de interface compartilhado do quadro, registrar a convenção e deixar o
resto na fila. Sem tela nova e sem mudar fluxo.

### 1.2 Objetivos, fora de escopo e corte

- O trabalho está dividido em quatro fatias ordenadas, todas dentro desta feature:
  - **F1 · Fundação Zustand e busca do quadro.** Dependência, convenção, store da busca, store do arraste e o
    instrumento de medição.
  - **F2 · Correções altas e médias do levantamento visual.** V1 a V9, V11 em parte, V12 (decisões da primeira versão).
  - **F3 · Renderização e bundle.** Memo dos cards, anúncio e diálogos fora do `BoardClient`, busca sem refazer os
    itens a cada tecla, imports diretos, e os demais R que entram.
  - **F4 · Motion e acessibilidade.** M que entram e A que entram.
- Fora: trocar paleta, fonte, acento ou tokens de cor; redesenhar o quadro; tela nova; canvas de `docs/design/`;
  landing; dado do servidor no Zustand; `apps/api`, `packages/sdk`, `packages/kanban-contract`.
- Apps e pacotes: `apps/app`, `packages/design-system`, `packages/internationalization`, e uma linha em
  `packages/auth` (R8). Docs: `apps/app/CLAUDE.md`, `docs/review-checklist.md`.
- Papel no board: nenhuma regra de acesso muda. O 404 de board cobre também quem perdeu acesso, porque a API
  responde 404 (não 403).
- Env: nenhuma. Dependência nova: `zustand` em `apps/app/package.json`.

### 1.3 Levantamento visual: achado → decisão

Mesmas decisões da primeira versão. A coluna "fatia" diz onde cada uma entra.

| id | sev. | decisão | fatia | evidência e porquê |
|---|---|---|---|---|
| V1 | alta | corrigir | F2 | `Container.tsx:150-158` aplica `PAGE_NARROW_CLASS` (`pageLayout.ts:7`) na `div` que contém o `header` com a `BoardSectionNav`. Consumidores: `BoardSettingsClient.tsx:120`, `DiscoveryDetailClient.tsx:100`, `NewCycleClient.tsx:205`, `AccountClient.tsx:29`; `PageSkeleton.tsx:31-35` repete o desenho. |
| V2 | alta | corrigir | F2 | `Header.tsx:32,34` escondem trilha e separadores abaixo de `md`; o card não tem `BoardSectionNav` (`CardDetailClient.tsx:657-669`). |
| V3 | alta | corrigir | F2 | `handleClientError.ts:4-12` anexa o código do erro e `LoadErrorState.tsx:9-23` não tem ação; `BoardClient.tsx:404-449` e `CardDetailClient.tsx:657-686` mantêm título, trilha e abas de um board inexistente. As 11 páginas de `boards/(pages)/[id]` já fazem prefetch de `queryKeys.boards.detail(id)`. |
| V4 | média | corrigir | F2 | `BoardColumnsPreview.tsx:186-189` e `cardBlockerMessage.ts:34,38-41` interpolam status cru; `specStatusLabel` já existe (`SpecStatusBadge.tsx:43-50`). |
| V5 | média | corrigir | F2 | `CycleActivity.tsx:19-26,70-72` imprime markdown como texto; o renderizador inline é privado em `SpecMarkdown.tsx:94-166`. |
| V6 | média | corrigir | F2 | Atividade com `Empty` centralizado (`BoardActivityClient.tsx:102-113`); oito notas tracejadas copiadas à mão (`CycleActivity.tsx:44`, `CycleDecisions.tsx:59`, `DiscoveryHistory.tsx:42`, `RunnerList.tsx:158`, `CycleSpecPicker.tsx:39`, `CycleDetailClient.tsx:90`, `PushDeviceList.tsx:54`, `SpecDraftDetail.tsx:95`); `emptyHintOf.ts:17-19` cai em "Nenhum card". O vazio de Ciclos no `Table` (`BoardCyclesClient.tsx:162`) é o padrão do repo e fica, com copy nova. |
| V7 | média | corrigir | F2 | `CardStateBadge.tsx:26`, `DiscoveryStatusBadge.tsx:25,33`, `ProposalCard.tsx:43`, `DecidedProposalList.tsx:49-60`, `RunnerList.tsx:104` sem ponto; `CycleProgressTable.tsx:129-136` em texto colorido; "Terminado" em `boards.ts:457`. |
| V8 | média | corrigir | F2 | Com PR aberta que ainda não pode receber merge, `cardTurn` devolve `none` (`kanban-contract/src/run.ts:328`), o selo diz "Parado" e `nextStepOf.ts:110-111` diz "Nada pendente agora."; `cardRunReason.ts:38-45` escreve "Aguardando o merge" fora da caixa. Correção no app, sem tocar o contrato. |
| V9 | média | corrigir | F2 | `FormLabel` aponta `htmlFor` para a raiz `div` do `ToggleGroup` (`form.tsx:102,122`); `GROUP_CLASS` com `w-full` (`DiscoveryToggleField.tsx:35-36`). |
| V10 | média → baixa | fila | - | O formulário de e-mail e senha só aparece com o emulador (`SignInForm.tsx:63`). |
| V11 | média | em parte | F2 | A rolagem interna é o desenho de todas as colunas (`BoardColumn.tsx:15,158`): derrubado. A quebra "2 / specs" é real (`NotReadyCards.tsx:113-117`): corrigir. |
| V12 | média | corrigir | F2 | `NewCycleClient.tsx:280-287` habilita "Iniciar ciclo com 0 specs"; "Toque para escolher" em `boards.ts:491`. |
| V13 a V25 | baixa | fila | - | Ver seção 1.6. |

### 1.4 Renderização, bundle e servidor (`vercel-react-best-practices`)

O app não tem React Compiler (`apps/app/next.config.ts` sem `reactCompiler`) e nenhum componente do quadro usa
`memo` ou `useCallback`. O poll de cards já preserva a identidade de cada card que não mudou
(`mergeCardChanges.ts:8-29`), então memorizar o card tem retorno real: hoje, quando um card muda, todos
re-renderizam.

A spec supõe que o Context da busca re-renderiza o quadro a cada tecla. O código não confirma: o valor do
`BoardSearchProvider` é memorizado e só depende de `isApplePlatform` (`BoardSearchProvider.tsx:55-58`), o termo
digitado é estado local de `BoardSearchResults` (`BoardSearchDialog.tsx:104`) e o quadro atrás do diálogo não
re-renderiza. O custo por tecla está dentro do diálogo (R5). O ganho grande de renderização está no arraste e no
estado que mora no `BoardClient` (R1 a R4).

| id | regra | decisão | fatia | evidência e porquê |
|---|---|---|---|---|
| R1 | `rerender-derived-state`, `rerender-defer-reads` | corrigir | F1 | `BoardColumns.tsx:150-151`: `dragging` e `dropColumnId` em `useState` no pai de todas as colunas. Começar o arraste, trocar de coluna-alvo ou soltar re-renderiza todas as colunas e todos os cards, porque `isDragging`, `canDrop={canDropOn(grouped)}` (`:253`) e `isDropTarget` descem por prop. Vai para store com seletor por coluna e por card. |
| R2 | `rerender-memo`, `rerender-functional-setstate` | corrigir | F3 | `BoardColumns.tsx:253-285` cria `onDragStart`, `onMove`, `onReorder`, `onDropOnCard` e chama `renderRunControls?.(card)` inline para cada card; `BoardClient.tsx:92,159,351,373,392` recriam `notReady`, `renderRunControls`, `cardHref`, `moveCard`, `reorderCard` a cada render. Nenhum `memo`. Correção: `ColumnCard` e `BoardCardItem` com `memo`, callbacks que recebem o card, e `renderRunControls` chamado dentro do filho memorizado. O mesmo para as linhas de `BoardListView.tsx:228-230,344-368`. |
| R3 | `rerender-defer-reads` | corrigir | F3 | `BoardClient.tsx:325`: `announcement` re-renderiza a página inteira a cada mover, reordenar, disparar ou parar. Vai para uma store com um `BoardAnnouncer` folha que lê o texto. |
| R4 | `rerender-defer-reads`, `bundle-conditional` | corrigir | F3 | `useStageRunDialogs.tsx:46,49` (`triggerRequest`, `stopCard`) e `BoardClient.tsx:256` (`isOpen` do `NewSpecDialog`) moram no `BoardClient`: abrir ou fechar um diálogo re-renderiza o quadro. O `NewSpecDialog` fica montado fechado e roda `useForm` (`BoardClient.tsx:273`). Vai para uma store; os diálogos viram irmãos que leem dela e só montam o conteúdo aberto. |
| R5 | `rerender-use-deferred-value`, `rerender-split-combined-hooks` | corrigir | F1 | `BoardSearchDialog.tsx:116-164`: o `useMemo` de `groups` tem `query` nas dependências e refaz `cardSearchItems`, `discoverySearchItems` e `cycleSearchItems` (com `Intl.DateTimeFormat` por item) a cada tecla. `useFormatDisplayDateTime` devolve função nova a cada render (`formatDisplayDateTime.ts:58-62`), então o memo se invalida sempre. Correção: memo dos itens sem `query`, memo do filtro com `useDeferredValue(query)`, e `useCallback` nos dois hooks de formatação. |
| R6 | `rerender-memo` | corrigir | F3 | `SpecMarkdown.tsx:339` roda `marked.lexer` a cada render, em cada evento da linha do tempo (`CardEventItem.tsx:222,226,235`) e na spec do card. `useMemo` por `content`. |
| R7 | `rerender-derived-state-no-effect` | corrigir | F3 | `BoardCredentialsClient.tsx:30-38,51`: relógio de 1 s no componente da página re-renderiza nav, tabela e painel a cada segundo enquanto há registro aberto; `:75-77` copia `waiting \|\| busy` para estado num effect. Correção: contagem regressiva num componente folha e `poll` derivado no render. |
| R8 | `rerender-memo-with-default-value` | corrigir | F3 | `packages/auth/provider.tsx:416`: `value={{ user, loading, accessToken, signIn, signOut }}` sem `useMemo`; o `ApiAuthProvider` na raiz e o `ProfileDropdown` re-renderizam a cada render do `AuthProvider`. `useMemo` com as cinco dependências. |
| R9 | `bundle-barrel-imports` | corrigir | F3 | `CardMoveMenu.tsx:3-6`, `BoardMembersTable.tsx:3`, `BoardStagesTable.tsx:3`, `BoardCyclesClient.tsx:3` importam do barrel `@repo/design-system/components/ui`, que reexporta `chart` (recharts), `carousel` e `calendar` (`components/ui/index.ts:3,8,53`). O `CardMoveMenu` está em todo card. O design system não declara `sideEffects` e o Next não tem `optimizePackageImports` para ele. Correção: imports diretos do arquivo do componente e `optimizePackageImports: ["@repo/design-system"]` em `packages/next-config`. O `/test` confirma com `ANALYZE=true`. |
| R10 | `client-swr-dedup` | corrigir | F3 | `CardNextStep.tsx:65-69`: `runKey` nunca é vazio (`":none"` no mínimo), então o effect chama `refetch()` dos runners em todo mount do card. Correção: guardar o `runKey` anterior num `ref` e só refazer quando ele mudar. |
| R11 | DX | corrigir | F3 | `fuse.js` está em `apps/app/package.json` e não é importado em nenhum arquivo do app. Remover. |
| R12 | `bundle-dynamic-imports` | fila | - | `marked` (`SpecMarkdown.tsx:5`) entra no bundle do card. A linha do tempo usa o renderizador logo na abertura, então `next/dynamic` só atrasa o conteúdo. Medir com `ANALYZE=true` antes de decidir. |
| R13 | `rendering-*` | fila | - | `Navbar.tsx:1` é cliente inteiro para três ilhas. Virar RSC pede dicionário do servidor e mexe no shell. |
| R14 | `advanced-init-once` | fila | - | `useNow(5000)` cria um `setInterval` por card com relógio (`CardTurnBadge.tsx:45`, `CardNextStep.tsx:54`). Um tick único numa store resolve, mas o ganho só aparece com muitos cards em espera ao mesmo tempo. |
| R15 | `rerender-memo-with-default-value` | fila | - | `form.tsx:37,77` do design system criam o valor do Context por render. É o código padrão do shadcn e o `Controller` já re-renderiza o campo. |
| R16 | `async-parallel` | fila | - | `(common)/layout.tsx:31-36` espera o Arcjet antes do dicionário. O dicionário é importação local, sem rede; o ganho é pequeno. |
| R17 | `async-parallel` | derrubado | - | `[id]/page.tsx:21,24`: os dois `await` só leem `cookies()` (`apiServerClient.ts:14-28`), sem I/O. |
| R18 | `rerender-derived-state-no-effect` | derrubado | - | `form.reset` em effect nos formulários de configuração e conta é o padrão do RHF para dado que chega depois. |
| R19 | `async-*` | derrubado | - | `CardDetailClient.tsx:377-390` invalida os eventos quando `card.updatedAt` muda. É de propósito: o card é o sinal de que há evento novo. |
| R20 | `rerender-*` | derrubado | - | `DisplayTimeZoneProvider.tsx:19`: o valor é uma string que muda no máximo uma vez depois da montagem, com 24 consumidores. Migrar para store não muda nada mensurável; continua Context (seção 5.1). |

### 1.5 Motion (`improve-animations`)

Recon: CSS puro com `tw-animate-css`, sem biblioteca de motion. Tokens em `globals.css:140-144` (`--ease-out`,
`--ease-in-out`, `--ease-drawer`, `--default-transition-duration: 160ms`) e bloco de reduced motion em
`globals.css:230-245`. Não há `transition-all` no código. Os overlays do shadcn já abrem do gatilho
(`origin-(--radix-*-content-transform-origin)`, 150 ms na abertura, 100 ms no fechamento) e o card do quadro anima só
`opacity`, `scale` e `border-color` em 150 ms (`BoardCardItem.tsx:184`). Personalidade: painel de operação, curto e
seco.

| id | sev. | decisão | fatia | evidência e porquê |
|---|---|---|---|---|
| M1 | média | corrigir | F4 | `collapsible.tsx:27`: `CollapsibleContent` abre e fecha sem transição, enquanto o Accordion tem keyframes (`globals.css:149-167`). Consumidores: `NotReadyCards.tsx:155`, `BoardListView.tsx:294`, `RunnerRegistrationPanel.tsx:174`. Correção: keyframes `collapsible-down/up` com `--radix-collapsible-content-height`, 200 ms na abertura e 150 ms no fechamento com `--ease-out`, `overflow-hidden`. |
| M2 | média | corrigir | F4 | O bloco de reduced motion (`globals.css:230-245`) neutraliza só o `tw-animate` e o botão. O polegar do `Switch` (`switch.tsx:38`, `translate-x`) e o ícone do `ModeToggle` (`mode-toggle.tsx:14`, `transform, filter`) continuam se movendo. Correção: incluir os dois no bloco, trocando movimento por troca instantânea e mantendo a cor. |
| M3 | baixa | corrigir | F4 | Quatro rotações de chevron diferentes: `accordion.tsx:43` (200 ms sem curva), `NotReadyCards.tsx:152` (160 ms padrão), `BoardListView.tsx:290` (150 ms `--ease-out`), `RunnerRegistrationPanel.tsx:171` (200 ms `--ease-out`). Uma só: `transition-transform duration-150 ease-(--ease-out)`. Entra porque os três arquivos do app já são tocados em M1. |
| M4 | baixa | corrigir | F4 | `BoardColumn.tsx:103-104`: o realce de alvo liga e desliga sem transição. `transition-[background-color,outline-color] duration-150 ease-(--ease-out)`. Entra porque o arquivo já é tocado em F1. |
| M5 | baixa | corrigir | F4 | `CycleSummary.tsx:108`: barra de progresso anima `width` em 300 ms. Troca por `scaleX` com `origin-left`, 200 ms. |
| M6 | baixa | corrigir | F4 | `responsive-image.tsx:45`: `animate-pulse` sem `motion-safe:` e gradiente com `gray-*` cru; `:72` fade de 300 ms. `motion-safe:animate-pulse`, `bg-muted` e 200 ms. |
| M7 | - | derrubado | - | `sidebar.tsx:245,256,434,503` e `navigation-menu.tsx:78,113` animam largura e margem, mas nenhum arquivo do app importa esses componentes. |
| M8 | - | derrubado | - | `BoardSectionNav.tsx:84` chama `scrollIntoView` no mount. O `scroll-smooth` do `html` (`app/layout.tsx:66`) vale para a rolagem da página, não para a lista horizontal da nav. |

Oportunidades (aditivas, fora da tabela de correção):

- O card some de uma coluna e aparece na outra sem nenhum sinal. Um fade de entrada de 150 ms no card recém-chegado
  ajudaria a ver onde ele foi parar. Pergunta 6.
- A troca de texto do selo (Rodando → Falhou) é instantânea. Fila: um crossfade aqui é polimento.

### 1.6 Acessibilidade (`web-design-guidelines`)

O código já cumpre a maior parte das regras: todo botão só com ícone no app tem `aria-label`, não há `div` ou `span`
clicável, não há `autoFocus` nem `tabIndex` positivo, não há string em português fora do dicionário, toda página tem
`generateMetadata` e um H1, e os movimentos do quadro são anunciados (`BoardClient.tsx:101`). Ficaram estes:

| id | sev. | decisão | fatia | evidência e porquê |
|---|---|---|---|---|
| A1 | média | corrigir | F4 | `BoardsListClient.tsx:31-38`: "Novo board" é `Button` com `router.push`. Navegação é link: `Button asChild` + `Link`, que também aceita abrir em nova aba. |
| A2 | média | corrigir | F4 | `AccountProfileForm.tsx:83,95,109`: `displayName`, `phone` e `avatar` sem `autoComplete`. `name`, `tel`, `url`; no avatar também `spellCheck={false}` e `autoCapitalize="none"`. |
| A3 | média | em parte | F4 | Estado que muda por poll sem região viva: `DiscoveryDetailHeader.tsx:44` (status da descoberta) e `CycleSummary.tsx:98` (contador do ciclo) ganham um `sr-only` `aria-live="polite"` com o status. O card já anuncia pela caixa "O que acontece agora" (`CardNextStep.tsx:115`), então fica de fora. `RunnersStatus.tsx:104`, `CardPullRequest.tsx:211` e os controles de cada card no quadro iriam anunciar em excesso: fila. |
| A4 | média | corrigir | F4 | `tabs.tsx:84`: `TabsContent` com `outline-none` recebe foco do Radix sem anel. `focus-visible:ring-2 focus-visible:ring-ring`. Atinge as abas do card e da conta. |
| A5 | - | derrubado | - | `command.tsx:73`: `outline-hidden` no campo da paleta. É o único campo do diálogo, recebe foco ao abrir e o cursor mostra onde está. |
| A6 | baixa | corrigir | F4 | `dialog.tsx:73` e `sheet.tsx:79`: botão de fechar com `focus:ring` em vez de `focus-visible:ring`; o anel aparece no clique. Troca de prefixo. |
| A7 | baixa | corrigir | F4 | `globals.css:175-178` define `-webkit-tap-highlight-color` mas não `touch-action: manipulation` em controles. Uma regra na mesma camada. |
| A8 | média | em parte | F4 | 24 truncamentos de conteúdo da pessoa sem `title`. Entram os do quadro e da trilha, que esta feature já toca: `BoardCardItem.tsx:209` (título do card, `line-clamp-3`), `BoardColumn.tsx:48,58,119`, `Header.tsx:35,48`. Os outros 18 ficam na fila. |
| A9 | baixa | fila | - | `combobox.tsx:44-50,268`: botão de limpar e remover só com ícone, sem `aria-label`. O componente não é usado no app. |
| A10 | baixa | fila | - | `combobox.tsx:73-83`: botão dentro de botão. Mesmo motivo. |
| A11 | baixa | fila | - | `ArtifactImageGallery.tsx:118`: `Image` com `width={0} height={0}` no lightbox. |
| A12 | baixa | corrigir | F4 | `BoardCardItem.tsx:177-185`: sem `select-none` durante o arraste, o texto do card pode ser selecionado. |
| A13 | baixa | corrigir | F4 | `BoardSearchDialog.tsx:196`: campo da busca sem `autoComplete="off"` e `spellCheck={false}`. |
| A14 | - | derrubado | - | `chart.tsx:85`: `dangerouslySetInnerHTML` monta CSS da configuração do gráfico, sem entrada da pessoa. |
| A15 | baixa | corrigir | F4 | Reticências: `"Buscar..."` em `translations/components/ui/select.ts:3` vira `"Buscar…"`; os placeholders de `account.ts:26` e `boards.ts:740` ganham `…`. |

### 1.7 Fila: próximas specs e tarefas diretas

| proposta | itens | tipo |
|---|---|---|
| Alvos de toque e botão em carregamento no design system (altura mínima 32 px, área de 44 px, `loading` que mantém o rótulo) | V16, V18 | spec curta |
| Meta em itens em vez de ponto médio, cabeçalho do quadro sem repetição, sobretítulo | V13, V14, V23 | tarefa direta |
| Foco e nomes acessíveis restantes | V17, V21 e os A que ficaram na fila | tarefa direta |
| Quebras e grades | V15, V19 | tarefa direta |
| Copy miúda e consistência de ação secundária | V20, V22, V24 | tarefa direta |
| Modo de exibição do quadro na URL | V25 | spec (muda fluxo) |
| Formulário do emulador | V10 | tarefa direta, baixa |
| Bundle do card e shell: `marked` sob demanda, `Navbar` como RSC | R12, R13 | tarefa direta depois de medir |
| Relógio único para os cards em espera | R14 | tarefa direta |
| Crossfade na troca de texto do selo | oportunidade de motion | tarefa direta |
| Landing a 390 px e botão índigo antigo | registro do levantamento | spec própria, se valer |

### 1.8 Brief de forma (Impeccable `shape` Operate, Hallmark App screens, Uizze `operate`)

Não há `PRODUCT.md` nem `DESIGN.md`; a autoridade visual é a `design-overhaul` e o código atual. A etapa roda sem
ninguém para responder, então as suposições estão marcadas e as decisões de copy foram para as Perguntas em aberto.

- Quem chega: quem opera o pipeline, no desktop durante o dia e no celular para conferir um card. O sucesso é saber
  onde está e o que depende dele sem ler duas vezes.
- Régua: densidade, consistência e estados. O acento `--signal` marca só a aba ativa, o foco e o que está rodando.
- Quatro estados por região: carregando é o esqueleto que já existe; vazio diz o que cabe ali e, quando há, a ação
  que preenche; erro diz o que houve e oferece a saída; cheio fica como está.
- Shell: a navegação do board tem a mesma largura em todas as abas. No celular a trilha vira um link "voltar" para o
  pai imediato; o título continua no H1.
- Selo: o ponto marca o estado de algo que muda com o tempo (card, ciclo, item de ciclo, spec, PR, descoberta,
  proposta, runner, convite). Papel, contagem e atributo não levam ponto. O pulso fica só no que roda agora.
- Motion: só mudança de estado e resposta, com os tokens que já existem. Nada de entrada coreografada.

Linhas de tela:

- `Tela · quadro · estados: carregando, não encontrado, vazio por coluna, arrastando, cheio` reutiliza `Header`, `BoardSectionNav`, `BoardColumn`, `BoardCardItem`, `NotReadyCards`, `NotFoundPage`.
- `Tela · card · estados: carregando, não encontrado, PR aberta aguardando, cheio` reutiliza `Header`, `PageHeader`, `CardTurnBadge`, `CardNextStep`, `SpecMarkdown`, `NotFoundPage`.
- `Tela · busca do board (⌘K) · estados: carregando, sem resultado, board vazio, cheio` reutiliza `Dialog`, `Command`.
- `Tela · configuração do board · estados: carregando, erro, cheio` reutiliza `Container`, `PageSkeleton`, `SettingsSection`.
- `Tela · detalhe da descoberta · estados: carregando, erro, vazio, cheio` reutiliza `Container`, `DiscoveryToggleField`, `EmptyState`.
- `Tela · novo ciclo · estados: carregando, vazio, inválido, enviando, cheio` reutiliza `Container`, `Form`, `Footer`, `EmptyState`.
- `Tela · detalhe do ciclo · estados: carregando, erro, vazio de atividade, cheio` reutiliza `CycleActivity`, `CycleProgressTable`, `CycleSummary`, `EmptyState`.
- `Tela · atividade do board · estados: carregando, vazio, erro, cheio` reutiliza `Container`, `EmptyState`.
- `Tela · credenciais · estados: carregando, sem runner, registrando, cheio` reutiliza `RunnerList`, `RunnerRegistrationPanel`, `EmptyState`.

## 2. Dados (Firestore) · 3. Contrato `@repo/sdk` · 4. API

N/A. Nenhuma coleção, tipo, rota, guard ou `error.code` novo. O 404 usa o status que as rotas já devolvem
(`BOARD_NOT_FOUND`, `CARD_NOT_FOUND`, `CYCLE_NOT_FOUND`, `DISCOVERY_NOT_FOUND`).

## 5. Zustand

### 5.1 Convenção

- **O que vai para store:** estado de interface do cliente que mais de um componente lê ou escreve e que muda com
  frequência: arraste, diálogo aberto e o pedido dele, anúncio para leitor de tela, busca aberta. Dado do servidor
  (cards, board, runners, eventos), cache, revalidação e otimismo continuam no React Query. Estado que só um
  componente usa continua em `useState`.
- **Onde mora:** co-localizado na feature, em `(stores)/` ao lado de `(hooks)/` e `(components)/`. Para o board:
  `app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/`. Store usada por mais de uma feature vai para
  `apps/app/shared/stores/`; nesta fatia nenhuma é. Nome do arquivo em camelCase (`boardDragStore.ts`), hook exportado
  `useBoardDragStore`.
- **Uma store por feature, nunca global.** Nada de store única do app.
- **Seletor obrigatório.** O componente lê com `useBoardDragStore((state) => state.dropColumnId === columnId)`. Ler a
  store inteira (`useBoardDragStore()`) é erro de revisão. Seletor que devolve objeto ou array usa `useShallow`.
  Ações ficam dentro da store e são lidas por seletor (são estáveis). Valor só usado num handler é lido com
  `useXStore.getState()` dentro do handler, sem assinatura.
- **Estado por board:** a store do board é zerada quando o board muda. A ação `reset()` roda no cleanup de um
  efeito do componente que monta a tela (`BoardClient`, `CardDetailClient`), para o arraste ou um diálogo de um board
  não aparecer em outro.
- **SSR no App Router:** store que nasce vazia (arraste, diálogo, anúncio) pode ser um `create()` no módulo, porque
  só é escrita em eventos do cliente e o servidor lê o estado inicial. Store que precisa de valor vindo do servidor
  usa `createStore` de `zustand/vanilla` dentro de um provider (`useState(() => createStore(...))`) e um hook que lê
  com `useStore(storeFromContext, selector)`. Isso evita compartilhar estado entre requisições no servidor e evita
  diferença de hidratação. A busca do board é o primeiro caso (recebe `isApplePlatform` do layout).
- **Teste:** cada store exporta só o hook; o teste zera com `useXStore.setState(useXStore.getInitialState(), true)`
  no `beforeEach`. Store de provider é testada montando o provider. Sem `setupFiles` global novo.
- **Sem middleware** (`persist`, `devtools`) nesta fatia. Preferência que sobrevive a recarga continua em cookie,
  como o modo de exibição (`boardViewMode.ts`).

### 5.2 Stores desta feature, em ordem de ganho

| store | fatia | estado | quem escreve | quem lê (por seletor) | ganho esperado |
|---|---|---|---|---|---|
| `boardDragStore` | F1 | `draggingCardId`, `draggingLane`, `dropColumnId`; `start(card)`, `over(columnId)`, `leave(columnId)`, `end()`, `reset()` | `ColumnCard` (dragstart/dragend), `BoardColumn` (dragover/dragleave) | `BoardColumn` (`isDropTarget`, `canDrop`), `ColumnCard` (`isDragging`) | trocar de coluna-alvo re-renderiza só a coluna que entra e a que sai, em vez de todas as colunas e cards (R1) |
| `boardSearchStore` (provider) | F1 | `open`, `isApplePlatform`; `openSearch()`, `toggle()`, `setOpen()` | atalho ⌘K no provider, `BoardSearchTrigger` | `BoardSearchDialog`, `BoardSearchTrigger` | troca o Context da busca pelo padrão de provider com valor do servidor. Ganho de render pequeno (o Context já era estável); serve de exemplo da convenção. O ganho por tecla vem de R5 |
| `boardAnnouncerStore` | F3 | `message`; `announce(text)` | `BoardClient` (mover, reordenar), `stageRunDialogStore` (disparar, parar) | `BoardAnnouncer` (o `<p aria-live>`) | anunciar não re-renderiza mais o quadro (R3) |
| `stageRunDialogStore` | F3 | `trigger: TriggerRequest \| null`, `stopCard: CardDTO \| null`, `newSpecOpen`; `requestTrigger()`, `requestStop()`, `openNewSpec()`, `close()`, `reset()` | `CardRunControls`, `CardMoveMenu`, botão Nova spec, coluna Rascunhos | `StageRunDialogs`, `NewSpecDialogHost` | abrir e fechar diálogo não re-renderiza o quadro; o `NewSpecDialog` só monta aberto (R4) |

Não migram: `DisplayTimeZoneProvider` (R20), `ApiAuthProvider` (booleano que muda uma vez), o modo de exibição
(`BoardClient.tsx:326`, muda no clique e vem de cookie; vai para a URL na fila V25) e o foco do card movido
(`useMovedCardMenuFocus`, um `ref` de DOM).

### 5.3 Versão

`zustand` `^5.0.8` em `dependencies` de `apps/app/package.json` (React 19.2, sem dependência de pares além de
`react`). Nenhum pacote novo em `packages/`: todas as stores são do app.

### 5.4 Medição para o `/test`

Instrumento: teste de componente Vitest que conta renders. Ele é o número de registro, porque roda igual antes e
depois e não depende de browser.

- `apps/app/__tests__/boardRenderCounts.test.tsx` monta `BoardColumns` com 6 colunas e 10 cards por coluna. Um
  `vi.mock` do módulo `BoardCardItem` embrulha o componente real e incrementa um contador por `card.id`; um `vi.mock`
  de `BoardColumn` faz o mesmo por `column.id`. Também envolve a árvore num `React.Profiler` e soma `actualDuration`.
- Cenários: (1) `dragstart` num card; (2) `dragover` em três colunas seguidas; (3) `drop`; (4) re-render do pai com um
  card alterado (simula o poll). O teste afirma o teto depois da mudança: no cenário 2, só as colunas que entram e
  saem re-renderizam e nenhum card; no cenário 4, só o card alterado.
- Antes: o `/test` roda o mesmo arquivo de teste numa `git worktree` de `origin/main` (sem a mudança, com o teste
  copiado) e registra as contagens no `report.md`, ao lado das contagens depois. As asserções de teto só valem
  depois; antes o teste roda em modo de registro (`RENDER_COUNT_REPORT=1` imprime e não afirma).
- Busca: `boardSearchDialog.test.tsx` conta chamadas de `cardSearchItems` (`vi.spyOn` no módulo
  `boardSearchItems`) ao digitar cinco caracteres. Antes: 5 ou mais; depois: 0 depois da montagem.
- No browser, o `/test` só confirma que nada piorou: arrastar, buscar e abrir diálogo continuam funcionando em claro,
  escuro e 390 px. O número vem do Vitest.

### 5.5 Documentação da regra

- `apps/app/CLAUDE.md`: seção nova "Estado de interface (Zustand)" com os itens da 5.1 em cinco linhas, e a seção
  "404" atualizada para os `not-found.tsx` de segmento (F2).
- `docs/review-checklist.md`, seção 2 (`apps/app`): três itens. Store só para estado de interface, dado do servidor no
  React Query. Leitura sempre por seletor (`useShallow` para objeto). Store de board com `reset()` e store com valor do
  servidor criada por provider.

## 6. Autorização e segurança

Nada muda nas camadas de autorização. O `notFound()` no servidor vem de uma resposta 404 da API, que trata "não
existe" e "sem acesso" igual. O 404 não mostra o código da requisição nem o id pedido. As stores não guardam token
nem segredo.

## 7. Fatias

Cada fatia tem blueprint, testes, critérios e commits próprios. A ordem é F1 → F2 → F3 → F4: F3 depende das stores e
da convenção de F1 e toca arquivos que F2 já mexeu.

### F1 · Fundação Zustand e busca do quadro

**Blueprint**

```
apps/app/package.json                                   + "zustand": "^5.0.8"; - "fuse.js" fica para F3 (R11)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (stores)/boardDragStore.ts                            novo
  (stores)/boardSearchStore.tsx                         novo (createStore + provider + useBoardSearchStore)
  (components)/BoardSearchProvider.tsx                  usa o provider da store; some o createContext
  (components)/BoardSearchTrigger.tsx                   lê openSearch e isApplePlatform por seletor
  (components)/BoardSearchDialog.tsx                    lê open/setOpen da store; itens e filtro separados (R5)
  (components)/BoardColumns.tsx                         sem useState de arraste; handlers usam getState()
  (components)/BoardColumn.tsx                          lê isDropTarget e canDrop por seletor
apps/app/shared/lib/formatDisplayDateTime.ts            useCallback nos dois hooks (R5)
apps/app/CLAUDE.md, docs/review-checklist.md            regra (5.5)
```

`boardDragStore.ts`

```ts
import type { CardDTO } from "@repo/sdk/src/types";
import { create } from "zustand";

type BoardDragState = {
    dragging: Pick<CardDTO, "id" | "slug" | "lane" | "stageKey"> | null;
    dropColumnId: string | null;
    start: (card: CardDTO) => void;
    over: (columnId: string) => void;
    leave: (columnId: string) => void;
    end: () => void;
    reset: () => void;
};

const initial = { dragging: null, dropColumnId: null };

export const useBoardDragStore = create<BoardDragState>()((set) => ({
    ...initial,
    start: (card) => set({ dragging: { id: card.id, slug: card.slug, lane: card.lane, stageKey: card.stageKey } }),
    over: (columnId) => set((state) => (state.dropColumnId === columnId ? state : { dropColumnId: columnId })),
    leave: (columnId) => set((state) => (state.dropColumnId === columnId ? { dropColumnId: null } : state)),
    end: () => set(initial),
    reset: () => set(initial),
}));
```

`BoardColumns.tsx` (pseudo-diff)

```diff
-    const [dragging, setDragging] = useState<CardDTO | null>(null);
-    const [dropColumnId, setDropColumnId] = useState<string | null>(null);
+    const { start, over, leave, end } = useBoardDragStore(useShallow((s) => ({ start: s.start, over: s.over, leave: s.leave, end: s.end })));
 ...
-    const dropOn = (grouped, index) => { const card = dragging; endDrag(); ...
+    const dropOn = (grouped, index) => {
+        const dragging = useBoardDragStore.getState().dragging;
+        end();
+        const card = dragging && cardsById.get(dragging.id); // cardsById: useMemo sobre columns
```

`canDropOn` vira uma função pura `canDropOn(dragging, column, canTrigger)` em `boardDrop.ts` (novo), usada pelo
seletor de `BoardColumn` (`useBoardDragStore((s) => canDropOn(s.dragging, column, canTrigger))`) e de `ColumnCard`.
`isDragging` em `ColumnCard`: `useBoardDragStore((s) => s.dragging?.id === card.id)`.

`boardSearchStore.tsx`

```ts
"use client";
import { createContext, type ReactNode, useContext, useState } from "react";
import { createStore, useStore } from "zustand";

type BoardSearchState = { open: boolean; isApplePlatform: boolean; setOpen: (open: boolean) => void; openSearch: () => void; toggle: () => void };
type BoardSearchStore = ReturnType<typeof createBoardSearchStore>;

const createBoardSearchStore = (isApplePlatform: boolean) =>
    createStore<BoardSearchState>()((set) => ({
        open: false,
        isApplePlatform,
        setOpen: (open) => set({ open }),
        openSearch: () => set({ open: true }),
        toggle: () => set((s) => ({ open: !s.open })),
    }));

const BoardSearchStoreContext = createContext<BoardSearchStore | null>(null);

export function BoardSearchStoreProvider({ isApplePlatform, children }: { isApplePlatform: boolean; children: ReactNode }) {
    const [store] = useState(() => createBoardSearchStore(isApplePlatform));
    return <BoardSearchStoreContext.Provider value={store}>{children}</BoardSearchStoreContext.Provider>;
}

export function useBoardSearchStore<T>(selector: (state: BoardSearchState) => T): T | null { ... }
```

O hook devolve `null` fora do provider, como o `useBoardSearch` de hoje. Na tela a `BoardSectionNav` só aparece dentro
de `[id]`, mas `boardSectionNav.test.tsx` monta a nav sozinha, e o `BoardSearchTrigger` continua sem desenhar nada
nesse caso.

`BoardSearchDialog.tsx` (R5)

```diff
+    const deferredQuery = useDeferredValue(query);
-    const groups = useMemo(() => { ... items: filterSearchItems(group.all, query) }, [..., query, ...]);
+    const allGroups = useMemo(() => [...cards, discoveries, cycles items...], [board?.config, boardId, cards.data, cycles.data, discoveries.data, formatDateTime, ...]);
+    const groups = useMemo(() => allGroups.map((g) => ({ ...g, items: filterSearchItems(g.all, deferredQuery) })), [allGroups, deferredQuery]);
```

`formatDisplayDateTime.ts`

```diff
 export function useFormatDisplayDateTime() {
     const timeZone = useDisplayTimeZone();
-    return (input) => formatDisplayDateTime(input, timeZone);
+    return useCallback((input) => formatDisplayDateTime(input, timeZone), [timeZone]);
 }
```

(o mesmo em `useFormatDisplayTime`).

**Testes**

| arquivo | nível | prova |
|---|---|---|
| `boardDragStore.test.ts` (novo) | unidade | `over` não troca o estado quando a coluna é a mesma; `leave` só limpa a coluna atual; `end` e `reset` voltam ao inicial. |
| `boardRenderCounts.test.tsx` (novo) | componente | contagens da seção 5.4, cenários 1 a 3 (o 4 entra em F3). |
| `boardColumnsMove.test.tsx` (existente) | componente | continua passando: arrastar e soltar ainda chama `onMove`/`onReorder` com os mesmos argumentos. |
| `boardSearch.test.tsx` (estender) | componente | ⌘K abre e fecha pela store; o gatilho abre; digitar não chama `cardSearchItems` de novo. |
| `boardSectionNav.test.tsx` (existente) | componente | a nav sem provider continua sem o gatilho de busca. |

**Critérios de aceite F1**

- [ ] **Arrastar continua igual**
  Arrastar um card entre colunas, para Tarefas e dentro de Tarefas move e reordena como antes, com o realce da coluna-alvo e o card semitransparente durante o arraste. Soltar fora de uma coluna válida não move nada e limpa o realce. Arrastar para uma etapa sem permissão de disparo continua recusado.

- [ ] **Arraste re-renderiza só o necessário**
  No `boardRenderCounts.test.tsx`, passar por três colunas seguidas re-renderiza só as colunas que ganham ou perdem o realce, e nenhum card. As contagens antes e depois estão no `report.md` do `/test`.

- [ ] **Busca do board pela store**
  ⌘K (Mac) ou Ctrl+K abre e fecha a busca em todas as abas do board; o gatilho da nav abre; Esc fecha e devolve o foco ao elemento de antes. Fora do layout do board o gatilho não aparece.

- [ ] **Digitar na busca não refaz a lista**
  Digitar cinco caracteres não reconstrói os itens de cards, descobertas e ciclos, só refiltra; o teste conta zero chamadas de `cardSearchItems` depois da montagem. Os resultados, o vazio "Nada encontrado" e o "board vazio" continuam iguais.

- [ ] **Convenção registrada**
  `apps/app/CLAUDE.md` e `docs/review-checklist.md` têm a regra da seção 5.1. Nenhuma store guarda dado vindo da API.

**Commits F1**

1. `chore(app): add zustand`  (só `package.json` e lockfile)
2. `perf(app): move board drag state to a store`  (store, `BoardColumns`, `BoardColumn`, `boardDrop.ts`, testes)
3. `refactor(app): board search open state in a provider store`  (store, provider, trigger, diálogo, teste)
4. `perf(app): build search items once per open`  (diálogo, `formatDisplayDateTime`, teste)
5. `docs(app): client state convention`  (`apps/app/CLAUDE.md`, `docs/review-checklist.md`)

### F2 · Correções altas e médias do levantamento visual

Escopo e blueprint iguais à primeira versão deste plano; repetidos aqui por completo porque o `desenvolvedor` lê só
este arquivo.

**Componentes compartilhados (`apps/app/shared/components/ui/`)**

- `Container.tsx`: o `header` sai da largura estreita. Com `width="narrow"`, só o corpo é envolvido numa `div` com
  `PAGE_NARROW_CLASS`; a barra fixa de ações continua dentro do corpo.
- `PageSkeleton.tsx`: a mesma estrutura, para o título não pular.
- `Header.tsx`: abaixo de `md`, com trilha, mostra só o pai imediato como link com ícone de voltar e `aria-label`
  "Voltar para {page}", e esconde ancestrais e a página atual (o H1 já diz onde a pessoa está). Sem trilha, o título
  como hoje. Desktop sem mudança. O rótulo chega por prop `backLabel` montada no consumidor, para o `Header`
  continuar sem hook.
- `EmptyState.tsx` (novo): `{ description; title?; action?; className? }`. Sem `title` é a nota tracejada que oito
  telas copiam; com `title`, a mesma caixa com título, descrição e ação, à esquerda, no topo da região. Não usa o
  `Empty` do design system porque ele centraliza e estica (`empty.tsx:8`).
- `NotFoundPage.tsx`: props opcionais `{ title?, description?, actionLabel?, actionHref?, embedded? }`. Sem props,
  igual. Com `embedded`, altura de região em vez de `min-h-dvh`.

**404 de board e card (V3)**

- `apps/app/lib/server/notFoundIfMissing.ts` (novo): lê `queryClient.getQueryState(key)?.error` de cada chave e chama
  `notFound()` se algum for 404 (`new FormattedError(error).status === HTTP_STATUS.NOT_FOUND`). Sem requisição nova.
- Chamado nas 11 páginas de `boards/(pages)/[id]` depois do `Promise.all`, com a chave do board e, nas de detalhe, a do
  card, ciclo ou descoberta.
- `[id]/not-found.tsx` (novo): `NotFoundPage embedded` com texto de board e "Voltar aos boards".
- `[id]/cards/[slug]/not-found.tsx` (novo) + `CardNotFoundAction.tsx` (cliente, `useParams()`): texto de card e
  "Voltar ao quadro".
- Ciclo e descoberta inexistentes caem no `not-found.tsx` do board.
- Erro depois da carga (board apagado com a tela aberta) continua no `LoadErrorState`. `withRequestId` fica como está
  (`panelErrorRequestId.test.tsx`).

```ts
export function notFoundIfMissing(queryClient: QueryClient, ...keys: QueryKey[]): void {
    const missing = keys.some((key) => {
        const error = queryClient.getQueryState(key)?.error;
        return error != null && new FormattedError(error).status === HTTP_STATUS.NOT_FOUND;
    });
    if (missing) {
        notFound();
    }
}
```

**Ajustes locais**

- V4: `BoardColumnsPreview.tsx:186` e `cardBlockerMessage.ts:34,38-41` passam o status por `specStatusLabel`.
- V5: `SpecMarkdown.tsx` exporta `SpecInlineMarkdown({ content, links })` com o `renderInline` existente.
  `CycleActivity` recebe `links` (repositório do board, `ref` = branch base, `documentPath: ""`, como
  `CardDetailClient.tsx:419-424`).
- V6: as oito notas viram `<EmptyState description />`; a Atividade usa `<EmptyState title description />`; copy nova
  para o vazio de Ciclos e da coluna de etapa.
- V7: `dot` em `CardStateBadge.tsx:26` (sempre), `DiscoveryStatusBadge.tsx:25,33`, `ProposalCard.tsx:43`,
  `DecidedProposalList.tsx:49-60`, `RunnerList.tsx:104`. `CycleProgressTable.tsx:129-136` usa
  `<Badge dot variant={ITEM_STATUS_VARIANT[row.status]}>` (pending/skipped/stopped `neutral`, running `info` com
  `pulse`, done `success`, waiting_input `warning`, failed `destructive`). `cycles.itemStatus` com maiúscula.
- V8: `cardTurnStatus.ts` ganha `{ kind: "pull_request_open" }` quando `lane === "stage"`, `state === "idle"`,
  `activeRunId === null` e `pullRequest?.state === "open"`. `CardTurnBadge` desenha `Badge dot variant="neutral"`
  com `GitPullRequestIcon` e "PR aberta"; `nextStepOf` devolve `tone: "waiting"` com a frase nova. Sai o ramo
  `waitsForMerge` de `cardRunReason.ts:38-45` e a chave `runReason.awaitingMerge`.
- V9: `DiscoveryToggleField` com `labelId = useId()`, `FormLabel id={labelId}`, `aria-labelledby={labelId}` nos dois
  `ToggleGroup`; `GROUP_CLASS` com `w-fit max-w-full`.
- V11: `whitespace-nowrap` na contagem de `NotReadyCards.tsx:113`.
- V12: `Footer` com `disabled={isPending || slugs.length === 0}` e rótulo `submitNone` com zero specs; `specs.hint`
  sem "Toque".

```diff
 // Container.tsx
-        <div className={cn(PAGE_BODY_CLASS, width === "narrow" && PAGE_NARROW_CLASS, className)}>
+        <div className={cn(PAGE_BODY_CLASS, className)}>
             {header ? <div className={PAGE_HEADER_SPACING_CLASS}>{header}</div> : null}
-            {renderBody()}
+            {width === "narrow" ? <div className={cn("flex w-full flex-1 flex-col", PAGE_NARROW_CLASS)}>{renderBody()}</div> : renderBody()}
```

```diff
 // Header.tsx
+        {parent ? (
+            <BreadcrumbItem className="min-w-0 md:hidden">
+                <BreadcrumbLink aria-label={fillMessage(backLabel, { page: parent.label })} className="inline-flex items-center gap-1" href={parent.href}>
+                    <ChevronLeftIcon aria-hidden className="size-4 shrink-0" />
+                    <span className="truncate">{parent.label}</span>
+                </BreadcrumbLink>
+            </BreadcrumbItem>
+        ) : null}
-        <BreadcrumbItem className="min-w-0">
+        <BreadcrumbItem className={cn("min-w-0", parent && "hidden md:inline-flex")}>
```

```diff
 // cardTurnStatus.ts
+    | { kind: "pull_request_open" }
 ...
-    return { kind: "none", state: displayCardState(card) };
+    return waitsOnPullRequest(card) ? { kind: "pull_request_open" } : { kind: "none", state: displayCardState(card) };
```

**Testes F2**

| arquivo | nível | prova |
|---|---|---|
| `pageShell.test.tsx` (estender) | componente | Com `width="narrow"`, o `header` fica fora do `max-w-4xl`; `PageSkeleton` igual. |
| `headerBreadcrumbs.test.tsx` (novo) | componente | O pai imediato é link com `aria-label` "Voltar para …" visível no celular; ancestrais e página atual com `hidden md:…`; sem trilha, o título aparece. |
| `notFoundIfMissing.test.ts` (novo) | unidade | `notFound` chamado com erro axios 404; não com sucesso, 500 ou sem estado. |
| `notFoundPageHomeLink.test.tsx` (estender) | componente | Props sobrescrevem título, descrição e link; sem props, igual. |
| `emptyState.test.tsx` (novo) | componente | Sem `title`, só a descrição; com `title` e `action`, os três. |
| `cardBlockerMessage.test.ts` (estender) | unidade | `deferred` → "Adiada", `proposed` → "Proposta"; desconhecido como veio. |
| `cardNextStep.test.tsx` (estender) | unidade | PR aberta em card parado → `pull_request_open` e `tone: "waiting"`; PR fechada ou card rodando, não. |
| `cycleDetailClient.test.tsx` (estender) | componente | Atividade com `` `/analyze x` `` mostra `code`. |
| `newDiscoveryForm.test.tsx` (estender) | componente | `getByRole("group"/"radiogroup", { name: <rótulo> })` acha os grupos. |
| `newCycleClient.test.tsx` (estender) | componente | Zero specs: botão desabilitado com `submitNone`; uma spec: `submitOne`. |

Testes que esperam "Parado" sem ponto, "Aguardando o merge" ou "Iniciar ciclo com 0 specs" precisam de ajuste
(`cardRunActions.test.tsx`, `cardNextStep.test.tsx`, `newCycleClient.test.tsx`).

**Critérios de aceite F2**

- [ ] **Navegação do board com largura única**
  Em Configuração, no detalhe da descoberta, no Novo ciclo e na Conta, a navegação e o cabeçalho ocupam a mesma largura que nas abas largas, e só o conteúdo fica limitado a `max-w-4xl`. Nenhuma aba aparece cortada no desktop em claro e escuro, e a página não muda de largura ao trocar de aba. O esqueleto de carregamento segue a mesma estrutura, sem salto do título.

- [ ] **Caminho de volta no celular**
  A 390 px, toda página com trilha mostra o pai imediato como link com ícone de voltar e nome acessível "Voltar para <pai>". No card, o link leva ao quadro do board. A lista de boards, sem trilha, continua mostrando o título. No desktop a trilha completa não muda.

- [ ] **404 de board e de card**
  `/boards/<id-inexistente>` (ou sem acesso) mostra título, explicação e "Voltar aos boards", sem abas, sem trilha do board e sem código de erro. `/boards/<id>/cards/<slug-inexistente>` mostra o texto de card com "Voltar ao quadro" apontando para o board. Ciclo e descoberta inexistentes caem no 404 do board. Erro 500 no prefetch não vira 404: a página carrega e mostra o `LoadErrorState`. O status HTTP dessas URLs é 200: toda rota do board fica dentro de um `loading.tsx`, então o Next já começou a transmitir a resposta quando a página chama `notFound()`, e a partir daí ele só troca o conteúdo pela página de 404 e marca `noindex`. Como o app é privado e nenhum robô chega lá, o 200 com `noindex` é aceito.

- [ ] **Status de spec traduzidos**
  A prévia das colunas no novo board e os cards não prontos dizem o status em português ("Aprovada", "Adiada", "Proposta"). Status que o contrato não conhece aparece como está no arquivo, sem quebrar a frase.

- [ ] **Atividade do ciclo com markdown inline**
  A atividade do ciclo desenha `code`, negrito e links da primeira linha como a linha do tempo do card, sem acento grave ou asterisco cru. Link relativo resolve para o repositório do board na branch base.

- [ ] **Vazios com um formato**
  Atividade, decisões do ciclo, histórico de descobertas, runners, specs do novo ciclo, atividade do ciclo, dispositivos da conta e rascunho de spec usam o mesmo `EmptyState`, no topo da região. A Atividade do board mostra título e texto, sem ícone grande centralizado. A coluna de etapa vazia que não é a primeira explica de onde chegam os cards, e o vazio de Ciclos aponta "Novo ciclo".

- [ ] **Regra única do ponto nos selos**
  Todo selo de estado (card, ciclo, item do ciclo, spec, PR, descoberta, proposta, saúde e conexão do runner, convite pendente) tem ponto; o pulso só no que roda agora. Papel, contagem, "Fora do índice", "Concluído pela sincronização" e voltas de retrabalho não têm ponto. Na tabela do ciclo, o estado de cada spec é selo.

- [ ] **Card com PR aberta diz o que espera**
  Card parado numa etapa com PR aberta que ainda não pode receber merge mostra "PR aberta" e a caixa "O que acontece agora" com a frase de espera, no card e no quadro, sem a linha solta "Aguardando o merge". Com PR mesclável e checks passando continua "Sua vez"; com PR fechada ou mesclada, o selo segue o estado do card.

- [ ] **Grupos da Descoberta com nome acessível**
  Cada grupo de opções da nova descoberta tem como nome o rótulo visível, não a concatenação das opções. A trilha cinza acompanha a largura das opções e quebra linha a 390 px sem rolagem horizontal.

- [ ] **Novo ciclo não começa com zero specs**
  Sem spec escolhida, o botão fica desabilitado e diz para escolher ao menos uma; não existe "Iniciar ciclo com 0 specs". Com uma, "Iniciar ciclo com 1 spec"; com várias, a contagem. Clique duplo no envio continua bloqueado. A dica não fala em toque.

- [ ] **Contagem da coluna "Não prontas" sem quebra**
  O título do grupo pode quebrar; a contagem ("2 specs") fica numa linha. A rolagem interna da coluna é igual à das outras.

**Commits F2**

1. `feat(app): page shell keeps the board nav at full width and a back link on mobile` (Container, PageSkeleton, Header, testes)
2. `feat(app): not-found pages for missing boards and cards` (notFoundIfMissing, NotFoundPage, not-found.tsx, 11 páginas, `apps/app/CLAUDE.md` § 404, testes)
3. `feat(app): shared empty state` (EmptyState e consumidores, teste)
4. `feat(app): status badges follow one dot rule and an open pull request has its own state` (V7, V8, testes)
5. `fix(app): translated statuses, inline markdown in cycle activity, accessible discovery groups, new cycle guard` (V4, V5, V9, V11, V12, testes)

### F3 · Renderização e bundle

**Blueprint**

```
boards/(stores)/boardAnnouncerStore.ts                  novo
boards/(stores)/stageRunDialogStore.ts                  novo
boards/(components)/BoardAnnouncer.tsx                  novo: <p aria-live="polite"> que lê a store
boards/(components)/StageRunDialogs.tsx                 novo: TriggerStageDialog/StopRunDialog montados só com pedido aberto
boards/(components)/NewSpecDialogHost.tsx               novo: NewSpecDialog montado só com newSpecOpen
boards/(components)/useStageRunDialogs.tsx              vira fino: onCommand/requestTrigger escrevem na store; não devolve mais `dialogs`
boards/(pages)/[id]/BoardClient.tsx                     sem announcement, sem isOpen; reset() das stores no cleanup; callbacks estáveis
boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx   usa StageRunDialogs; reset() no cleanup
boards/(components)/BoardColumns.tsx                    ColumnCard com memo; callbacks recebem o card; runControls chamado no filho
boards/(components)/BoardCardItem.tsx                   memo
boards/(components)/BoardListView.tsx                   linhas com memo e callbacks estáveis
boards/(components)/SpecMarkdown.tsx                    useMemo no lexer (R6)
boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx   RegistrationCountdown folha; poll derivado (R7)
boards/(components)/CardNextStep.tsx                    refetch só quando runKey muda (R10)
boards/(components)/CardMoveMenu.tsx, BoardMembersTable.tsx, BoardStagesTable.tsx, cycles/BoardCyclesClient.tsx   import direto (R9)
packages/next-config/index.ts                           optimizePackageImports: ["@repo/design-system"] (R9)
packages/auth/provider.tsx                              useMemo no value (R8)
apps/app/package.json                                   - fuse.js (R11)
```

`stageRunDialogStore.ts`

```ts
type StageRunDialogState = {
    trigger: TriggerRequest | null;
    stopCard: CardDTO | null;
    newSpecOpen: boolean;
    requestTrigger: (request: TriggerRequest) => void;
    requestStop: (card: CardDTO) => void;
    openNewSpec: () => void;
    close: () => void;
    reset: () => void;
};
```

O `focusReturn` (`useStageRunDialogs.tsx:50-70`) fica dentro de `StageRunDialogs`, num `ref`; `rememberOpener` roda
na ação da store antes do `set`, com `document.activeElement`. O comportamento de devolver o foco ao card
(`runDialogFocus.test.tsx`) não muda.

`BoardColumns.tsx` (R2)

```diff
-function ColumnCard({ ..., runControls, onDragStart, onDragEnd, onDropOnCard, onMove, onReorder }: ColumnCardProps) {
+const ColumnCard = memo(function ColumnCard({ card, index, columnId, renderRunControls, onMoveCard, onReorderCard, onDropOnCard, ... }: ColumnCardProps) {
+    const isDragging = useBoardDragStore((s) => s.dragging?.id === card.id);
+    const runControls = renderRunControls?.(card);
```

`onMoveCard(card, destination)`, `onReorderCard(card, index)` e `onDropOnCard(columnId, index)` são criados uma vez
no `BoardColumns` com `useCallback`, e `moveCard`, `reorderCard`, `cardHref`, `renderRunControls`, `notReady` no
`BoardClient` com `useCallback`/`useMemo`. `screenColumns` com `useMemo` sobre `columns`.

**Testes F3**

| arquivo | nível | prova |
|---|---|---|
| `boardRenderCounts.test.tsx` (estender) | componente | Cenário 4: re-render do pai com um card alterado re-renderiza só esse card; anunciar re-renderiza só o `BoardAnnouncer`; abrir o diálogo de disparo não re-renderiza nenhum card. |
| `stageRunDialogStore.test.ts` (novo) | unidade | `requestTrigger`/`requestStop`/`close`/`reset`. |
| `runDialogFocus.test.tsx` (existente) | componente | continua passando: fechar o diálogo devolve o foco ao card. |
| `boardColumnsMove.test.tsx`, `boardListView.test.tsx`, `cardRunActions.test.tsx` (existentes) | componente | continuam passando com os callbacks novos. |
| `newSpecDialog.test.tsx` (existente) | componente | abrir pela coluna Rascunhos ainda abre o diálogo; fechado, o formulário não está montado. |
| `boardCredentialsCountdown.test.tsx` (novo) | componente | com registro aberto, o tick re-renderiza só a contagem (contador por `vi.mock` da tabela de runners). |
| `cardNextStep.test.tsx` (estender) | componente | montar duas vezes com o mesmo `runKey` chama `refetch` só quando o `runKey` muda. |

**Critérios de aceite F3**

- [ ] **Poll muda só o card que mudou**
  Com um run ativo, quando o poll traz um card alterado, só esse card re-renderiza no `boardRenderCounts.test.tsx`; os outros mantêm a contagem. Visualmente o quadro mostra o estado novo do card como antes, sem piscar os demais.

- [ ] **Anúncio sem re-render do quadro**
  Mover, reordenar, disparar e parar um card continuam anunciando o resultado para leitor de tela (região `aria-live` com o mesmo texto de hoje). O anúncio não re-renderiza colunas nem cards.

- [ ] **Diálogos de run e Nova spec pela store**
  Disparar, parar, rodar agora e Nova spec abrem e fecham como hoje no quadro, na Lista e no card. Fechar devolve o foco ao card de origem. O formulário de Nova spec não está montado com o diálogo fechado. Trocar de board com um diálogo aberto não leva o diálogo para o outro board.

- [ ] **Credenciais sem tick na página inteira**
  Com um registro de runner aberto, a contagem regressiva continua atualizando a cada segundo e o poll de runners liga e desliga igual. Só a contagem re-renderiza por segundo.

- [ ] **Card não refaz runners à toa**
  Abrir o card e voltar a ele não busca a lista de runners de novo se o run e o turno não mudaram; mudar o turno ainda busca.

- [ ] **Bundle sem recharts no quadro**
  O relatório `ANALYZE=true` do build mostra que o chunk do quadro e do card não inclui `recharts`, `embla-carousel` nem `react-day-picker`. `fuse.js` saiu do `package.json` e o build passa.

- [ ] **Sessão estável**
  Login, logout e troca de token continuam funcionando; o `AuthProvider` só muda o valor do Context quando um dos cinco campos muda.

**Commits F3**

1. `perf(auth): memoize the auth context value` (packages/auth)
2. `perf(packages): optimize design-system imports` (packages/next-config)
3. `perf(app): board cards re-render only when their card changes` (memo, callbacks, `boardRenderCounts` cenário 4)
4. `perf(app): announcer and run dialogs in board stores` (stores, `BoardAnnouncer`, `StageRunDialogs`, `NewSpecDialogHost`, testes)
5. `perf(app): smaller fixes in markdown, credentials and next step` (R6, R7, R10, testes)
6. `perf(app): direct design-system imports and drop fuse.js` (R9 no app, R11)

### F4 · Motion e acessibilidade

**Blueprint de motion**

```css
/* packages/design-system/styles/globals.css, dentro do @theme, ao lado dos keyframes do accordion */
--animate-collapsible-down: collapsible-down 0.2s var(--ease-out);
--animate-collapsible-up: collapsible-up 0.15s var(--ease-out);
@keyframes collapsible-down { from { height: 0; } to { height: var(--radix-collapsible-content-height); } }
@keyframes collapsible-up { from { height: var(--radix-collapsible-content-height); } to { height: 0; } }

/* bloco @media (prefers-reduced-motion: reduce) existente */
[data-slot="switch-thumb"], [data-slot="mode-toggle-icon"] { transition-property: color, background-color, opacity !important; }
[data-slot="collapsible-content"] { animation: none !important; }
```

- `collapsible.tsx:27`: `className={cn("overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up", className)}` e repassar `className`.
- `mode-toggle.tsx:14`: `data-slot="mode-toggle-icon"` no ícone animado.
- Chevrons (M3): `transition-transform duration-150 ease-(--ease-out)` em `accordion.tsx:43`, `NotReadyCards.tsx:152`, `BoardListView.tsx:290`, `RunnerRegistrationPanel.tsx:171`.
- `BoardColumn.tsx:103-104` (M4): `transition-[background-color,outline-color] duration-150 ease-(--ease-out)` na `section`.
- `CycleSummary.tsx:108` (M5): `origin-left transition-transform duration-200 ease-(--ease-out)` com `style={{ transform: \`scaleX(${percent / 100})\` }}` e largura fixa `w-full`.
- `responsive-image.tsx:45,72` (M6): `motion-safe:animate-pulse bg-muted` e `duration-200`.

**Blueprint de acessibilidade**

- A1 `BoardsListClient.tsx:31-38`: `<Button asChild><Link href={routes.boards.create.url}>…</Link></Button>`; sai o `useRouter` se ficar sem uso.
- A2 `AccountProfileForm.tsx:83,95,109`: `autoComplete="name"`, `"tel"`, `"url"`; `spellCheck={false}` e `autoCapitalize="none"` no avatar. Os `HookForm*` repassam `{...rest}` ao input.
- A3 `DiscoveryDetailHeader.tsx:44` e `CycleSummary.tsx:98`: `<p aria-live="polite" className="sr-only">` com o texto do status já exibido (mesmo dicionário, sem chave nova).
- A4 `tabs.tsx:84`: `cn("flex-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-md", className)`.
- A6 `dialog.tsx:73`, `sheet.tsx:79`: `focus:` vira `focus-visible:` nas classes de anel e outline.
- A7 `globals.css`, na camada base ao lado da linha 178: `button, a, [role="button"], input, label, select, textarea { touch-action: manipulation; }`.
- A8 `title={card.title}` em `BoardCardItem.tsx:209`; `title` com o texto em `BoardColumn.tsx:48,58,119` e nos itens truncados de `Header.tsx`.
- A12 `BoardCardItem.tsx:177-185`: `isDragging && "select-none"`.
- A13 `BoardSearchDialog.tsx:196`: `autoComplete="off" spellCheck={false}` no `CommandInput`.
- A15: as três strings de copy (seção 10).

**Testes F4**

| arquivo | nível | prova |
|---|---|---|
| `collapsibleMotion.test.tsx` (novo, design system) | componente | `CollapsibleContent` aberto tem `animate-collapsible-down` e `overflow-hidden`; fechado, `animate-collapsible-up`. |
| `boardThemeTokens.test.ts` (estender) | unidade | `globals.css` declara `--animate-collapsible-down/up` e o bloco de reduced motion cita `switch-thumb` e `collapsible-content`. |
| `boardsList.test.tsx` (novo) | componente | "Novo board" é um link com `href` da rota de criação. |
| `accountProfileForm.test.tsx` (novo ou estender `accountFormSchema`) | componente | os três campos têm o `autocomplete` esperado. |
| `tabsFocus.test.tsx` (novo, design system) | componente | `TabsContent` tem as classes `focus-visible:ring-*`. |

**Critérios de aceite F4**

- [ ] **Recolher e expandir com transição**
  Os grupos de "Não prontas", as seções da Lista e os primeiros passos do runner abrem em 200 ms e fecham em 150 ms, sem cortar conteúdo e sem salto de layout no fim. Com reduced motion ligado, abrem e fecham sem animação de altura.

- [ ] **Reduced motion cobre switch e tema**
  Com `prefers-reduced-motion: reduce`, o polegar do switch e o ícone do botão de tema trocam de posição sem deslizar; a cor continua mudando. Sem reduced motion, o comportamento atual se mantém.

- [ ] **Um só giro de chevron**
  Todos os chevrons de abrir e fechar giram em 150 ms com a mesma curva.

- [ ] **Realce de coluna e barra de progresso suaves**
  O realce da coluna-alvo no arraste aparece e some em 150 ms. A barra de progresso do ciclo cresce por escala, em 200 ms, sem animar largura.

- [ ] **Imagem carregando sem cinza cru**
  O placeholder de imagem usa o token de fundo neutro nos dois temas e só pulsa sem reduced motion.

- [ ] **Novo board é link**
  O botão "Novo board" abre a criação no clique e em nova aba com Cmd/Ctrl+clique ou clique do meio; o leitor de tela o anuncia como link.

- [ ] **Foco visível nas abas e nos diálogos**
  Ao navegar por Tab, o painel de uma aba (card, conta) mostra anel ao receber foco; o botão de fechar de diálogo e sheet mostra anel só com teclado, não no clique. Em claro e escuro.

- [ ] **Status vivos anunciados**
  Com leitor de tela, a mudança de status da descoberta (Pesquisando → para decidir) e o avanço do contador do ciclo são anunciados uma vez, sem repetir a cada poll quando nada mudou.

- [ ] **Formulários e busca com os atributos certos**
  Nome, telefone e avatar da conta sugerem o preenchimento do navegador; a busca do board não sugere histórico nem corrige ortografia.

- [ ] **Texto cortado legível**
  Título de card cortado em três linhas, títulos de coluna e itens da trilha mostram o texto completo ao passar o mouse.

- [ ] **Arraste e toque**
  Arrastar um card não seleciona o texto dele. Tocar em botões e links no celular não espera o atraso de duplo toque.

**Commits F4**

1. `feat(design-system): collapsible motion and reduced-motion coverage` (globals.css, collapsible, mode-toggle, accordion chevron, responsive-image, teste)
2. `style(app): consistent chevrons, drop target and progress motion` (M3 no app, M4, M5)
3. `fix(design-system): visible focus on tab panels and dialog close, touch-action on controls` (A4, A6, A7, teste)
4. `fix(app): link for new board, autocomplete, live status, titles on truncated text` (A1, A2, A3, A8, A12, A13, testes)

## 8. O que o `/test` vai percorrer

Pilha local com emulador (`pnpm stack:up` ou `pnpm emulators` + `pnpm seed` + `pnpm dev`), dados como no
levantamento: import de `agent-board-demo/sample-app`, sincronização do backlog, disparo da Análise com o executor de
teste até Aguardando PR, um ciclo com uma spec e uma descoberta. Viewports 1440x900 e 390x844, claro e escuro.
Reduced motion pelo `agent-browser` com emulação de `prefers-reduced-motion`.

| fluxo | como produzir | o que olhar |
|---|---|---|
| Medição de render | `pnpm --filter app test boardRenderCounts boardSearch` no branch e numa worktree de `origin/main` com `RENDER_COUNT_REPORT=1` | contagens antes e depois no `report.md` (seção 5.4) |
| Bundle | `ANALYZE=true pnpm --filter app build` | chunk do quadro e do card sem `recharts`, `embla-carousel`, `react-day-picker` |
| Arrastar | quadro com cards em Tarefas e numa etapa | mover, reordenar, realce suave, recusa sem permissão |
| Busca ⌘K | qualquer aba do board | abre, filtra, navega, fecha devolvendo o foco |
| Diálogos | disparar, parar e Nova spec no quadro, na Lista e no card | abre, fecha, foco volta ao card, anúncio no leitor |
| Trocar de aba | Quadro, Ciclos, Descobertas, Membros, Configuração, Atividade, Credenciais | navegação com a mesma largura; nada cortado |
| Voltar no celular | 390 px no card, na configuração e no novo ciclo | "‹ <pai>" leva ao pai |
| 404 | `/pt-br/boards/nao-existe`, `/pt-br/boards/<id>/cards/nao-existe` | página 404 sem abas nem UUID; HTTP 200 com `noindex` (ver o critério do 404) |
| Status traduzidos | wizard de novo board, "Não prontas" com spec `deferred` ou dependência `proposed` | sem status em inglês |
| Atividade do ciclo | detalhe do ciclo depois do disparo | comando em `code` |
| Vazios | board recém-importado, ciclo sem decisões, Credenciais sem runner, coluna de etapa vazia | mesma caixa no topo; coluna explica |
| Selos | card em Aguardando PR, ciclo terminado, descoberta com propostas, runner online | ponto em todo estado; mesma palavra para concluído |
| PR aberta não mesclável | card do executor de teste com checks pendentes | "PR aberta" e caixa de espera |
| Descoberta e leitor de tela | árvore de acessibilidade da nova descoberta | grupos com nome do rótulo |
| Novo ciclo com zero specs | abrir sem escolher | botão desabilitado |
| Recolher/expandir | "Não prontas", Lista, primeiros passos do runner | transição; sem animação com reduced motion |
| Credenciais | abrir registro de runner | contagem por segundo, página estável |

Não observável sem roteiro do executor de teste: card com pergunta pendente e card com falha. Esta feature só muda o
ponto do selo deles, coberto por teste de componente.

## 9. Critérios de aceite transversais

- [ ] **Temas e celular**
  Todas as telas tocadas foram vistas em claro, escuro e a 390 px, sem rolagem horizontal da página, com contraste AA e anel de foco visível nos links e botões novos (link de voltar, botões do 404).

- [ ] **Copy pelo dicionário**
  O diff não tem string de UI fora de `@repo/internationalization`, inclusive `aria-label` do link de voltar, textos do 404 e rótulos acessíveis novos.

- [ ] **Store só com estado de interface**
  Nenhuma store guarda resposta da API; todo componente lê store por seletor; as stores do board são zeradas ao trocar de board.

## 10. Chaves de i18n (pt-br) e ordem geral

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
notFound: {
    board: { title: "Board não encontrado", description: "O board não existe ou você não tem acesso ao repositório dele no GitHub.", action: "Voltar aos boards" },
    card: { title: "Card não encontrado", description: "O card não está mais neste board ou o endereço está errado.", action: "Voltar ao quadro" },
},
board: {
    columns: {
        backlog: { body: "Specs com o status {status} em {index}" },                       // alterada
        empty: { other: "Os cards chegam aqui quando a etapa anterior termina." },         // alterada (pergunta 3)
    },
    card: {
        turn: { pullRequestOpen: "PR aberta" },                                           // nova
        runReason: { awaitingMerge },                                                     // remover
    },
},
cardDetail: { nextStep: { pullRequestOpen: "A PR está aberta e espera os checks e o merge. O card vai para Concluído depois do merge." } },
cycles: {
    list: { empty: "Nenhum ciclo ainda. Use Novo ciclo para escolher as specs." },        // alterada
    status: { finished: "Concluído" },                                                    // alterada (pergunta 2)
    itemStatus: { pending: "Aguardando a vez", running: "Rodando", done: "Pronta", waiting_input: "Aguardando você", failed: "Falhou", skipped: "Pulada", stopped: "Parada" },
    new: { specs: { hint: "Escolha as specs na ordem em que devem rodar." }, submitNone: "Escolha ao menos uma spec" },
},
```

Em `packages/internationalization/translations/components/ui/breadcrumb.ts` (novo, registrado no índice de
`components` ao lado de `footer.ts`): `{ "pt-br": { backTo: "Voltar para {page}" } }`.

Reticências (A15): `translations/components/ui/select.ts:3` `"Buscar…"`; `apps/app/pages/common/account.ts:26` e
`boards.ts:740` com `…` no fim do placeholder.

Sem `apiErrors` novo.

Ordem geral de commit, respeitando "um commit por app ou pacote": F1 (app, docs) → F2 (app) → F3 (auth,
next-config, app) → F4 (design-system, app) → `feat(internationalization)` com todas as chaves → `docs(features):
ui-ux-polish`. Os commits do app dependem das chaves para o typecheck; o `revisor-codigo` pode adiantar o commit de
i18n para cada fatia compilar sozinha.

## Perguntas em aberto

Respondidas em 2026-12-02: o usuário aceitou as seis recomendações. Elas valem como decisão consolidada do
plano; as alternativas ficam registradas abaixo só como histórico.

1. **Copy do 404.** "O board não existe ou você não tem acesso ao repositório dele no GitHub." Recomendação: manter,
   porque a API responde 404 nos dois casos.
2. **Uma palavra para "terminou".** Hoje há "Terminado" (ciclo), "Concluída" (spec), "Concluído" (coluna) e
   "Terminados" (dica da coluna). Recomendação: ciclo passa a "Concluído"; spec fica "Concluída"; a dica da coluna
   troca "Terminados" por "Depois do merge".
3. **Vazio da coluna de etapa.** Hoje "Nenhum card". Recomendação: "Os cards chegam aqui quando a etapa anterior
   termina.", mantendo "Arraste um card de Tarefas para cá." na primeira etapa.
4. **Selo do card com PR aberta que ainda não pode receber merge.** Recomendação: "PR aberta", com a caixa "O que
   acontece agora" explicando a espera. Alternativa: "Aguardando o merge".
5. **Por onde o Zustand começa.** O pedido era começar pela busca do quadro, mas o código mostra que o Context da
   busca já é estável e não re-renderiza o quadro a cada tecla (seção 1.4). O ganho medível de renderização está no
   arraste (R1) e no estado do `BoardClient` (R3, R4); o ganho por tecla vem de separar os itens do filtro (R5), sem
   store. Recomendação: F1 faz as duas coisas, com a busca migrada para a store de provider como exemplo da convenção
   (com valor vindo do servidor) e o arraste como primeiro ganho medido. Alternativa: F1 só com a busca e o arraste
   em F3.
6. **Card recém-movido com fade de entrada.** Hoje o card some de uma coluna e aparece na outra sem sinal.
   Recomendação: fade de 150 ms (`opacity` e `scale` 0.98 → 1, `--ease-out`, desligado com reduced motion) no card que
   chega, aplicado só quando o movimento foi feito na própria tela. Alternativa: deixar como está e ir para a fila.

## Referências não lidas

- Prints em `docs/features/ui-ux-polish/test/e2e/` (gitignored): o plano usa o texto do `visual-baseline.md` e confere
  o código.
- `PRODUCT.md` e `DESIGN.md` não existem; a autoridade visual é `docs/features/design-overhaul/spec.md`.
- Telas de referência da Uizze: o MCP não está disponível nesta sessão.
