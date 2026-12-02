# Handoff do develop: busca no board

Implementado o blueprint do plano sem mudança de contrato. Só `apps/app` e `packages/internationalization`.
Nada foi commitado.

## Blueprint → arquivos

Caminho `BOARDS` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

| Item do plano | Arquivos |
|---|---|
| Helper de plataforma | `apps/app/shared/lib/shortcutPlatform.ts` (novo), `apps/app/lib/server/shortcutPlatform.ts` (novo) |
| Itens e filtro puros | `BOARDS/(components)/boardSearchItems.ts` (novo) |
| Status da descoberta em texto | `BOARDS/(components)/discoveryLabels.ts` (+ `discoveryStatusText`; import de `isDiscoveryLive`) |
| Provider, atalho e contexto | `BOARDS/(components)/BoardSearchProvider.tsx` (novo) |
| Diálogo e listas | `BOARDS/(components)/BoardSearchDialog.tsx` (novo) |
| Gatilho campo/lupa | `BOARDS/(components)/BoardSearchTrigger.tsx` (novo), `BOARDS/(components)/BoardSectionNav.tsx` (nav vira linha flex) |
| Layout das telas do board | `BOARDS/(pages)/[id]/layout.tsx` (novo) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (bloco `search`, depois de `nav`) |
| Testes | `apps/app/__tests__/boardSearchItems.test.ts`, `shortcutPlatform.test.ts`, `boardSearch.test.tsx` (novos) |

## Contrato

Nenhum DTO, action do SDK, rota, guard, schema ou `error.code` novo. Nenhuma `apiErrors` nova. Consumidores
das mudanças existentes: `discoveryLabels.ts` só ganhou uma função exportada; `BoardSectionNav` é usada pelas
sete telas com navegação e agora renderiza o gatilho (que devolve `null` fora do provider).

## Desvios do plano

- Em `boardSearchItems.ts`, `cardColumnLabel` aceita `config: null` e devolve `string | null` (o plano
  tinha o caso `null` só em `cardSearchItems`). Com `config` nulo, card de etapa sai sem linha secundária.
- Estados vazio e carregando usam um `<output>` e não `CommandEmpty`: o Biome rejeita `role="status"` em
  `<p>` (`useSemanticElements`), e o `CommandEmpty` do `cmdk` com `shouldFilter={false}` não tinha
  comportamento que eu pudesse confirmar sem browser.
- Escolher o item da página em que a pessoa já está só fecha a busca (compara `item.href` com
  `usePathname()`), como pedem os critérios de aceite.
- O import de `paths` no diálogo é `../../../paths` (o plano não dava o caminho).

## Decisões em aberto

Nenhuma. D1 a D12 do plano seguidas como estão.

## Validação (comandos rodados)

- `pnpm --filter app typecheck`: sem erros.
- `pnpm --filter @repo/internationalization typecheck`: sem erros.
- `pnpm check`: `Checked 1172 files ... No fixes applied`, sem erros (depois de corrigir `noMagicNumbers`
  nos testes e `useSemanticElements` no diálogo).
- `pnpm --filter app test`: 128 arquivos, 1109 testes passando (rodada completa feita antes dos ajustes
  finais de lint). Depois dos ajustes, `vitest run __tests__/boardSearch` (boardSearch + boardSearchItems):
  26 testes passando, e `pnpm check` e `tsc --noEmit` limpos de novo.
- `apiErrorCodesTranslated` não rodou: nenhum `error.code` novo.

O que os testes provam (nível jsdom, hooks mockados):

- `boardSearchItems.test.ts`: coluna do card nos seis casos da tabela mais config ausente; status da
  descoberta nos quatro casos; itens de card, descoberta e ciclo; sem acento e sem caixa; todas as palavras;
  slug; foco, contexto e título de spec; limite 5 sem texto e 8 com texto; ordem por recência.
- `shortcutPlatform.test.ts`: user agents de macOS, iPhone, iPad, Windows, Linux, Android e string vazia.
- `boardSearch.test.tsx`: listas não lidas antes de abrir; `Ctrl+K` abre e alterna fora da Apple;
  `⌘K` na Apple e `Ctrl+K` na Apple não abre; `Ctrl+Shift+K` e `Ctrl+Alt+K` não abrem; gatilho abre;
  rótulo do atalho por plataforma; `Esc` fecha; digitar e clicar chama `router.push` com a URL do card;
  estado vazio com a consulta; aviso de erro parcial com os outros grupos visíveis.

Não subi app nem browser. Nenhum smoke local.

## A verificar no `/test`

- `Enter` abre o primeiro resultado depois de digitar (comportamento do `cmdk` com `shouldFilter={false}`;
  o teste usa clique, não teclado). Repro: abrir, digitar parte de um título, `Enter`. Se falhar, controlar
  `value` do `Command` com o primeiro item filtrado.
- Setas atravessando os três grupos e `Esc` devolvendo o foco ao gatilho ou à página.
- Aba de rede: abrir a busca na tela de membros dispara cards, descobertas e ciclos uma vez; reabrir em
  menos de 60 s não dispara; fechada, nada de polling extra.
- `Ctrl+K` no Firefox com foco na página abre a busca e não a barra do navegador.
- Mismatch de hidratação do rótulo `⌘ K` / `Ctrl K` (console) e render das dez telas sob `/boards/<id>`,
  inclusive detalhe do card, detalhe do ciclo e novo ciclo, só com o atalho.
- Layout visual: campo em 768 e 1280 px, lupa em 390 px com alvo de 40 px, máscara de fade das abas ainda
  aparecendo, tema claro e escuro (contraste do campo, `Kbd`, item destacado, texto esmaecido).
- Largura do diálogo e coluna `meta` (data e status) no celular: ela fica oculta abaixo de `sm`
  (`hidden sm:inline`), decisão minha para não estourar a linha; os critérios de aceite não pedem a meta no
  celular, mas o QA deve confirmar que isso não conflita com o esperado.
- Texto da linha do foco da descoberta ("Foco em produto") e dos títulos de ciclo longos cortados com
  reticências.

## Lacunas de teste conhecidas

- Sem teste de `BoardSectionNav` com o gatilho (os testes existentes mockam a navegação).
- Sem teste do `layout.tsx` (Server Component com `headers()`); coberto só pela função pura.
- Sem teste de teclado dentro da lista (`Enter`, setas), que depende do `cmdk` real e do `scrollIntoView`.

## Retrabalho: foco depois do Esc

O `/test` mostrou que fechar a busca com `Esc` deixava o foco no `body` quando ela foi aberta pelo gatilho.
`BoardSearchDialog.tsx` agora guarda o elemento focado em `onOpenAutoFocus` e o devolve em
`onCloseAutoFocus`, se ele ainda estiver no documento.

- Medido: `pnpm --filter app typecheck`, `pnpm check` e `pnpm --filter app test` (1117 testes) passam.
- A verificar no `/test`: o foco volta ao botão ou à lupa depois do `Esc` e depois de escolher um resultado.
