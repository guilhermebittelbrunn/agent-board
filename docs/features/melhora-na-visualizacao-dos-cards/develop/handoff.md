# Handoff — Melhora na visualização dos cards

Plano seguido sem desvio de comportamento. Nada foi commitado; tudo está no working tree da branch
`feat/melhora-na-visualizacao-dos-cards`. Caminhos de `apps/app` abaixo omitem o prefixo
`app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| Comentário do DTO (SDK) | `packages/sdk/src/types/board/card.ts` |
| Capa só sem capa válida (API) | `apps/api/(shared)/mappers/card.mapper.ts` (`coverAfterUpload`), `apps/api/(shared)/repositories/card-event.repository.ts` (`appendImageArtifact` e comentário) |
| Testes da API | `apps/api/__tests__/cardArtifactImage.test.ts` (casos de `coverAfterUpload`, teste renomeado), `apps/api/__tests__/cardCover.emulator.test.ts` (novo) |
| Capa larga no Kanban | `(components)/CardCover.tsx` (era `CardCoverThumbnail.tsx`, renomeado com `git mv`), `(components)/BoardCardItem.tsx` |
| Lista sem imagem | `(components)/BoardListView.tsx` |
| Celular abre em página | `(components)/useOpenDetail.ts` (`useIsMobile` de `useMediaQuery`), `apps/app/vitest.setup.ts` (stub de `matchMedia`) |
| Seletor some no celular | `(components)/DetailModeSwitch.tsx` (`hidden md:flex` no `ToggleGroup`) |
| Seletor reabre o detalhe | `(components)/detailOverlayContext.ts` (`openOverPage`, `pathOfHref`), `(components)/BoardDetailOverlayProvider.tsx`, `(components)/DetailModeSwitch.tsx` (`reopen`), `(components)/DetailOverlay.tsx` (`location.replace`), `(pages)/[id]/cards/[slug]/CardDetailClient.tsx`, `(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx`, `(pages)/[id]/discoveries/[discoveryId]/DiscoveryDetailClient.tsx` |
| Setas na coluna | `(components)/columnNeighbors.ts` (novo), `(components)/CardColumnNav.tsx` (novo), `(components)/DetailOverlay.tsx` (toolbar), `CardDetailClient.tsx` (cabeçalho da página) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`: `board.card.cover` = "Capa de {title}"; `cardDetail.columnNav.previous/next` |
| Testes do app | `boardCardItem`, `boardListView`, `useOpenDetail`, `boardDetailOverlayProvider`, `detailOverlay` (alterados); `columnNeighbors`, `cardColumnNav`, `detailModeSwitch` (novos), todos em `apps/app/__tests__/` |

Skills de design, uma linha por tela: **CardCover** reaproveita `Card`, `next/image` em `fill` como a galeria,
só tokens existentes (`border-border`, `bg-muted`), sem motion nova, cobre cheio / sem imagem / link quebrado;
**CardColumnNav** usa `buttonVariants` `icon-sm ghost` + `Tooltip`, desabilitado nas pontas e sem lista, sem cor
ou fonte nova. Isso não é validação visual.

## Contrato

- `CardCoverImageDTO` e `CardDTO.coverImage`: só o comentário mudou; nenhum consumidor quebra.
- `DetailOverlayContextValue` ganhou `openOverPage`. Quem monta esse contexto à mão precisa passar o campo
  (os testes de `useOpenDetail`, `cardColumnNav` e `detailModeSwitch` já passam).
- `POST /agent/artifacts` mantém método, guard e respostas; muda só o efeito no card.

## Códigos de erro novos

Nenhum. `apiErrors` não mudou.

## Desvios do plano

- `Button asChild` não existe neste design system, então as setas com vizinho são `Link` com
  `buttonVariants({ size: "icon-sm", variant: "ghost" })`. Sem vizinho continua `Button disabled`.
- A nota do plano sobre `ToggleGroup` com `hidden`/`flex` não pediu o `<div>` de reserva: `twMerge("flex w-fit
  items-center", "hidden h-8 md:flex")` devolve `w-fit items-center hidden h-8 md:flex`, então `hidden` vence o
  `flex` da base e o wrapper ficou de fora.
- `vitest.setup.ts` guarda o stub com `typeof window !== "undefined"`: dois testes rodam em ambiente node
  (`nextConfigImages`, `serviceWorker`) e quebravam sem isso.
- `boardDetailOverlayProvider.test.tsx` mocka `useRouter` além de `usePathname`, porque o provider passou a
  chamá-lo.
- `detailOverlay.test.tsx` mocka `CardColumnNav` (o componente real exige React Query).

## Pendências e decisões em aberto

Nenhuma decisão nova. O teste de emulador (`cardCover.emulator.test.ts`) foi escrito e **não rodou**: a máquina
tem JDK 17 (`java -version` → `openjdk 17.0.13`) e o emulador exige 21.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | sem erro (depois de `pnpm fix`) |
| `pnpm --filter api test` | 178 arquivos, 2458 testes passando |
| `pnpm --filter app test` (corrida completa) | 1883 testes passando; 2 arquivos (`nextConfigImages`, `serviceWorker`) falharam por causa do stub sem guarda de `window`; corrigido e rodados de novo, mais `useOpenDetail` e `globalErrorLocale`: 4 arquivos, 24 testes passando. Não repeti a suíte inteira depois da correção |
| `pnpm --filter api test apiErrorCodes` | não rodei em separado; a suíte completa da API acima inclui o teste |

Nenhum smoke local subiu: nada foi iniciado, então não há processo para derrubar.

## A verificar no `/test`

Nenhuma afirmação abaixo foi medida por mim; só os testes jsdom acima rodaram.

- F1/F2/F3: altura de 120 px das capas em 1280 e 375 px, nos dois temas; Lista sem `img`; link quebrado sem
  espaço reservado. Repro: `pnpm emulators` + `pnpm seed` + `pnpm dev`, dois `POST /agent/artifacts` no mesmo
  card.
- F4/F5/F6: ordem real das setas em Tasks, Rascunhos, "Não prontas" e Descartados contra o que o Kanban
  mostra; Voltar depois de duas setas leva ao board (o `Link replace` e o `replaceState` só foram exercitados
  com mocks).
- F7/F8/F9: histórico real depois de trocar o modo (`router.replace` seguido de `pushState` no efeito do
  provider); a ordem de efeitos do Next só o navegador confirma. Vale para card, ciclo e descoberta.
- F10: celular a 375 px abre página sem seletor e com setas; preferência gravada intacta ao voltar a 1280 px.
- F11/F12: setas desabilitadas até a lista chegar na recarga direta; cadência do GET de cards no detalhe em
  página.
- Foco do teclado: o plano afirma que o foco fica no botão clicado ao trocar de card no overlay; não medi.
- `cardCover.emulator.test.ts` em máquina com JDK 21 (`pnpm --filter api test:emulator`).

## Lacunas de teste conhecidas

- Corrida real de dois uploads simultâneos: o teste de emulador sobe os dois em sequência, não em paralelo.
- Nenhum teste cobre o cruzamento do breakpoint com overlay aberto (decisão 12: continua aberto).
- O `Tooltip` das setas não tem teste de conteúdo.
