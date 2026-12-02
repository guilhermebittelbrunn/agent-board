# Revisão: usabilidade do board, detalhe em modal ou painel e "tarefa" no lugar de "spec"

Escopo: `git diff origin/main...HEAD` (75 arquivos em `apps/app`, `packages/design-system` e `packages/internationalization`), mais as correções desta revisão no working tree.

`B/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Veredito

Volta para o `/develop` (`needs_rework`). Havia um defeito bloqueante no modo de detalhe (o overlay fechava logo depois de abrir); a correção é de uma linha e já está commitada. O que foi entregue não precisa ser refeito, mas o corte aprovado da spec não está completo: o item 5 (cabeçalho) e parte do item 8 (credenciais) faltam. A navegação na barra superior foi resposta explícita no card, e trocar o escopo aprovado por uma spec de continuação é decisão de produto que a revisão não toma sozinha. Por isso a etapa termina pedindo uma nova rodada de `/develop` nesta branch para fechar os dois itens (ver "Decisões em aberto" e "Commits realizados").

## Branch

- `feat/preciso-que-voce-faca-melhorias`, nomeada pelo board e reutilizada. Não é protegida.
- Regex de `.claude/rules/git-commits.md`: passou (`branch OK`). Forma `<type>/<title>` sem project, aceita para mudança em vários workspaces.
- Já sincronizada com `origin/main` antes da revisão.

## Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🔴 | `B/(components)/BoardDetailOverlayProvider.tsx:46` | O `pushState` espalhava `window.history.state`, que carrega o `__NA: true` do Next. O `pushState` que o Next 16.4 instala ignora entradas com esse sinal (`node_modules/next/dist/client/components/app-router.js:289`), então o router não atualizava o `usePathname`. O efeito da linha 71 via `overlay.href` diferente do `pathname` e chamava `update(null)`: modal e painel fechavam logo depois de abrir, com a URL do detalhe presa na barra. | Corrigido: o estado passa a ser só `{ boardDetail }`. O Next copia o `__NA` e a árvore e chama `restore(url)`, que preserva o estado customizado (`completeTraverseNavigation`, `preserveCustomHistoryState: true`). |
| 🟡 | `B/(components)/DetailOverlay.tsx:83` | "Abrir em página inteira" era `next/link` para a mesma URL do overlay. Com o router já na URL do detalhe, a navegação suave renderiza a página inteira, mas o overlay continua por cima, porque o `pathname` bate com `overlay.href`. | Corrigido: `<a href>` simples, navegação completa, igual ao `window.location.assign` do seletor de modo. Ctrl/Cmd+clique continua abrindo nova aba. |
| 🟡 | `B/(components)/DetailOverlay.tsx:131` | Trocar de card com o painel aberto reaproveitava a mesma instância do detalhe. A aba ativa (ex.: Pedido) ficava no card novo mesmo quando ele não tem pedido, e a atividade só rolava até o fim se o número de eventos mudasse. | Corrigido: `key={overlay.href}` no corpo do overlay. |
| 🟡 | `B/(components)/DecidedProposalList.tsx` | Com o interruptor ligado e tudo filtrado, a mensagem de lista vazia aparecia junto com um `<ul>` vazio com borda. | Corrigido: a lista só renderiza quando há item. A linha virou `DecidedProposalRow` para ficar abaixo do limite de complexidade do Biome. |
| 🟢 | `apps/app/shared/lib/detailOpenPreference.ts:32` | O comentário dizia que, com o storage bloqueado, o modo dura até o próximo evento. A leitura também falha nesse caso e devolve o padrão. | Comentário corrigido. |
| 🟢 | `packages/internationalization/.../boards.ts` (`cardDetail.tabs.timeline`) | Chave sem uso depois que a aba "Linha do tempo" saiu. | Removida. |
| 🟢 | `B/(pages)/[id]/cards/[slug]/CardDetailClient.tsx` (ramo `embedded`) | Com erro de carga no overlay, o `EmbeddedDetail` mostra a mensagem e o esqueleto juntos (`isLoading={false}`, corpo cai no `CardDetailSkeleton`). | Registrado; visual, para o `/test` olhar. |
| 🟢 | `B/(pages)/[id]/settings/BoardSettingsClient.tsx` | Trocar de categoria no menu desmonta o formulário da categoria anterior, e o que foi editado sem salvar se perde. | Registrado; comportamento coerente com "mostrar só a categoria", sem aviso. |
| 🟢 | `packages/internationalization/.../boards.ts` | `notReadyHint` ficou "Tarefas fora da fila de Tarefas" e `detailMode.modal` é "Janela" (a spec chama de "Modal"). | Registrado; escolha de texto, não alterei. |

## Raio de impacto

- `packages/design-system/components/ui/sheet.tsx`: prop opcional `showOverlay`, padrão `true`. O outro consumidor de `SheetContent` no repo é `sidebar.tsx` (mesmo pacote), que não passa a prop e continua com overlay. Nenhum app além de `apps/app` usa `Sheet`. Um `pnpm bump-ui` sobrescreve o arquivo; quem rodar precisa repor a prop, como já acontece com o `getDictionary` do botão de fechar.
- `CardTimeline` perdeu `canComment`/`onComment` (o formulário virou `CardCommentForm`, exportado). O typecheck do app passa, então não há outro consumidor.
- `groupCardEvents` inverteu a ordem (mais antigo primeiro). O teste `groupCardEvents.test.ts` foi atualizado.
- O provider do overlay fica em `B/(pages)/[id]/layout.tsx` e vale para todas as seções do board. Com a correção, abrir o overlay muda o `usePathname`. Consumidores fora do overlay: `BoardSearchDialog` (compara `item.href` com o `pathname`, comportamento certo) e `useUnreadNotificationsCount` (invalida a contagem de notificações a cada troca de pathname; uma requisição a mais por abertura).
- Sem mudança em `@repo/sdk`, `apps/api`, `@repo/kanban-contract`, Firestore ou env.

## Corte da spec contra o código

| Item | Situação |
|------|----------|
| 1. Modo de abrir o detalhe | Entregue: seletor com ícone, `aria-label` e tooltip no card (`PageHeader.actions`), no ciclo e na descoberta (`Container.header`) e no overlay; `localStorage` com padrão Página inteira; modal (`Dialog`), painel (`Sheet` com `modal={false}`, sem overlay, ignorando clique e foco fora); entradas no kanban, lista, ciclos, descobertas, busca, nova tarefa, tabela do ciclo e proposta aceita; tela cheia abaixo de `md`. Funcionava só depois da correção 🔴 acima. |
| 2a. Tarefa | Entregue: abas Tarefa/Pedido/Artefatos (`CardContentTabs`), painel de artefatos da lateral removido, perguntas pendentes acima das abas, PR e detalhes acima da atividade na lateral, bloco de conversa com rolagem própria, campo de comentário no pé e ordem cronológica. No overlay a atividade desce (`placement="stacked"`). |
| 2b. Ciclo | Entregue: título da linha é link no modo escolhido, abas Decisões e Para revisar com contagem, atividade em bloco de conversa à direita. |
| 2c. Descoberta | Entregue: título da aceita é link; interruptor desligado por padrão esconde só aceitas com card fora de Rascunhos (`hideStartedProposals`). |
| 3. "tarefa" no lugar de "spec" | Entregue: nenhum valor do dicionário contém "spec" (busca por `\bspecs?\b` nos valores, só sobram chaves e `{spec}`); `apiErrors` atualizado; coluna "Tarefas" mantida. |
| 4. Rascunho de Nova tarefa | Entregue: texto por board no `localStorage`, salvo com debounce e ao fechar, limpo ao criar ou em "Descartar rascunho"; aviso quando há anexo. |
| 5. Cabeçalho | Parcial. Feito: o `h1` com o nome do board virou `sr-only` e resumo e ações ficam na mesma linha. Faltam a navegação entre seções na barra superior (centralizada, em todas as seções), a busca ao centro da faixa e o menu compacto em telas pequenas. A navegação continua no corpo da página. |
| 6. Convidar | Entregue: rótulo invisível com `Label` no lugar do `md:mt-[1.375rem]`. Alinhamento a medir. |
| 7. Configuração com menu | Entregue: `SectionMenuLayout` com `?section=`, ícones no menu e nos títulos, `Select` abaixo de `md`. |
| 8. Credenciais | Quase todo entregue. Menu lateral e ícones nos títulos e no botão de gerar registro estão lá. A ajuda curta com tooltip existe em todas as seções de Configuração, mas em Credenciais só em Runners; "Como as execuções rodam" e "Tarefas agendadas" mantêm o texto corrido. As linhas de status dos runners não ganharam ícone (o `Badge` com ponto continua). |

## Verificar no `/test`

Ordenado por risco. Nenhum item foi medido nesta revisão.

1. Overlay abre e fica aberto (sustenta o item 1 e depende da correção 🔴). Repro: modo Painel, clicar num card do board; o painel abre, a URL vira `/boards/<id>/cards/<slug>`, recarregar mostra a página inteira, Voltar fecha o painel e devolve a URL do board, Avançar reabre.
2. Painel não bloqueia o board. Repro: com o painel aberto, arrastar outro card entre colunas e abrir o menu de um card; clicar em outro card troca o conteúdo sem empilhar histórico (um Voltar fecha).
3. Modal: clicar fora, `Esc` e o X fecham; a rolagem do board é a mesma de antes; o foco volta ao card.
4. "Abrir em página inteira" e o seletor em "Página inteira" dentro do overlay carregam a página do detalhe sem overlay por cima; Voltar leva ao board.
5. Preferência persiste ao fechar e reabrir o navegador (`agent-board:detail-open-mode`).
6. Busca (Ctrl+K), Nova tarefa, linha da tabela do ciclo, lista de ciclos, lista de descobertas e título da proposta aceita abrem no modo escolhido; Ctrl/Cmd+clique abre nova aba.
7. Descartar rascunho dentro do overlay fecha o overlay.
8. Trocar de card com o painel aberto volta para a aba Tarefa e rola a atividade até o fim.
9. Atividade: abre rolada até o fim, campo de comentário visível em janela baixa (ex.: 1280x700), altura máxima, claro e escuro, 390 px.
10. Aba Pedido só aparece com pedido; contagens das abas do ciclo batem com as listas.
11. Nova tarefa: escrever, clicar fora, reabrir mantém o texto; com anexo, fechar mostra o aviso; criar limpa; Descartar rascunho limpa.
12. Convidar alinhado ao campo e ao seletor em `sm`, `md` e `lg`, com e sem erro de validação.
13. Descoberta: interruptor esconde só aceitas com card fora de Rascunhos; com tudo escondido aparece só a mensagem, sem caixa vazia.
14. Configuração e Credenciais: menu lateral em `md+`, `Select` abaixo, `?section=` inválido cai na primeira, recarregar mantém a categoria, tooltip de ajuda abre com mouse e com teclado.
15. Overlay com erro de carga (slug inexistente na URL do overlay): ver se a mensagem aparece sem o esqueleto embaixo.
16. Nenhum "spec" visível nas telas percorridas; board sem o nome como título visível e com o `h1` `sr-only`.

## Lacunas de teste

Vereditos sobre a lista do handoff:

- `BoardDetailOverlayProvider` (popstate, `replaceState` no segundo `open`): aberta. Agora com um caso a mais: o estado gravado no `pushState` não pode carregar `__NA` (é o defeito corrigido aqui). Um teste de unidade com `window.history.pushState` espionado cobre isso.
- `DetailOverlay` (painel sem `[data-slot=sheet-overlay]`, `key` por href, link de página inteira como `<a>`): aberta.
- `NewSpecDialog` com rascunho (fechar e reabrir, descartar, criar limpa, aviso de anexo): aberta.
- `DecidedProposalList` (título como link, interruptor, lista vazia sem `<ul>`): aberta.
- `ActivityPanel` e `CardContentTabs` (aba Pedido condicional): aberta.
- `settingsHelp` (tooltip): aberta.

## Decisões em aberto

- **Item 5 (cabeçalho) parcial. Produto/escopo.** A navegação na barra superior foi resposta explícita do card (pergunta 2 da spec). O que foi entregue funciona sem ela e nada quebra, então não tratei como retrabalho bloqueante. Recomendação: abrir uma spec de continuação só para o item 5 (barra superior com navegação, faixa da seção Board com busca ao centro, menu compacto) e não fechar esta spec como entregue no `/spec --sync`. Mexer no `Header` compartilhado nesta PR, que já tem 75 arquivos, aumenta o raio sem ganho para o resto. A alternativa é uma rodada extra de `/develop` nesta branch.
- **Item 8 parcial (ajuda curta em duas seções de Credenciais, ícone nas linhas de status).** Recomendação: aceitar como está e registrar na mesma spec de continuação.

## Gates

- `pnpm --filter app typecheck`: 0 erros.
- `pnpm --filter @repo/design-system typecheck`: 0 erros.
- `pnpm --filter @repo/internationalization typecheck`: 0 erros.
- `pnpm check`: limpo, 1194 arquivos (antes da correção do `DecidedProposalList`, 1 erro de `noExcessiveCognitiveComplexity`).
- `pnpm --filter api test apiErrorCodes`: 2 testes passando.
- Suíte Vitest não rodada aqui (é do `/test`). O handoff registra 1152 testes passando em 133 arquivos antes destas correções; nenhuma delas toca código coberto por teste existente, exceto a remoção da chave `tabs.timeline`, que nenhum teste lê.

## Plano de commits

1. `fix(app): keep the router in sync when opening a detail overlay`
   - `B/(components)/BoardDetailOverlayProvider.tsx`
   - `B/(components)/DetailOverlay.tsx`
   - `apps/app/shared/lib/detailOpenPreference.ts`
2. `fix(app): hide the empty decided list when every proposal is filtered out`
   - `B/(components)/DecidedProposalList.tsx`
3. `chore(internationalization): drop the unused timeline tab label`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
4. `docs(features): preciso-que-voce-faca-melhorias review`
   - `docs/features/preciso-que-voce-faca-melhorias/review/review.md`
   - `docs/features/preciso-que-voce-faca-melhorias/STATE.md`

Varredura de segredo em `docs/features/preciso-que-voce-faca-melhorias/`: nada encontrado.

## Commits realizados

- `80f1bb12` fix(app): keep the router in sync when opening a detail overlay
- `03ec7c62` fix(app): hide the empty decided list when every proposal is filtered out
- `fe32c1bd` chore(internationalization): drop the unused timeline tab label
- `docs(features): preciso-que-voce-faca-melhorias review` (este arquivo e o `STATE.md`)

Todos foram enviados para `origin/feat/preciso-que-voce-faca-melhorias` ao fim da etapa, no modo board.

## Resultado da etapa

`needs_rework`. A próxima rodada de `/develop` precisa entregar, nesta branch:

1. Item 5: navegação entre seções na barra superior, centralizada, em todas as seções do board; na seção Board, a faixa com status à esquerda, busca ao centro e Kanban/Lista, Sincronizar e Nova tarefa à direita; menu compacto na barra em telas pequenas. A navegação sai do corpo da página.
2. Item 8: ajuda curta com ícone e tooltip também em "Como as execuções rodam" e "Tarefas agendadas" de Credenciais; ícone nas linhas de status dos runners.

A sugestão de separar esses dois itens numa spec de continuação fica registrada como alternativa. Se o dono do board preferir esse caminho, basta responder no card e a etapa seguinte fecha a spec com o corte reduzido.

---

# Segunda rodada (depois do retrabalho)

Escopo: `git diff ab14d81a..HEAD` (commits `6a6ad907`, `5b21c67c`, `afae578c` e `b052f7f5`), com o diff total contra `origin/main` consultado para o raio de impacto. Nenhuma correção foi aplicada nesta rodada; o working tree continua limpo.

## Veredito

Aprovado para o `/test`. Os dois itens que tinham voltado ao `/develop` estão no código. Não há achado bloqueante. Sobram pontos visuais que só dá para medir com o app de pé (lista "Verificar no `/test`" abaixo).

## Branch

- `feat/preciso-que-voce-faca-melhorias`, nomeada pelo board e reutilizada. Não é protegida.
- Regex de `.claude/rules/git-commits.md`: passou (`branch OK: feat/preciso-que-voce-faca-melhorias`).

## Itens que voltaram do retrabalho

| Item | Situação |
|------|----------|
| 5. Cabeçalho | Entregue. `Header` ganhou o slot opcional `center` (grade `minmax(0,1fr) auto minmax(0,1fr)`), e as seis seções mais o detalhe da descoberta passam `BoardSectionNav` nele. A navegação saiu do corpo de todas. Na seção Board, a faixa abaixo da barra tem `BoardSummaryLine` à esquerda, o campo de busca ao centro e as ações à direita, numa grade de três colunas a partir de `md`; abaixo disso as três partes empilham. As outras seções não têm faixa e mostram a busca como lupa no `sideElement`. Abaixo de `md`, a navegação vira um `DropdownMenu` com o nome da seção ativa. |
| 8. Credenciais | Entregue. "Como as execuções rodam", "Segredos" e a descrição de "Tarefas agendadas" usam `SettingsHelp` (frase curta visível, texto completo no tooltip de um `<button>`, que o Radix abre também por foco). As linhas dos runners têm ícone no `Badge` (`WifiIcon`/`WifiOffIcon`) e na linha de atividade (`PlayIcon`, `ClockAlertIcon`, `CircleDashedIcon`), todos `aria-hidden`, com o texto de status mantido. O botão principal ("Gerar registro") já tinha ícone desde a rodada anterior. |

## Achados

`B/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `B/(pages)/[id]/BoardClient.tsx:212` | A faixa do Board usa `md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)_minmax(0,1fr)]`. A coluna do meio recebe os 24rem antes das laterais, então a 768 px (sem sidebar, gutter de 24 px de cada lado) cada lateral fica com uns 156 px e a 1024 px com uns 284 px. As ações (Kanban/Lista, Sincronizar, Nova tarefa) quebram em duas ou três linhas nessa faixa de largura. | Não alterado: é ajuste de layout que precisa ser medido. Vai para o `/test`. Se confirmar, a saída provável é subir a grade para `lg:`/`xl:` ou trocar a última coluna por `auto`. |
| 🟢 | `B/(components)/BoardSectionNav.tsx:81` | O gatilho do menu compacto tem `aria-label` "Escolher seção do board", que substitui o texto visível (o nome da seção ativa). Quem usa controle por voz e fala "Membros" não acha o botão (WCAG 2.5.3, rótulo no nome). | Registrado. Corrigir pede mudar `boardSectionNav.test.tsx`, que procura o nome exato; fica para o `/test` decidir junto com a cobertura do menu. Sugestão: tirar o `aria-label` e pôr o `menuLabel` num `sr-only` antes do nome da seção. |
| 🟢 | `B/(components)/RunnerList.tsx:118` | O `Badge` continua com `dot` e agora também mostra `WifiIcon`/`WifiOffIcon`: dois indicadores de status lado a lado. O `dot` carrega o `pulse` de execução em andamento, por isso não removi. | Registrado; julgar no visual. |
| 🟢 | `apps/app/shared/components/ui/Header.tsx:69` | Com `center`, o `header` vira grade de três colunas e `children` entraria como quarto item, numa linha nova. Nenhum consumidor passa `children` junto com `center` hoje. | Registrado. |
| 🟢 | `B/(components)/ScheduledTaskTable.tsx:157`, `B/(components)/RunnerList.tsx:159` | Os botões secundários (Adicionar/Substituir/Remover tarefa agendada, Revogar runner) não têm ícone. A spec pede ícone nos "botões principais", e o principal tem. | Aceito como está. |

Checklist sem outros achados: nenhum texto solto (as chaves novas são `nav.menuLabel`, `credentials.howItRuns.summary`, `credentials.secrets.summary` e `credentials.cloud.descriptionShort`), nenhum "spec" em valor novo do dicionário, nenhum comentário novo no código, componentes do design system (`DropdownMenu`, `Button`, `Tooltip`, `Badge`) e ícones de `lucide-react`.

## Raio de impacto

- `Header.tsx` é compartilhado. Sem `center`, a classe continua `justify-between` e o bloco do `sideElement` só renderiza quando há `sideElement`, como antes. O `cn` usa `tailwind-merge`, que descarta o `flex` do `PAGE_TOPBAR_CLASS` quando entra o `grid`. Os únicos usos de `center=` são as sete telas do board.
- `BoardSectionNav` trocou a prop `links` por `boardId` e monta as URLs com `COMMON_ROUTES`. O typecheck passa, então não há consumidor com a assinatura antiga. `boardSettingsClient.test.tsx` e `boardMembersChangeRole.test.tsx` mocam o componente.
- `BoardSectionNav` não renderiza mais o `BoardSearchTrigger`. A busca aparece na faixa do Board e no `sideElement` das outras seções. Nas telas cobertas por teste com o nav mocado, o `BoardSearchTrigger` agora renderiza de verdade no `sideElement`; sem o `BoardSearchProvider` ele devolve `null`.
- `BoardSearchTrigger` ganhou `compact`. O modo padrão mudou de largura fixa (`sm:w-44 lg:w-56`) para `sm:w-full sm:max-w-sm`; `boardSearch.test.tsx` usa o modo padrão e procura pelo `triggerAria`, que não mudou.
- E2E: nenhum seletor em `apps/e2e` depende da navegação de seções nem do título do board. O projeto de celular (`Pixel 7`) passa a ver o menu compacto no lugar dos links.
- Sem mudança em `@repo/sdk`, `apps/api`, `@repo/kanban-contract`, `@repo/design-system`, Firestore ou env.

## Verificar no `/test`

Ordenado por risco. Nenhum item foi medido nesta revisão. Os itens 1 a 16 da primeira rodada continuam valendo; os novos são estes:

1. Faixa da seção Board entre 768 e 1280 px: status, busca e ações sem quebra feia; as ações não podem virar uma pilha de três linhas (achado 🟡). A 390 px as três partes empilham e a busca vira só a lupa.
2. Barra superior nas seis seções e no detalhe da descoberta, a 768, 1024 e 1440 px: links centralizados, seção ativa marcada, nome longo do board truncando no breadcrumb sem empurrar a navegação nem a lupa para fora da barra.
3. Menu compacto a 390 px: abre por clique e por teclado (Enter/Espaço, setas, `Esc` devolve o foco ao gatilho), lista as seis seções, navega e marca a ativa. Conferir o nome que o leitor de tela anuncia no gatilho (achado 🟢).
4. Ctrl/Cmd+K abre a busca em todas as seções; a lupa do `sideElement` também.
5. Tooltips de "Com que credencial cada disparo roda", "Segredos" e "Nuvem: tarefas agendadas por etapa" abrem com mouse e com Tab, e o texto completo fica legível na largura `max-w-xs`.
6. Linhas de runner em claro e escuro: ícone do `Badge` junto do ponto, ícone da linha de atividade alinhado ao texto, leitor de tela lendo só o texto do status.
7. Suíte completa do app com os dois arquivos novos: o handoff mediu 1152 testes "antes dos dois arquivos novos" e os novos à parte. Rodar `pnpm --filter app test` inteiro uma vez.

## Lacunas de teste

- `BoardDetailOverlayProvider`, `DetailOverlay`, `NewSpecDialog` com rascunho, `DecidedProposalList`, `ActivityPanel`/`CardContentTabs` e `settingsHelp`: continuam abertas, como na primeira rodada. O retrabalho não tocou nelas.
- Navegação dos itens do menu compacto: aberta. `boardSectionNav.test.tsx` só confere o gatilho.
- Faixa do `BoardClient` (três partes, busca ao centro): aberta.
- `ScheduledTaskTable` com `SettingsHelp`: aberta.
- Slot `center` do `Header` e ícones do `RunnerList`: fechadas pelos testes novos do retrabalho (não rodados aqui).

## Decisões em aberto

Nenhuma. As decisões da primeira rodada sobre separar os itens 5 e 8 numa spec de continuação perderam o objeto: os dois foram entregues nesta branch.

## Gates

- `pnpm --filter app typecheck`: 0 erros.
- `pnpm --filter @repo/internationalization typecheck`: 0 erros.
- `pnpm check`: limpo, 1196 arquivos.
- `pnpm --filter api test apiErrorCodes`: 2 testes passando.
- Suíte Vitest não rodada (é do `/test`).

## Plano de commits

Sem correções de código nesta rodada, então o plano tem um commit só:

1. `docs(features): preciso-que-voce-faca-melhorias review`
   - `docs/features/preciso-que-voce-faca-melhorias/review/review.md`
   - `docs/features/preciso-que-voce-faca-melhorias/STATE.md`

Varredura de segredo em `docs/features/preciso-que-voce-faca-melhorias/`: nada encontrado.

## Commits realizados

A segunda rodada não mexeu em código, então só este registro foi commitado: `docs(features): preciso-que-voce-faca-melhorias review`, com o `review.md` e o `STATE.md`. O commit foi enviado para `origin/feat/preciso-que-voce-faca-melhorias` no fim da etapa, como o modo board prevê.
