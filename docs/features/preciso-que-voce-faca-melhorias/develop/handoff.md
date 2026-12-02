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
