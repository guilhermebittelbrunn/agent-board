# Handoff do develop: usabilidade do board

Entrega parcial. Saíram as fatias A (textos, rascunho, Convidar) e D (modo de abrir o detalhe), mais dois pedaços da C (links no ciclo e na descoberta, filtro da descoberta). Ficaram de fora a B (cabeçalho), o resto da C (abas e atividade em bloco de conversa) e a E (menu lateral e ajuda por ícone). Motivo: o plano é grande e esta rodada priorizou o modo de abrir o detalhe, que era o pedido principal.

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

## Pendências (não feito)

- B: `BoardTopbar`, `BoardStatusStrip`, prop `center` no `Header`, `h1` `sr-only`. `grep -rn heading apps/e2e` mostra só usos em `accountSettings.spec.ts`, nenhum procura o título do board; a mudança da B não deve quebrar o E2E, mas não rodei a suíte.
- C: abas Tarefa/Pedido/Artefatos, `CardActivityPanel`, ordem cronológica em `groupCardEvents`/`CardTimeline`, abas Decisões/Para revisar no ciclo, mesmo arranjo no rascunho.
- E: `SectionMenuLayout`, `?section=` em Configuração e Credenciais, ícones, `SettingsHelp` com frase curta e tooltip.
- Overlay: o detalhe do card não ganhou layout próprio para largura estreita além do que já tinha (a grade de 2 colunas é `lg:`, mas o overlay não reduz o viewport; no modal largo ele pode mostrar duas colunas).

## Validação (comandos)

- `pnpm --filter app typecheck` equivalente: `cd apps/app && npx tsc --noEmit` sem erros.
- `pnpm check` sem erros (após `pnpm fix`).
- `cd apps/app && npx vitest run`: 132 arquivos, 1140 testes passando.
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
