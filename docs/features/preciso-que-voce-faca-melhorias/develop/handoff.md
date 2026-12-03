# Handoff do develop: usabilidade do board

Entrega quase completa: A, C, D e E feitas; B só em parte (falta mover a navegação para a barra superior).

`B/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Blueprint para arquivos

| Item | Arquivos |
|------|----------|
| 3. "tarefa" no lugar de "spec" | `packages/internationalization/translations/**`: `apps/app/pages/common/boards.ts`, `packages/shared/utils.ts` (`apiErrors`), `apps/app/shared/runners.ts`, `notifications.ts`, `pages/common/account.ts`, `pages/landing/index.ts`. Testes com texto literal atualizados em `apps/app/__tests__/` (nove arquivos). |
| 4. Rascunho de "Nova tarefa" | `B/(components)/newSpecDraftStorage.ts` (novo), `B/(components)/NewSpecDialog.tsx`; chaves `drafts.newSpec.discardDraft` e `attachmentsNotKept` |
| 6. Convidar | `B/(components)/InviteMemberForm.tsx` (rótulo invisível com `Label`, sem margem mágica) |
| 1. Modo de abrir o detalhe | `apps/app/shared/lib/detailOpenPreference.ts`, `B/(components)/{BoardDetailOverlayProvider,DetailOverlay,DetailModeSwitch,useOpenDetail,detailOverlayContext,EmbeddedDetail}`, `packages/design-system/components/ui/sheet.tsx` (`showOverlay`), `B/(pages)/[id]/layout.tsx` (provider) |
| Entradas que abrem o overlay | `BoardCardItem.tsx`, `BoardListView.tsx`, `BoardSearchDialog.tsx`, `DiscoveryHistory.tsx`, `DecidedProposalList.tsx`, `CycleProgressTable.tsx`, `(pages)/[id]/cycles/BoardCyclesClient.tsx`, `(pages)/[id]/BoardClient.tsx` (tarefa recém-criada) |
| Detalhes em dois contextos | `CardDetailClient`, `CycleDetailClient`, `DiscoveryDetailClient` ganharam a prop `embedded`; com ela renderizam sem `Header`/`Container` (via `EmbeddedDetail`). Seletor de modo na página inteira: `actions` do `PageHeader` do card e `header` do `Container` do ciclo e da descoberta. |
| 2b/2c parcial | Título da linha do ciclo e da proposta aceita viram link; `hideStartedProposals.ts` + interruptor em `DecidedProposalList`; chaves `discoveries.detail.hideStarted` e `hideStartedEmpty`; `detailMode.*` |

## Contrato

Nenhuma mudança em `@repo/sdk`, API, `@repo/kanban-contract`, Firestore ou env. Único toque fora do app: `SheetContent` ganhou a prop opcional `showOverlay` (padrão `true`; consumidores atuais não mudam). Os três `*DetailClient` exportados continuam sem props obrigatórias, então as `page.tsx` não mudaram.

## Códigos de erro novos

Nenhum. Só o texto de `apiErrors` mudou ("spec" para "tarefa"); `pnpm --filter api test apiErrorCodes` passa (2 testes).

## Desvios do plano

- `useOpenDetail.openDetail` devolve `boolean` (abriu ou não) em vez de navegar sozinho. Quem chama faz `router.push` quando volta `false`. Evita depender do `useRouter` dentro de componentes que os testes renderizam sem router.
- Em vez de extrair `CardDetailView`/`CycleDetailView`/`DiscoveryDetailView`, os clientes atuais aceitam `embedded`. Menos arquivos movidos; o preço é que o cliente tem dois modos de render.
- Trocar para "Página inteira" com o overlay aberto usa `window.location.assign(href)` (recarrega a página), não `router.replace`, porque a URL já é a do detalhe e o router não navegaria.
- "Cancelar" em Nova tarefa também guarda o texto (igual a fechar fora); só "Descartar rascunho" apaga.
- Troca "spec" para "tarefa" feita por script só nos valores (chaves e `{spec}` ficam), mais um ajuste manual em `CYCLE_SPECS_INVALID` ("não está aprovada em Tarefas"). Não revisei cada frase para concordância além do `grep` final; a gramática é a mesma porque "spec" e "tarefa" são femininos.

## Segunda rodada (fatias B parcial, C e E)

- **C:** abas Tarefa/Pedido/Artefatos (`CardContentTabs`), perguntas pendentes acima das abas (`CardPendingQuestions`), bloco de conversa (`ActivityPanel`, `CardActivityPanel`) com ordem cronológica e rolagem até o fim, mesmo arranjo no rascunho; no ciclo, abas Decisões/Para revisar (`CycleDecisionTabs`, `cycleDecisionFilters`) e atividade na mesma casca. `cardDetail.timeline.title` passou a "Atividade".
- **E:** `SectionMenuLayout` (`?section=`), aplicado em Configuração e Credenciais; ícones; `SettingsHelp` com `summary` + tooltip. Em Credenciais só `runners` usa a ajuda curta; `execution` e `scheduled` seguem com texto simples. `RunnerList` sem ícone de status (o `Badge` com `dot` já cumpre).
- **B (parcial):** o nome do board saiu do título visível e virou `h1` `sr-only` em `BoardClient`; resumo à esquerda e ações à direita na mesma linha.

## Pendências (não feito)

- B: `BoardTopbar` (navegação entre seções na barra superior em todas as telas), prop `center` no `Header`, busca ao centro da faixa, menu compacto em telas pequenas. A navegação continua no corpo da página, como antes.
- Testes sem cobertura: `ActivityPanel`, `CardContentTabs`, `settingsHelp`, `BoardDetailOverlayProvider`, `DetailOverlay`, `NewSpecDialog` com rascunho, `DecidedProposalList`.
- Overlay: sem layout próprio para largura estreita além da grade `lg:`.

## Validação (comandos)

- `pnpm --filter app typecheck` equivalente: `cd apps/app && npx tsc --noEmit` sem erros.
- `pnpm check` sem erros (após `pnpm fix`).
- `cd apps/app && npx vitest run`: 133 arquivos, 1152 testes passando.
- `pnpm --filter @repo/internationalization typecheck` e `pnpm --filter @repo/design-system typecheck` sem erros.
- `pnpm --filter api test apiErrorCodes`: 2 passando.
- `grep -rniE '\bspecs?\b' packages/internationalization/translations` só sobra em chave e em `{spec}` (placeholder).

Testes novos: `detailOpenPreference.test.ts`, `newSpecDraftStorage.test.ts`, `useOpenDetail.test.tsx`, `hideStartedProposals.test.ts`.

## A verificar no `/test`

Nada abaixo foi medido; não subi o app.

- Painel: abrir card, arrastar outro no board com o painel aberto, clicar outro card (troca o conteúdo sem empilhar histórico). Risco: `onInteractOutside`/`onFocusOutside` com `modal={false}` podem não bastar para o arrastar HTML5.
- Voltar do navegador fecha o overlay; recarregar com o overlay aberto mostra a página inteira; Ctrl/Cmd+clique abre nova aba. Risco: integração do `history.pushState` com o router do Next.
- Modal: rolagem do board igual antes e depois; foco devolvido ao card ao fechar.
- Preferência persiste ao fechar e reabrir o navegador (`localStorage` `agent-board:detail-open-mode`).
- Seletor de modo em cada detalhe na página inteira (card, ciclo, descoberta) e no cabeçalho do overlay, claro e escuro, 390 px.
- Busca (Ctrl+K) abre o resultado no modo escolhido; criar tarefa abre a nova no modo escolhido.
- Descartar rascunho dentro do overlay fecha o overlay (`overlay.close()`).
- Nova tarefa: escrever, clicar fora, reabrir mantém o texto; anexo mais fechar mostra o toast; criar limpa a chave; Descartar rascunho limpa.
- Convidar alinhado em `sm`, `md`, `lg`, com e sem erro de validação (o rótulo invisível usa `Label`, que pode ter altura diferente do rótulo do `FormItem`).
- Descoberta: título da aceita é link; interruptor esconde só as com card fora de Rascunhos.
- Ciclo: título da linha abre a tarefa no modo escolhido.
- Nenhum "spec" visível no app; coluna "Tarefas" mantida.

## Lacunas de teste conhecidas

Sem teste para `BoardDetailOverlayProvider` (popstate, `replaceState` no segundo `open`), `DetailOverlay` (painel sem `[data-slot=sheet-overlay]`), `NewSpecDialog` com rascunho (fechar e reabrir, descartar, criar limpa) e `DecidedProposalList` (título é link, interruptor). O plano pedia esses; ficaram para o `/test` ou uma próxima rodada.

## A verificar no `/test` (segunda rodada)

- Atividade: rolada até o fim ao abrir, campo de comentário visível em tela baixa, altura máxima, claro/escuro, 390 px; no overlay desce para baixo das abas.
- Aba Pedido só aparece quando o card tem pedido; Artefatos na aba.
- Ciclo: contagens das abas Decisões e Para revisar batem com a lista.
- Configuração e Credenciais: menu lateral em `md+`, seleção em < `md`, `?section=` inválido cai na primeira, recarregar mantém a categoria, tooltip de ajuda abre com mouse e teclado.
- Board sem o nome como título visível; o `h1` `sr-only` existe.

## Rodada 3: navegação na barra superior e ajuda em Credenciais

Atende ao `needs_rework` do review: itens 5 e 8 da spec.

### Item 5: cabeçalho

- `apps/app/shared/components/ui/Header.tsx`: prop opcional `center`. Com ela a barra vira uma grade de três colunas (breadcrumb, centro, `sideElement`); sem ela o layout continua o de antes, então as outras telas do app não mudam.
- `boards/(components)/BoardSectionNav.tsx`: reescrito para a barra. Recebe `active`, `boardId` e `boardsDictionary` e monta os links com `COMMON_ROUTES` (o objeto `links` repetido nos clientes saiu). A partir de `md` mostra os seis links em linha; abaixo de `md`, um `DropdownMenu` com o nome da seção ativa. A busca e a rolagem horizontal com máscara saíram dele.
- `boards/(components)/BoardSearchTrigger.tsx`: prop `compact` (só a lupa), usada na barra das seções que não são o Board. O modo padrão virou o campo largo, que ocupa o centro da faixa do Board.
- Os seis clientes (`BoardCyclesClient`, `BoardMembersClient`, `BoardDiscoveriesClient`, `BoardSettingsClient`, `BoardCredentialsClient`, `DiscoveryDetailClient`) passam `center={<BoardSectionNav />}` e `sideElement={<BoardSearchTrigger compact />}` ao `Header` e perderam a navegação do corpo.
- `BoardClient.tsx`: navegação na barra (sem a lupa, porque o campo de busca está na faixa). A faixa abaixo da barra tem o `BoardSummaryLine` à esquerda, o campo de busca ao centro e Kanban/Lista, Sincronizar e Nova tarefa à direita; em telas pequenas as três partes empilham. O `h1` `sr-only` continua.
- i18n: `nav.menuLabel` ("Escolher seção do board").
- Os detalhes de card e ciclo e `cycles/new` não tinham a navegação antes e continuam sem ela. Só o detalhe da descoberta tinha, e ela foi para a barra.
- `grep -rn heading apps/e2e/support apps/e2e/tests` só acha títulos da conta; nada procura o título do board.

### Item 8: Credenciais

- "Como as execuções rodam" e "Segredos" (categoria Execução) e a descrição de "Tarefas agendadas" (`ScheduledTaskTable`) agora usam `SettingsHelp`: frase curta visível e texto completo no tooltip. Chaves novas: `credentials.howItRuns.summary`, `credentials.secrets.summary`, `credentials.cloud.descriptionShort`.
- `RunnerList.tsx`: ícone `lucide-react` dentro do `Badge` (`Wifi`/`WifiOff`) e na linha de atividade (`Play` ocupado, `ClockAlert` offline, `CircleDashed` ocioso), todos `aria-hidden`; o texto do status continua.

### Validação

- `pnpm --filter app typecheck`: sem erros. `pnpm --filter @repo/internationalization typecheck`: sem erros.
- `pnpm check`: sem erros (um `onRevoke={() => {}}` num teste novo foi trocado por `vi.fn()`).
- `pnpm --filter app test`: 133 arquivos, 1152 testes passando antes dos dois arquivos novos; os dois novos (`boardSectionNav.test.tsx`, `runnerListStatusIcons.test.tsx`) e `boardSettingsClient.test.tsx` rodaram à parte: 10 testes passando.
- Testes novos cobrem: links e `aria-current` do `BoardSectionNav`, gatilho do menu compacto, slot `center` do `Header` (com e sem), ícones decorativos e texto de status no `RunnerList`.

### A verificar no `/test`

Não subi o app; nada visual foi medido.

- Barra superior: navegação centralizada em `md+` nas seis seções, com a seção ativa marcada; a 390 px o menu compacto abre, lista as seis seções e navega. Risco: o nome longo do board no breadcrumb apertar a coluna central em 768 a 900 px.
- Seção Board: faixa com status à esquerda, busca ao centro, ações à direita; a 390 px empilha. Ctrl/Cmd+K continua abrindo a busca; a lupa nas outras seções também.
- Tooltips de "Como as execuções rodam", "Segredos" e "Tarefas agendadas" abrem com mouse e teclado.
- Ícones das linhas de runner em claro e escuro; leitor de tela lê só o texto do status.
- E2E `pnpm e2e` não foi rodado: os seletores de `apps/e2e/support/board.ts` foram só lidos.

### Lacunas de teste conhecidas

Sem teste do `BoardClient` (faixa) nem do `ScheduledTaskTable` com a ajuda; o menu compacto só é testado pelo gatilho, não pela navegação dos itens.

## Rodada 4 (retrabalho do /test)

- **Overlay não abria (🔴).** O efeito de `BoardDetailOverlayProvider` comparava o `href` com `usePathname()` no primeiro commit, quando o Next ainda reportava o caminho anterior, e fechava o que acabara de abrir. Agora ele só fecha quando o pathname muda para um destino diferente do `href`. O caso `it.fails` virou `it` e passa. Instrumento: `pnpm --filter app test` (142 arquivos, 1192 testes), `pnpm --filter app typecheck` e `pnpm check` limpos.
- **Faixa do Board entre 768 e 1280 px (🟡).** A grade de três colunas só vale a partir de `xl`; abaixo disso a faixa empilha e as ações quebram linha sem corte. A verificar no `/test`: 768, 1024 e 1280 px.
- **Não tratados:** campo de comentário abaixo da dobra a 1280x700 (🟡), foco que não volta ao card e `aria-label` do menu compacto diferente do texto visível (🟢). Seguem para o `/test` ou uma próxima rodada.
- **A verificar no `/test` (browser):** modal e painel abrem de fato e a URL muda; Esc, arrastar com painel aberto, entradas por busca e descobertas.
