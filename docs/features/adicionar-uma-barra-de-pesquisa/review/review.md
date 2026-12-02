# Revisão: busca no board (`⌘K`/`Ctrl+K`)

Escopo: `git diff origin/main...HEAD` da branch, mais as correções desta revisão no working tree. Rodou em
modo board, dentro de um ciclo. Caminho `BOARDS` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

## Branch

- `feat/adicionar-uma-barra-de-pesquisa`, reutilizada. Quem deu o nome foi o board (`branchPattern`), e a
  regra do modo board não deixa a revisão criar nem renomear branch.
- Não é protegida. A base `origin/main` já estava mergeada.
- Regex de validação do nome: passou (`branch OK`). O título do slug está em português, o que contraria a
  regra de idioma de `git-commits.md`, mas o nome vem do slug do card e não é decisão desta etapa.

## Achados

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🟡 | `BOARDS/(components)/BoardSearchDialog.tsx` (antes, dentro de `CommandList`) | Os dois `<output>` (estado vazio/carregando e aviso de erro parcial) ficavam dentro do `CommandList`, que o `cmdk` renderiza com `role="listbox"`. Um listbox só pode ter `option` e `group` como filhos; o axe 4.13 do repo reprova isso em `aria-required-children` (impacto `critical`). O `cmdk` evita o problema no próprio `Empty` com `role="presentation"`. | Corrigido: os dois `<output>` saíram do `CommandList` e ficaram como irmãos dele, dentro do `Command` (linhas 185 e 228). |
| 🟡 | `BoardSearchDialog.tsx:190` | O `CommandList` não recebia `label`, então o listbox ficava sem nome acessível. O axe reprova em `aria-input-field-name` (impacto `serious`), que inclui `[role="listbox"]`. | Corrigido: `label={searchCopy.resultsLabel}` e chave nova `search.resultsLabel` ("Resultados da busca"). |
| 🟡 | `BoardSearchDialog.tsx:175` | O `Command` não recebia `label`. O `cmdk` liga o combobox ao `<label cmdk-label>` por `aria-labelledby`, e sem a prop esse rótulo fica vazio; o nome do campo dependia só do placeholder. | Corrigido: `label={searchCopy.dialogTitle}`, chave que já existia. |
| 🟡 | `BoardSearchDialog.tsx:186` | `<output>` é inline por padrão no navegador, e o preflight do Tailwind não muda isso. Com `py-6 text-center` num elemento inline, o texto do estado vazio não centraliza e o padding vertical não abre espaço. | Corrigido: `block` nos dois `<output>`. |
| 🟢 | `BOARDS/(components)/BoardSectionNav.tsx:96-100` | A nav virou `flex items-center`. No celular as abas medem 40 px com `-mb-px` (caixa de margem de 39 px) e o gatilho mede 40 px; centralizadas, as abas descem meio pixel e o sublinhado da aba ativa cobre só metade da borda da nav. No `sm+` (abas 36 px, gatilho 32 px) a sobreposição fica certa. | Não corrigido sem medição. Vai para o `/test`; se o desvio aparecer, a correção é `self-end` no `div` das abas. |
| 🟢 | `BOARDS/(components)/BoardSearchProvider.tsx:44` | O atalho compara `event.key`. Em layout de teclado não latino (cirílico, por exemplo) a tecla K produz outra letra e o atalho não dispara. Usar `event.code` quebraria Dvorak. | Registrado, sem mudança. Fora do público do produto (só pt-br). |

Nada bloqueante. Não há achado que exija reimplementar.

### Conforme

- Nenhum `fetch` ou rota nova; a busca usa `useListBoardCards`, `useListBoardDiscoveries`,
  `useListBoardCycles` e `useFindBoardById` como estão, com as mesmas `queryKey` das telas.
- As listas só são observadas com o diálogo aberto: o `DialogContent` do Radix desmonta o conteúdo
  fechado, e `BoardSearchResults` é quem chama os hooks. O teste "does not read the lists before the
  search opens" cobre isso.
- O `staleTime` padrão do app é 60 s (`apps/app/shared/providers/QueryProvider.tsx:12`), o que sustenta o
  "reabrir em menos de 60 s não lê de novo" do handoff no nível da configuração.
- Sem risco de hidratação no rótulo do atalho: `isApplePlatform` sai do user agent no servidor
  (`apps/app/lib/server/shortcutPlatform.ts`) e desce como prop, no mesmo padrão de `boardViewMode.ts`.
- `layout.tsx` em `[id]` é Server Component e só envolve as telas com o provider. `next` 16.4.6 sem
  `cacheComponents`, então `headers()` no layout não quebra o build; as telas já eram dinâmicas.
- `"use client"` só nos três componentes com estado ou evento.
- `preventDefault` só roda quando o modificador certo, sem `Alt`/`Shift`, e a tecla K batem, e o ouvinte é
  do `window`, que só recebe a tecla com o foco na página.
- `discoveryStatusText` é função nova exportada; `focusLine`, `countsLine` e os outros usos de
  `discoveryLabels.ts` não mudaram. O import passou de `import type` para import de valor por causa de
  `isDiscoveryLive`, que já era usado assim em `DiscoveryStatusBadge.tsx`.
- `BoardSearchTrigger` devolve `null` fora do provider, e todas as sete telas que usam `BoardSectionNav`
  estão sob `[id]`.
- Textos visíveis, `aria-label`, placeholder e rótulos do atalho vêm do bloco `search` do dicionário. Os
  valores de `aria-keyshortcuts` (`Meta+K`, `Control+K`) são tokens da especificação ARIA, não copy.
- Componentes do design system: `Command*`, `Dialog*`, `Kbd`. O `CommandDialog` não foi usado porque ele
  põe o `DialogHeader` fora do `DialogContent`; montar com `Dialog` + `Command` é a escolha certa.
- O nome acessível do gatilho ("Buscar cards, descobertas e ciclos deste board") começa com o texto
  visível "Buscar".
- Sem comentário que cite o fluxo; o único comentário (`BoardSearchDialog.tsx:79`) explica uma restrição
  do Radix.
- Corte de MVP da spec: implementado como descrito. A única divergência já estava registrada no plano: a
  `BoardSectionNav` aparece em sete telas, não em todas, e detalhe do card, detalhe do ciclo e novo ciclo
  ficam só com o atalho.

## Correções aplicadas

- `BOARDS/(components)/BoardSearchDialog.tsx`: `label` no `Command` (`dialogTitle`) e no `CommandList`
  (`resultsLabel`); os dois `<output>` saíram de dentro do `CommandList` e ganharam `block`. O aviso de erro
  parcial agora fica fixo abaixo da lista em vez de rolar junto com ela.
- `packages/internationalization/translations/apps/app/pages/common/boards.ts`: chave
  `search.resultsLabel` = "Resultados da busca".

## Raio de impacto

- `BoardSectionNav` é usada por sete telas (board, ciclos, descobertas, detalhe da descoberta,
  configurações, membros, credenciais) e agora renderiza o gatilho à direita das abas.
- O `layout.tsx` novo envolve as dez telas sob `/boards/<id>`, inclusive `loading.tsx` de cada uma.
- Nenhum contrato mudou: SDK, API, `kanban-contract` e design system intactos.

## Verificar no `/test`

1. `Enter` depois de digitar abre o primeiro resultado. O `cmdk` agenda `selectFirstItem` ao mudar a busca
   mesmo com `shouldFilter={false}`, mas os itens mudam no mesmo render e o teste usa clique. Repro: abrir,
   digitar parte de um título, `Enter`, conferir a URL.
2. Setas atravessam os três grupos, e `Esc` devolve o foco ao gatilho (ou ao elemento que tinha foco quando
   o atalho abriu). Repro: abrir pela lupa, descer até o grupo Ciclos, `Esc`, conferir `document.activeElement`.
3. Leitura só com a busca aberta. Repro: na tela de membros, aba de rede limpa, abrir a busca (espera uma
   leitura de cards, descobertas e ciclos), fechar e reabrir em menos de 60 s (espera nenhuma), deixar
   fechada um minuto (espera nenhuma).
4. `Ctrl+K` no Firefox com foco na página abre a busca e não a barra de busca do navegador.
5. Console sem aviso de hidratação no rótulo `⌘ K` / `Ctrl K`, e as dez telas de `/boards/<id>` renderizam
   com o layout novo.
6. Alinhamento do sublinhado da aba ativa com a borda da nav em 390 px (achado 🟢 acima), máscara de fade
   das abas ainda visível, campo em 768 e 1280 px, lupa com alvo de 40 px, tema claro e escuro.
7. Estado vazio centralizado com respiro vertical e aviso de erro parcial abaixo da lista, depois da
   correção desta revisão.
8. axe com o diálogo aberto: sem `aria-required-children` nem `aria-input-field-name` no listbox.
9. Coluna `meta` (data e status) oculta abaixo de `sm`; títulos de ciclo longos cortados com reticências.

## Lacunas de teste

- Sem teste de `BoardSectionNav` com o gatilho (lacuna do handoff): continua aberta.
- Sem teste do `layout.tsx` (Server Component com `headers()`): fora de escopo para Vitest; a função pura
  `isApplePlatform` tem teste, e a montagem fica para o item 5 acima.
- Sem teste de teclado na lista (`Enter`, setas): continua aberta, item 1 e 2 acima.
- Nova: nenhum teste confere nome acessível do listbox nem a posição dos `<output>` fora dele. Um
  `getByRole("listbox", { name: searchCopy.resultsLabel })` em `boardSearch.test.tsx` cobre o primeiro.

## Decisões tomadas sem perguntar

- Chave nova `search.resultsLabel` ("Resultados da busca") para nomear o listbox. Texto só para leitor de
  tela. Regra: `repo_pattern` (todo texto acessível vem do dicionário).
- `dialogTitle` reaproveitado como nome do campo de busca em vez de criar outra chave. Regra: `least_impact`.
- Aviso de erro parcial fixo abaixo da lista, consequência de tirá-lo do listbox. Visível ao usuário, só
  muda a posição. Regra: `least_impact`.
- Achado do sublinhado em 390 px deixado para medição, sem edição. Regra: `policy` (§4, correção sem
  medição é hipótese).

## Gates

- `pnpm --filter app typecheck`: sem erros.
- `pnpm --filter @repo/internationalization typecheck`: sem erros.
- `pnpm check`: `Checked 1172 files ... No fixes applied`.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando. Nenhum `error.code` novo.
- Suíte Vitest não rodada aqui (é do `/test`). As correções não mudam texto nem papel que os testes
  existentes consultam por `getByText`/`getByRole("dialog")`.

## Plano de commits

1. `fix(app): label board search list and move status notices out of the listbox`
   `BOARDS/(components)/BoardSearchDialog.tsx`
2. `feat(internationalization): add board search results label`
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `docs(features): adicionar-uma-barra-de-pesquisa review`
   `docs/features/adicionar-uma-barra-de-pesquisa/review/review.md`,
   `docs/features/adicionar-uma-barra-de-pesquisa/STATE.md`

## Commits realizados

- `2192cc2` fix(app): label board search list and move status notices out of the listbox
- `b8e5b4d` feat(internationalization): add board search results label
- `docs(features): adicionar-uma-barra-de-pesquisa review`, o commit que traz este arquivo

Os três foram enviados para `origin/feat/adicionar-uma-barra-de-pesquisa`. A aprovação de commit e de push
veio do próprio disparo pelo board.

## Rodada 2: retrabalho do foco depois do `Esc`

Escopo: o commit `93df238e` (`BoardSearchDialog.tsx`, mais 18 linhas) e o handoff do retrabalho. O resto do
diff já tinha sido revisado na rodada 1; desde então só entraram os testes do `/test`
(`apps/app/__tests__/boardSearch.test.tsx`) e os artefatos da feature. A base `origin/main` não andou.

### Branch

`feat/adicionar-uma-barra-de-pesquisa`, reutilizada, sem renomear (no modo board o nome vem do board).
Regex de validação do nome: passou (`branch OK`).

### Como o conserto funciona

No `DialogContentModal` do Radix (`@radix-ui/react-dialog` 1.3.1, via `radix-ui` 1.8.1), o
`onCloseAutoFocus` é composto com um handler interno que sempre chama `event.preventDefault()` e foca
`context.triggerRef.current`. Este diálogo é controlado e não tem `DialogTrigger`, então o `triggerRef` é
nulo, e o `preventDefault` também impede o `FocusScope` de devolver o foco ao elemento que ele mesmo tinha
guardado. Por isso o foco caía no `body`.

O conserto guarda `document.activeElement` em `onOpenAutoFocus` e o devolve em `onCloseAutoFocus`. O
`composeEventHandlers` chama primeiro o handler da tela; quando ele chama `preventDefault`, o handler do
Radix não roda. Quando o elemento guardado saiu do documento (`isConnected` falso), a tela não intervém e o
Radix segue como antes, deixando o foco onde estiver.

Conferido lendo o código do Radix:

- `onOpenAutoFocus` roda no efeito de montagem do `FocusScope`, antes de o foco entrar no diálogo, então
  `document.activeElement` ainda é o gatilho (clique ou `Enter`) ou o elemento que tinha foco quando o
  atalho foi usado. Como a tela não chama `preventDefault` ali, o campo da busca continua recebendo o foco.
- `onUnmountAutoFocus` roda num `setTimeout(0)` depois de o conteúdo desmontar, ao fim da animação de saída.
  Vale para os três jeitos de fechar: `Esc`, clique fora e `⌘K`/`Ctrl+K` com a busca aberta. Todos passam
  por `onOpenChange(false)`.
- Os dois handlers passam por `useCallbackRef` no `FocusScope`, então as funções inline não fazem o efeito
  rodar de novo a cada render.
- No `StrictMode` do App Router em dev, o efeito com o `container` preenchido roda uma vez só (na montagem
  simulada o `container` ainda é `null`), então o handler de fechar não dispara no meio da abertura.
- Reabrir durante a animação de saída mantém o mesmo conteúdo montado; nenhum dos handlers roda e o
  elemento guardado continua valendo.
- Sem risco de hidratação: o `useRef` começa `null` e os dois handlers só rodam no cliente.

O comentário em `BoardSearchDialog.tsx:65` explica uma restrição do Radix e não cita o fluxo; fica.

### Achados

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| ✅ | `BOARDS/(components)/BoardSearchDialog.tsx:64-78` | Retorno do foco para `Esc`, clique fora e atalho de novo, com guarda para elemento removido. A ordem de composição com o handler do Radix está certa. | Nenhuma. |
| 🟢 | `BoardSearchDialog.tsx:172-177` | Ao escolher um resultado, `onClose()` roda antes de `router.push`. O foco volta ao gatilho da página antiga se ela ainda estiver montada quando o timeout do Radix dispara, e cai no `body` quando a página nova a substitui. A `BoardSectionNav` é renderizada por cada tela, não pelo layout, então o gatilho é outro nó depois da navegação. Não quebra nada, mas a posição do foco depois de navegar não é o gatilho. | Sem mudança. Vai para o `/test` (item 3 abaixo). |
| 🟢 | `BoardSearchDialog.tsx:73-78` | No Safari e no Firefox do macOS, clicar num `<button>` não dá foco a ele. Aberta por clique nesses navegadores, a busca guarda o `body` e devolve o foco ao `body`. É o comportamento nativo da plataforma. | Registrado, sem mudança. |
| 👁 | `apps/app/__tests__/boardSearch.test.tsx:179` | O teste "closes with Escape" confere que o diálogo some, mas nenhum teste confere para onde o foco vai. O retrabalho não trouxe teste. | Lacuna para o `/test`. |

Nada bloqueante. Nenhum achado exige reimplementar.

### Correções aplicadas

Nenhuma. O código do retrabalho está correto como entregue.

### Raio de impacto

Só `BoardSearchDialog.tsx`. Nenhuma prop, tipo ou chave de i18n mudou; `BoardSearchProvider` e
`BoardSearchTrigger` não foram tocados.

### Verificar no `/test`

1. Gatilho com teclado: `Tab` até o campo "Buscar", `Enter`, `Esc`. Esperado: `document.activeElement` é o
   botão do gatilho, com anel de foco visível. Repetir em 390 px com a lupa.
2. Atalho com foco num elemento da página: focar uma aba da `BoardSectionNav` (ou um campo da tela de
   configurações), `Ctrl+K`, `Esc`. Esperado: o foco volta à aba (ou ao campo, sem selecionar o texto).
   Repetir fechando com clique no fundo escuro e com `Ctrl+K` de novo.
3. Escolher um resultado de outra tela: abrir pelo gatilho, escolher um card. Esperado: a navegação
   acontece, nenhum erro no console, a página nova não rola para outro lugar. Anotar onde o foco termina
   (`body` é aceitável). Escolher o item da tela atual: a busca fecha e o foco volta ao gatilho.
4. Rodar o item 1 em `pnpm dev` (`StrictMode` ativo). A leitura do código diz que funciona igual; a medição
   confirma.

### Lacunas de teste

- Nova: falta teste de foco em `boardSearch.test.tsx`. No jsdom dá para focar o gatilho, clicar, disparar
  `Escape` e esperar (`waitFor`) `document.activeElement` igual ao botão; o timeout do Radix roda com
  timers reais.
- Sem teste de `BoardSectionNav` com o gatilho: continua aberta.
- Sem teste do `layout.tsx`: continua fora de escopo para Vitest.
- Sem teste de teclado na lista (`Enter`, setas): continua aberta como teste; o `/test` da rodada 1 mediu o
  comportamento no browser.
- Nome acessível do listbox: continua aberta.

### Decisões tomadas sem perguntar

- Foco depois de navegar por um resultado fica onde o Radix deixar (gatilho antigo e depois `body`), sem
  código extra para mirar algo da página nova. Regra: `least_impact`; o critério de aceite só pede o retorno
  ao fechar com `Esc`.

### Gates

- `pnpm --filter app typecheck`: sem erros.
- `pnpm check`: `Checked 1172 files in 658ms. No fixes applied`.
- `pnpm --filter api test apiErrorCodes`: não rodou; o retrabalho não toca i18n.
- Suíte Vitest não rodada aqui. O handoff do retrabalho mediu `pnpm --filter app test` com 1117 testes
  passando, e esta rodada não mudou código.

### Plano de commits

1. `docs(features): adicionar-uma-barra-de-pesquisa review round 2`
   `docs/features/adicionar-uma-barra-de-pesquisa/review/review.md`,
   `docs/features/adicionar-uma-barra-de-pesquisa/STATE.md`

### Commits da rodada 2

A rodada não mudou código, então o único commit é este registro da revisão
(`docs(features): adicionar-uma-barra-de-pesquisa review round 2`), enviado para
`origin/feat/adicionar-uma-barra-de-pesquisa` junto com o push da etapa.
